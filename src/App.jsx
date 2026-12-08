import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ShowSearch from './components/ShowSearch.jsx'
import ShowCard from './components/ShowCard.jsx'
import AuthControls from './components/AuthControls.jsx'
import ConfirmDialog from './components/ConfirmDialog.jsx'
import { getSchedules, getShowSchedule } from './api/tvmaze.js'
import { getStore, syncLocalToAccount } from './storage/showStore.js'
import { authEnabled } from './lib/supabase.js'
import { useAuth } from './hooks/useAuth.js'
import { track } from './lib/analytics.js'
import { episodeDate } from './utils/dates.js'

// If the tab has been in the background longer than this, refresh on return.
const STALE_MS = 30 * 60 * 1000

export default function App() {
  const { user, ready } = useAuth()
  const userId = user?.id ?? null
  const store = useMemo(() => getStore(userId ? { id: userId } : null), [userId])

  const [shows, setShows] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [schedules, setSchedules] = useState({}) // id -> { ok, data } | { ok:false }
  const [refreshing, setRefreshing] = useState(false)
  const [lastRefreshed, setLastRefreshed] = useState(null)
  const [notice, setNotice] = useState(null) // { kind: 'info' | 'error', text }
  const [signInOpen, setSignInOpen] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(null) // show awaiting confirmation
  const showsRef = useRef(shows)
  showsRef.current = shows

  const refresh = useCallback(async (list = showsRef.current) => {
    if (list.length === 0) return
    setRefreshing(true)
    try {
      const results = await getSchedules(list.map((s) => s.id))
      const map = {}
      list.forEach((s, i) => (map[s.id] = results[i]))
      setSchedules(map)
      setLastRefreshed(new Date())
    } finally {
      setRefreshing(false)
    }
  }, [])

  // Load the list whenever the store changes: on first visit, sign-in and sign-out.
  // On sign-in, anything saved on this device is merged into the account first.
  // Then next-episode data is always fetched fresh.
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    setLoaded(false)
    ;(async () => {
      try {
        if (store.kind === 'remote') {
          const moved = await syncLocalToAccount(store)
          if (moved > 0 && !cancelled) {
            track('sync_local_shows', { count: moved })
            setNotice({
              kind: 'info',
              text: `Synced ${moved} show${moved === 1 ? '' : 's'} from this device to your account.`,
            })
          }
        }
        const list = await store.load()
        if (cancelled) return
        setShows(list)
        setSchedules({})
        setLoaded(true)
        refresh(list)
      } catch (err) {
        if (cancelled) return
        setNotice({ kind: 'error', text: `Couldn't load your shows: ${err.message}` })
        setLoaded(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [ready, store, refresh])

  // "Track this show" links from the show pages arrive as /?add=<tvmaze id>.
  // Once the list has loaded, add that show (if it isn't there already) and
  // tidy the URL so a reload doesn't add it again.
  const handledAddParam = useRef(false)
  useEffect(() => {
    if (!loaded || handledAddParam.current) return
    handledAddParam.current = true
    const params = new URLSearchParams(window.location.search)
    const id = Number(params.get('add'))
    if (!id) return
    params.delete('add')
    const qs = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash)
    if (showsRef.current.some((s) => s.id === id)) return
    getShowSchedule(id)
      .then((data) => {
        handleAdd(data, 'show_page')
        setNotice({ kind: 'info', text: `Added ${data.name} to your shows.` })
      })
      .catch(() => setNotice({ kind: 'error', text: "Couldn't add that show. Try searching for it instead." }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  // Close the sign-in popover once signed in.
  useEffect(() => {
    if (user) setSignInOpen(false)
  }, [user])

  // Also refresh when returning to a tab that's been left open a while.
  useEffect(() => {
    function onVisible() {
      if (
        document.visibilityState === 'visible' &&
        lastRefreshed &&
        Date.now() - lastRefreshed.getTime() > STALE_MS
      ) {
        refresh()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [lastRefreshed, refresh])

  async function handleAdd(show, source = 'search') {
    if (showsRef.current.some((s) => s.id === show.id)) return
    const entry = { id: show.id, name: show.name, image: show.image, addedAt: Date.now() }
    setShows((prev) => [...prev, entry]) // update the list now, save in the background
    try {
      await store.add(show)
      track('add_show', { show_id: show.id, show_name: show.name, source, signed_in: Boolean(user) })
    } catch (err) {
      setShows((prev) => prev.filter((s) => s.id !== show.id))
      setNotice({ kind: 'error', text: `Couldn't save ${show.name}: ${err.message}` })
      return
    }
    try {
      const data = await getShowSchedule(show.id)
      setSchedules((prev) => ({ ...prev, [show.id]: { ok: true, data } }))
    } catch (e) {
      setSchedules((prev) => ({ ...prev, [show.id]: { ok: false, error: e.message } }))
    }
  }

  async function handleRemove(id) {
    const before = shows
    setShows((prev) => prev.filter((s) => s.id !== id))
    try {
      await store.remove(id)
      track('remove_show', { show_id: id, show_name: before.find((s) => s.id === id)?.name })
    } catch (err) {
      setShows(before)
      setNotice({ kind: 'error', text: `Couldn't remove that show: ${err.message}` })
    }
  }

  const trackedIds = useMemo(() => new Set(shows.map((s) => s.id)), [shows])

  // Group: still loading, upcoming (soonest first), no date yet, ended.
  const { pending, upcoming, waiting, ended } = useMemo(() => {
    const pending = []
    const upcoming = []
    const waiting = []
    const ended = []
    for (const show of shows) {
      const sched = schedules[show.id]
      const data = sched?.ok ? sched.data : null
      if (!sched) pending.push(show)
      else if (data?.nextEpisode) upcoming.push(show)
      else if (data?.status === 'Ended') ended.push(show)
      else waiting.push(show)
    }
    const time = (s) => episodeDate(schedules[s.id].data.nextEpisode)?.getTime() ?? Infinity
    upcoming.sort((a, b) => time(a) - time(b))
    const byName = (a, b) => a.name.localeCompare(b.name)
    waiting.sort(byName)
    ended.sort(byName)
    return { pending, upcoming, waiting, ended }
  }, [shows, schedules])

  const renderGroup = (title, list) =>
    list.length > 0 && (
      <section className="group">
        <h2>
          {title} <span className="count">{list.length}</span>
        </h2>
        <ul className="cards">
          {list.map((show) => (
            <ShowCard
              key={show.id}
              show={show}
              schedule={schedules[show.id]}
              onRemove={() => setConfirmRemove(show)}
            />
          ))}
        </ul>
      </section>
    )

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <p className="logo" aria-label="When Is It Back">
            WhenIsIt<span>Back</span>
          </p>
          <h1 className="tagline">Track your TV shows and see when the next episode airs</h1>
        </div>
        <div className="header-actions">
          <a className="pill" href="/next-episode/">
            Popular shows
          </a>
          {shows.length > 0 && (
            <button className="pill" onClick={() => refresh()} disabled={refreshing}>
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          )}
          {authEnabled && ready && (
            <AuthControls user={user} open={signInOpen} onOpenChange={setSignInOpen} />
          )}
        </div>
      </header>

      {notice && (
        <div className={`notice notice-${notice.kind}`}>
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      {authEnabled && ready && !user && shows.length > 0 && (
        <div className="notice notice-hint">
          <span>Your list is saved on this device only.</span>
          <button className="link" onClick={() => setSignInOpen(true)}>
            Sign in to sync it
          </button>
        </div>
      )}

      <ShowSearch trackedIds={trackedIds} onAdd={handleAdd} />

      {lastRefreshed && (
        <p className="updated">
          Updated{' '}
          {lastRefreshed.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
        </p>
      )}

      {!loaded ? (
        <p className="muted loading">Loading your shows…</p>
      ) : shows.length === 0 ? (
        <div className="empty">
          <p>No shows yet.</p>
          {authEnabled && !user ? (
            <p className="muted">
              Search above to add the shows you follow, or{' '}
              <button className="link" onClick={() => setSignInOpen(true)}>
                sign in
              </button>{' '}
              to see your saved list.
            </p>
          ) : (
            <p className="muted">Search above to add the shows you follow.</p>
          )}
        </div>
      ) : (
        <>
          {renderGroup('Checking schedules', pending)}
          {renderGroup('Coming up', upcoming)}
          {renderGroup('Waiting for news', waiting)}
          {renderGroup('Ended', ended)}
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title={`Remove ${confirmRemove?.name ?? 'this show'}?`}
        message="It will disappear from your list. You can add it again any time."
        confirmLabel="Remove"
        destructive
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          const id = confirmRemove.id
          setConfirmRemove(null)
          handleRemove(id)
        }}
      />

      <footer className="footer">
        Data from <a href="https://www.tvmaze.com" target="_blank" rel="noreferrer">TVmaze</a>
      </footer>
    </div>
  )
}
