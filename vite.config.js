import fs from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import seoPlugin from './seo/plugin.js'
import curatedShows from './seo/shows.js'

// Hand-picked shows first (they win on duplicates), then ones found automatically
// by `npm run discover-shows`.
const discovered = JSON.parse(fs.readFileSync(new URL('./seo/discovered-shows.json', import.meta.url), 'utf8'))
const showEntries = [...curatedShows, ...discovered.shows]

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [
      react(),
      // VITE_SITE_URL: public URL of the site, e.g. https://whenisitback.com
      // VITE_GA_ID: Google Analytics 4 measurement ID (production builds only)
      seoPlugin({ siteUrl: env.VITE_SITE_URL, entries: showEntries, gaId: env.VITE_GA_ID }),
    ],
  }
})
