import { useEffect, useState } from 'react'
import { searchShows } from '../api/tvmaze.js'
import { useDebouncedValue } from '../hooks/useDebouncedValue.js'

export default function ShowSearch({ trackedIds, onAdd }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle') // idle | loading | error
  const debounced = useDebouncedValue(query.trim(), 300)

  useEffect(() => {
    if (debounced.length < 2) {
      setResults([])
      setStatus('idle')
      return
    }
    const controller = new AbortController()
    setStatus('loading')
    searchShows(debounced, controller.signal)
      .then((r) => {
        setResults(r.slice(0, 8))
        setStatus('idle')
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setStatus('error')
      })
    return () => controller.abort()
  }, [debounced])

  function handleAdd(show) {
    onAdd(show)
    setQuery('')
    setResults([])
  }

  const open = debounced.length >= 2

  return (
    <div className="search">
      <input
        type="search"
        className="search-input"
        placeholder="Add a show… e.g. Severance"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
        aria-label="Search TV shows"
        autoComplete="off"
      />
      {open && (
        <ul className="search-results" role="listbox">
          {status === 'loading' && results.length === 0 && (
            <li className="search-msg">Searching…</li>
          )}
          {status === 'error' && <li className="search-msg">Search failed. Try again.</li>}
          {status === 'idle' && results.length === 0 && (
            <li className="search-msg">No shows found.</li>
          )}
          {results.map((show) => {
            const tracked = trackedIds.has(show.id)
            return (
              <li key={show.id}>
                <button
                  className="result"
                  disabled={tracked}
                  onClick={() => handleAdd(show)}
                >
                  {show.image ? (
                    <img src={show.image} alt="" className="result-img" />
                  ) : (
                    <div className="result-img placeholder" />
                  )}
                  <span className="result-text">
                    <span className="result-name">{show.name}</span>
                    <span className="result-meta">
                      {[show.premiered?.slice(0, 4), show.network, show.status]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="result-action">{tracked ? 'Added' : '+ Add'}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
