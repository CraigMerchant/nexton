#!/usr/bin/env node
// Finds popular shows that are airing now and adds them to seo/discovered-shows.json,
// so they get their own /next-episode/ page on the next build.
//
//   npm run discover-shows
//
// Runs weekly via .github/workflows/discover-shows.yml, which commits the file.
// Shows are only ever added, never removed, so pages keep their URLs (and
// rankings) through mid-season breaks. Ended shows are skipped at build time.
// To stop a show getting a page, add its TVmaze id to `blocked` in the JSON file.

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getJson, slugify } from './fetchShows.js'
import curated from './shows.js'

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'discovered-shows.json')

const DAYS_AHEAD = 14 // look at the schedule for the next two weeks
const MIN_WEIGHT = 90 // TVmaze popularity score (0–100)
const MAX_NEW_PER_RUN = 25 // add gradually, in batches
const COUNTRIES = ['US', 'GB'] // network/cable schedules; streaming comes from the web schedule
const TYPES = new Set(['Scripted', 'Animation', 'Reality']) // skip talk, news, sport, game shows

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const norm = (s) => slugify(s)

async function main() {
  const file = JSON.parse(await fs.readFile(FILE, 'utf8').catch(() => '{"shows":[],"blocked":[]}'))
  file.shows ??= []
  file.blocked ??= []

  const known = new Set(file.shows.map((s) => s.id))
  const blocked = new Set(file.blocked)
  const curatedNames = new Set(curated.map((c) => norm(c.name)))
  const takenSlugs = new Set([...curated.map((c) => c.slug ?? slugify(c.name)), ...file.shows.map((s) => s.slug)])

  // Collect shows with a regular episode in the next DAYS_AHEAD days.
  const candidates = new Map()
  const today = new Date()
  for (let d = 0; d < DAYS_AHEAD; d++) {
    const date = new Date(today.getTime() + d * 86_400_000).toISOString().slice(0, 10)
    const lists = await Promise.all([
      ...COUNTRIES.map((c) => getJson(`/schedule?country=${c}&date=${date}`)),
      getJson(`/schedule/web?date=${date}`),
    ])
    for (const ep of lists.flat()) {
      const show = ep.show ?? ep._embedded?.show
      if (!show || ep.type !== 'regular') continue
      if (!TYPES.has(show.type) || show.language !== 'English') continue
      if ((show.weight ?? 0) < MIN_WEIGHT || show.status === 'Ended') continue
      if (known.has(show.id) || blocked.has(show.id) || curatedNames.has(norm(show.name))) continue
      candidates.set(show.id, show)
    }
    await sleep(600) // stay well under TVmaze's ~20 calls per 10 seconds
  }

  const picked = [...candidates.values()]
    .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0) || a.name.localeCompare(b.name))
    .slice(0, MAX_NEW_PER_RUN)

  const added = picked.map((show) => {
    let slug = slugify(show.name)
    if (takenSlugs.has(slug)) slug = `${slug}-${show.premiered?.slice(0, 4) ?? show.id}`
    if (takenSlugs.has(slug)) slug = `${slugify(show.name)}-${show.id}`
    takenSlugs.add(slug)
    return { id: show.id, name: show.name, slug, added: today.toISOString().slice(0, 10) }
  })

  file.shows = [...file.shows, ...added].sort((a, b) => a.name.localeCompare(b.name))
  await fs.writeFile(FILE, JSON.stringify(file, null, 2) + '\n')

  console.log(`Found ${candidates.size} new airing shows; added ${added.length}:`)
  for (const s of added) console.log(`  + ${s.name} (/next-episode/${s.slug}/)`)
  console.log(`${file.shows.length} discovered shows in total.`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
