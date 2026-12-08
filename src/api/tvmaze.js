// Thin wrapper around the public TVmaze API (https://www.tvmaze.com/api).
// No API key needed. Rate limit is ~20 calls / 10s per IP, so batch fetches
// are run with limited concurrency.

const BASE = 'https://api.tvmaze.com'

async function getJson(url, signal) {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`TVmaze request failed (${res.status})`)
  return res.json()
}

/** Search shows by name. Returns a compact list of matches. */
export async function searchShows(query, signal) {
  const results = await getJson(
    `${BASE}/search/shows?q=${encodeURIComponent(query)}`,
    signal,
  )
  return results.map(({ show }) => toShowSummary(show))
}

/**
 * Fetch a single show with its next (and previous) episode embedded.
 * Always hits the network so data is fresh on each visit.
 */
export async function getShowSchedule(id, signal) {
  const show = await getJson(
    `${BASE}/shows/${id}?embed[]=nextepisode&embed[]=previousepisode`,
    signal,
  )
  return {
    ...toShowSummary(show),
    status: show.status,
    network: show.network?.name ?? show.webChannel?.name ?? null,
    nextEpisode: toEpisode(show._embedded?.nextepisode),
    previousEpisode: toEpisode(show._embedded?.previousepisode),
  }
}

/** Fetch schedules for many shows, a few at a time to respect rate limits. */
export async function getSchedules(ids, { signal, concurrency = 4 } = {}) {
  const results = new Array(ids.length)
  let cursor = 0

  async function worker() {
    while (cursor < ids.length) {
      const i = cursor++
      try {
        results[i] = { ok: true, data: await getShowSchedule(ids[i], signal) }
      } catch (error) {
        if (error.name === 'AbortError') throw error
        results[i] = { ok: false, id: ids[i], error: error.message }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, worker))
  return results
}

function toShowSummary(show) {
  return {
    id: show.id,
    name: show.name,
    image: show.image?.medium ?? null,
    premiered: show.premiered ?? null,
    status: show.status ?? null,
    network: show.network?.name ?? show.webChannel?.name ?? null,
  }
}

function toEpisode(ep) {
  if (!ep) return null
  return {
    id: ep.id,
    name: ep.name,
    season: ep.season,
    number: ep.number,
    airdate: ep.airdate || null,
    airtime: ep.airtime || null,
    // ISO timestamp in UTC; the most reliable field for local-time display.
    airstamp: ep.airstamp || null,
  }
}
