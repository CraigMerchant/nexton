// Helpers for turning TVmaze episode dates into friendly local-time labels.

/** Best-effort Date for an episode (airstamp preferred, else airdate). */
export function episodeDate(ep) {
  if (!ep) return null
  if (ep.airstamp) return new Date(ep.airstamp)
  if (ep.airdate) return new Date(`${ep.airdate}T00:00:00`)
  return null
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** "Tonight", "Tomorrow", "In 5 days", "In 3 weeks"… */
export function relativeLabel(date, now = new Date()) {
  const days = Math.round((startOfDay(date) - startOfDay(now)) / 86_400_000)
  if (days < 0) return 'Aired'
  if (days === 0) return date.getHours() >= 17 ? 'Tonight' : 'Today'
  if (days === 1) return 'Tomorrow'
  if (days < 7) return `In ${days} days`
  if (days < 14) return 'Next week'
  if (days < 60) return `In ${Math.round(days / 7)} weeks`
  return `In ${Math.round(days / 30)} months`
}

export function formatAirDate(ep) {
  const date = episodeDate(ep)
  if (!date) return 'Date TBA'
  const dateStr = date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  })
  // Only show a time if TVmaze gave us a real one.
  if (!ep.airstamp || !ep.airtime) return dateStr
  const timeStr = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return `${dateStr} · ${timeStr}`
}

export function episodeCode(ep) {
  if (!ep) return ''
  const s = String(ep.season ?? 0).padStart(2, '0')
  const e = ep.number != null ? String(ep.number).padStart(2, '0') : '??'
  return `S${s}E${e}`
}
