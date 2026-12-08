// Vite plugin for SEO. In `vite build` it:
//  - adds canonical/og:url/og:image tags to index.html (needs VITE_SITE_URL)
//  - fetches the curated shows from TVmaze and writes a static page for each at
//    /next-episode/<slug>/, plus an index at /next-episode/
//  - links to those pages from the home page's About section
//  - writes robots.txt and sitemap.xml (sitemap needs VITE_SITE_URL)
//  - adds the Google Analytics tag to every page (needs VITE_GA_ID)
// In `vite dev`, the show pages are rendered on request so you can preview them.
// Set SKIP_SHOW_PAGES=1 to build without the show pages (e.g. offline).

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchCuratedShows, loadShow, slugify } from './fetchShows.js'
import { esc, gaSnippet, renderIndexPage, renderShowPage } from './render.js'

const here = path.dirname(fileURLToPath(import.meta.url))

function buildRobots(base) {
  const lines = ['User-agent: *', 'Allow: /']
  if (base) lines.push('', `Sitemap: ${base}/sitemap.xml`)
  return lines.join('\n') + '\n'
}

function buildSitemap(base, paths) {
  const today = new Date().toISOString().slice(0, 10)
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((u) => `  <url><loc>${esc(base + u)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`
}

export default function seoPlugin({ siteUrl, entries, gaId }) {
  const base = siteUrl?.replace(/\/+$/, '') || null
  let isBuild = false
  let outDir = 'dist'
  let shows = []
  const curated = entries
    .map((e) => ({ slug: e.slug ?? slugify(e.name), name: e.name }))
    .sort((a, b) => a.name.localeCompare(b.name))

  return {
    name: 'whenisitback-seo',
    enforce: 'post',

    configResolved(config) {
      isBuild = config.command === 'build'
      outDir = path.resolve(config.root, config.build.outDir)
    },

    // Dev only: render /next-episode/ pages on request (cached for 10 minutes).
    configureServer(server) {
      const cache = new Map()
      const cached = async (key, make) => {
        const hit = cache.get(key)
        if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.value
        const value = await make()
        cache.set(key, { at: Date.now(), value })
        return value
      }
      // Preview robots.txt and sitemap.xml in dev. The sitemap lists every curated
      // show here; the build lists only shows that loaded from TVmaze.
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0]
        if (url === '/robots.txt') {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          return res.end(buildRobots(base))
        }
        if (url === '/sitemap.xml') {
          const origin = base ?? `http://${req.headers.host}`
          const paths = ['/', '/next-episode/', ...curated.map((c) => `/next-episode/${c.slug}/`)]
          res.setHeader('Content-Type', 'application/xml; charset=utf-8')
          return res.end(buildSitemap(origin, paths))
        }
        next()
      })

      server.middlewares.use(async (req, res, next) => {
        const m = req.url?.split('?')[0].match(/^\/next-episode\/(?:([a-z0-9-]+)\/?)?$/)
        if (!m) return next()
        try {
          const clientScript = await fs.readFile(path.join(here, 'showPageClient.js'), 'utf8')
          const opts = { siteUrl: base, css: ['src/index.css'], clientScript }
          let html
          if (m[1]) {
            const entry = entries.find((e) => (e.slug ?? slugify(e.name)) === m[1])
            const data = entry && (await cached(m[1], () => loadShow(entry)))
            if (!data) return next()
            const others = curated.map((c) => ({ slug: c.slug, show: { name: c.name } }))
            html = renderShowPage(data, { ...opts, others })
          } else {
            const all = await cached('*', () => fetchCuratedShows(entries))
            html = renderIndexPage(all, opts)
          }
          html = await server.transformIndexHtml(req.url, html)
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(html)
        } catch (err) {
          next(err)
        }
      })
    },

    async buildStart() {
      if (!isBuild || process.env.SKIP_SHOW_PAGES) return
      const started = Date.now()
      shows = await fetchCuratedShows(entries, { warn: (m) => this.warn(m) })
      console.log(`\n[show-pages] Loaded ${shows.length}/${entries.length} shows from TVmaze in ${((Date.now() - started) / 1000).toFixed(1)}s`)
    },

    transformIndexHtml(html) {
      const tags = []
      if (base) {
        const image = `${base}/og-image.png`
        tags.push(
          { tag: 'link', attrs: { rel: 'canonical', href: `${base}/` }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:url', content: `${base}/` }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:image', content: image }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'twitter:image', content: image }, injectTo: 'head' },
        )
      }
      // In a build, link only the shows that loaded. In dev, link the whole curated list.
      const list = isBuild ? shows.map((d) => ({ slug: d.slug, name: d.show.name })) : curated
      const links = list.length
        ? `<ul class="sp-links">
        ${list.map((d) => `<li><a href="/next-episode/${esc(d.slug)}/">${esc(d.name)}</a></li>`).join('\n        ')}
      </ul>`
        : ''
      // Google Analytics: production builds only, so dev visits aren't counted.
      if (isBuild && gaSnippet(gaId)) html = html.replace('<head>', `<head>\n    ${gaSnippet(gaId)}`)
      return { html: html.replace('<!-- popular-shows -->', links), tags }
    },

    async writeBundle(_options, bundle) {
      const css = Object.values(bundle)
        .filter((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
        .map((f) => f.fileName)
      const write = async (rel, content) => {
        const file = path.join(outDir, rel)
        await fs.mkdir(path.dirname(file), { recursive: true })
        await fs.writeFile(file, content)
      }

      const urls = ['/']
      if (shows.length) {
        const clientScript = await fs.readFile(path.join(here, 'showPageClient.js'), 'utf8')
        const opts = { siteUrl: base, css, clientScript, others: shows, gaId }
        for (const data of shows) {
          await write(`next-episode/${data.slug}/index.html`, renderShowPage(data, opts))
          urls.push(`/next-episode/${data.slug}/`)
        }
        await write('next-episode/index.html', renderIndexPage(shows, opts))
        urls.push('/next-episode/')
        console.log(`[show-pages] Wrote ${shows.length} show pages + index`)
      }

      await write('robots.txt', buildRobots(base))
      if (base) await write('sitemap.xml', buildSitemap(base, urls))
      else this.warn('VITE_SITE_URL is not set, so no sitemap.xml was written')
    },
  }
}
