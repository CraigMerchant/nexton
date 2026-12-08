import { episodeCode, episodeDate, formatAirDate, relativeLabel } from '../utils/dates.js'

export default function ShowCard({ show, schedule, onRemove }) {
  const loading = !schedule
  const failed = schedule && !schedule.ok
  const data = schedule?.ok ? schedule.data : null
  const next = data?.nextEpisode
  const nextDate = episodeDate(next)
  const image = data?.image ?? show.image

  let badge = null
  let body
  if (loading) {
    body = <p className="muted">Checking schedule…</p>
  } else if (failed) {
    body = <p className="muted">Couldn't load schedule.</p>
  } else if (next) {
    badge = nextDate ? relativeLabel(nextDate) : 'TBA'
    body = (
      <>
        <p className="ep">
          <span className="ep-code">{episodeCode(next)}</span>
          {next.name && <span className="ep-name">{next.name}</span>}
        </p>
        <p className="ep-date">{formatAirDate(next)}</p>
      </>
    )
  } else if (data?.status === 'Ended') {
    body = <p className="muted">Series has ended.</p>
  } else {
    const prev = data?.previousEpisode
    body = (
      <>
        <p className="muted">No next episode announced.</p>
        {prev && (
          <p className="muted small">
            Last: {episodeCode(prev)} · {formatAirDate(prev)}
          </p>
        )}
      </>
    )
  }

  return (
    <li className={`card ${next ? '' : 'card-dim'}`}>
      {image ? (
        <img src={image} alt="" className="poster" loading="lazy" />
      ) : (
        <div className="poster placeholder" />
      )}
      <div className="card-body">
        <div className="card-head">
          <h3>{data?.name ?? show.name}</h3>
          {badge && <span className="badge">{badge}</span>}
        </div>
        {data?.network && <p className="network">{data.network}</p>}
        {body}
      </div>
      <button
        className="remove"
        onClick={() => onRemove(show.id)}
        aria-label={`Remove ${show.name}`}
        title="Remove"
      >
        ×
      </button>
    </li>
  )
}
