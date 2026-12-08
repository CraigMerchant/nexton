// Build-time TVmaze fetching for the pre-rendered show pages (runs in Node).

const BASE = 'https://api.tvmaze.com'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function getJson(path, attempt = 0) {
  const res = await fetch(BASE + path)
  if (res.status === 429 && attempt < 5) {
    // TVmaze rate limit (~20 calls / 10s): back off and retry.
    await sleep(2000 * (attempt + 1))
    return getJson(path, attempt + 1)
  }
  if (!res.ok) throw new Error(`${res.status} for ${path}`)
  return res.json()
}

export function slugify(name) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const norm = (s) => slugify(s)

/** Find the TVmaze show for a curated entry, using the premiere year to disambiguate. */
async function resolve({ name, year }) {
  const results = (await getJson(`/search/shows?q=${encodeURIComponent(name)}`)).map((r) => r.show)
  const yearOf = (s) => Number(s.premiered?.slice(0, 4))
  return (
    results.find((s) => norm(s.name) === norm(name) && (!year || yearOf(s) === year)) ??
    results.find((s) => !year || yearOf(s) === year) ??
    null
  )
}

export async function loadShow(entry) {
  const match = await resolve(entry)
  if (!match) return null
  const show = await getJson(`/shows/${match.id}?embed[]=nextepisode&embed[]=previousepisode`)
  const episodes = await getJson(`/shows/${match.id}/episodes`)
  const now = Date.now()
  return {
    slug: entry.slug ?? slugify(entry.name),
    show,
    next: show._embedded?.nextepisode ?? null,
    previous: show._embedded?.previousepisode ?? null,
    upcoming: episodes.filter((e) => e.airstamp && Date.parse(e.airstamp) > now).slice(0, 8),
    seasons: episodes.reduce((m, e) => Math.max(m, e.season || 0), 0),
  }
}

/** Load every curated show, a few at a time. Missing/failed shows are skipped with a warning. */
export async function fetchCuratedShows(entries, log = console) {
  const out = []
  let i = 0
  async function worker() {
    while (i < entries.length) {
      const entry = entries[i++]
      try {
        const data = await loadShow(entry)
        if (data) out.push(data)
        else log.warn(`[show-pages] No TVmaze match for "${entry.name}" (${entry.year})`)
      } catch (err) {
        log.warn(`[show-pages] Failed to load "${entry.name}": ${err.message}`)
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  return out.sort((a, b) => a.show.name.localeCompare(b.show.name))
}
