import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import seoPlugin from './seo/plugin.js'
import curatedShows from './seo/shows.js'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [
      react(),
      // VITE_SITE_URL: public URL of the site, e.g. https://whenisitback.com
      // VITE_GA_ID: Google Analytics 4 measurement ID (production builds only)
      seoPlugin({ siteUrl: env.VITE_SITE_URL, entries: curatedShows, gaId: env.VITE_GA_ID }),
    ],
  }
})
