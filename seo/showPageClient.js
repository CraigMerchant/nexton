// Runs in the browser on the pre-rendered show pages (inlined at build time).
// 1. Converts air dates to the visitor's own time zone and adds a countdown badge.
// 2. On a single show page, re-checks TVmaze so the next episode stays correct
//    even if the page was built a while ago.

function relativeLabel(date) {
  const now = new Date()
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const days = Math.round((day(date) - day(now)) / 86400000)
  if (days < 0) return 'Aired'
  if (days === 0) return date.getHours() >= 17 ? 'Tonight' : 'Today'
  if (days === 1) return 'Tomorrow'
  if (days < 7) return `In ${days} days`
  if (days < 14) return 'Next week'
  if (days < 60) return `In ${Math.round(days / 7)} weeks`
  return `In ${Math.round(days / 30)} months`
}

function formatLocal(stamp, hasTime) {
  const d = new Date(stamp)
  const date = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  if (!hasTime) return date
  return `${date} at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}`
}

function localise(root = document) {
  root.querySelectorAll('[data-local-time]').forEach((el) => {
    const stamp = el.dataset.localTime
    if (stamp) el.textContent = formatLocal(stamp, el.dataset.hasTime === '1')
  })
  root.querySelectorAll('[data-countdown]').forEach((el) => {
    const stamp = el.dataset.countdown
    if (!stamp) return
    el.textContent = relativeLabel(new Date(stamp))
    el.hidden = false
  })
}

const code = (ep) =>
  `S${String(ep.season ?? 0).padStart(2, '0')}E${ep.number != null ? String(ep.number).padStart(2, '0') : '??'}`

async function refreshNextEpisode() {
  const box = document.getElementById('next-episode')
  if (!box) return
  try {
    const res = await fetch(`https://api.tvmaze.com/shows/${box.dataset.showId}?embed[]=nextepisode`)
    if (!res.ok) return
    const show = await res.json()
    const next = show._embedded?.nextepisode
    const make = (tag, cls, text) => {
      const el = document.createElement(tag)
      if (cls) el.className = cls
      if (text != null) el.textContent = text
      return el
    }
    box.replaceChildren()
    const label = make('p', 'sp-answer-label', 'Next episode ')
    box.append(label)
    if (next) {
      const badge = make('span', 'badge')
      badge.dataset.countdown = next.airstamp ?? ''
      badge.hidden = true
      label.append(badge)
      const ep = make('p', 'sp-answer-ep')
      ep.append(make('span', 'ep-code', code(next)), ` ${next.name ?? ''}`)
      const date = make('p', 'sp-answer-date', next.airdate || 'Date TBA')
      date.dataset.localTime = next.airstamp ?? ''
      date.dataset.hasTime = next.airtime ? '1' : ''
      box.append(ep, date)
    } else {
      box.append(make('p', 'sp-answer-ep', show.status === 'Ended' ? 'Series ended' : 'Not announced yet'))
    }
    localise(box)
  } catch {
    // Keep the pre-rendered content if TVmaze can't be reached.
  }
}

localise()
refreshNextEpisode()
