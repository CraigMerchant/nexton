// HTML templates for the pre-rendered show pages.

export const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const stripTags = (html) =>
  String(html ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()

const code = (ep) =>
  `S${String(ep.season ?? 0).padStart(2, '0')}E${ep.number != null ? String(ep.number).padStart(2, '0') : '??'}`

const channel = (show) => show.network ?? show.webChannel ?? null

/** Time zone the show airs in (network's country), used for the static text. */
function zoneOf(show) {
  return channel(show)?.country?.timezone ?? 'America/New_York'
}

/** Friendly zone name, e.g. "Eastern Time", "United Kingdom Time". */
function zoneName(timeZone) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longGeneric' })
      .formatToParts(new Date())
      .find((p) => p.type === 'timeZoneName').value
  } catch {
    return timeZone.replace(/_/g, ' ') + ' time'
  }
}

/** "Thursday 15 January 2027 at 9:00 pm EST" in the network's own time zone. */
function formatAir(ep, show) {
  if (!ep) return ''
  const timeZone = zoneOf(show)
  const locale = timeZone.startsWith('America/') ? 'en-US' : 'en-GB'
  if (!ep.airstamp) return ep.airdate || 'date to be announced'
  const d = new Date(ep.airstamp)
  const date = d.toLocaleDateString(locale, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone,
  })
  if (!ep.airtime) return date
  const time = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'short' })
  return `${date} at ${time}`
}

/** "Thursday, December 17 at 9:00 PM EST" (year only if not this year), for snippets. */
function shortAir(ep, show) {
  if (!ep?.airstamp) return ep?.airdate || 'soon'
  const timeZone = zoneOf(show)
  const d = new Date(ep.airstamp)
  const otherYear = d.getFullYear() !== new Date().getFullYear()
  const date = d.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: otherYear ? 'numeric' : undefined, timeZone,
  })
  if (!ep.airtime) return `on ${date}`
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'short' })
  return `${date} at ${time}`
}

const shortDate = (ep, show) =>
  ep?.airstamp
    ? new Date(ep.airstamp).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: zoneOf(show) })
    : ep?.airdate || 'TBA'

/** Google Analytics 4 (gtag.js) snippet, or '' when no valid measurement ID is given. */
export function gaSnippet(gaId) {
  if (!gaId || !/^G-[A-Z0-9]+$/.test(gaId)) return ''
  return `<script async src="https://www.googletagmanager.com/gtag/js?id=${gaId}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');</script>`
}

function layout({ title, description, canonical, ogImage, css, head = '', body, gaId }) {
  return `<!doctype html>
<html lang="en">
<head>
${gaSnippet(gaId)}
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<meta name="theme-color" content="#111114" />
<meta name="color-scheme" content="dark" />
${canonical ? `<link rel="canonical" href="${esc(canonical)}" />\n<meta property="og:url" content="${esc(canonical)}" />` : ''}
<meta property="og:type" content="website" />
<meta property="og:site_name" content="When Is It Back" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}" />\n<meta name="twitter:image" content="${esc(ogImage)}" />` : ''}
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" type="image/svg+xml" href="/tv.svg" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="preconnect" href="https://api.tvmaze.com" crossorigin />
${css.map((href) => `<link rel="stylesheet" href="/${esc(href)}" />`).join('\n')}
${head}
</head>
<body>
<div class="app sp">
  <header class="sp-header">
    <a href="/" class="logo sp-logo" aria-label="When Is It Back home">WhenIsIt<span>Back</span></a>
    <a href="/" class="pill">Open the tracker</a>
  </header>
${body}
  <footer class="footer">
    Show and episode data from <a href="https://www.tvmaze.com" rel="noopener">TVmaze</a>, licensed under
    <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">CC BY-SA</a>.
  </footer>
</div>
</body>
</html>
`
}

/** The answer to "when is the next episode?", as plain sentences. */
function answerText({ show, next, previous }) {
  const name = esc(show.name)
  const where = channel(show) ? ` on ${esc(channel(show).name)}` : ''
  if (next) {
    const title = next.name ? `, “${esc(next.name)}”` : ''
    const when = next.airtime ? `airs on ${esc(formatAir(next, show))}` : `is scheduled for ${esc(formatAir(next, show))}`
    return `The next episode of ${name} is Season ${next.season}, Episode ${next.number ?? '?'}${title}. It ${when}${where}.`
  }
  if (show.status === 'Ended') {
    const last = previous
      ? ` The final episode, ${code(previous)}${previous.name ? ` “${esc(previous.name)}”` : ''}, aired on ${esc(formatAir(previous, show))}.`
      : ''
    return `${name} has ended, so there are no new episodes coming.${last}`
  }
  const last = previous
    ? ` The most recent episode, ${code(previous)}${previous.name ? ` “${esc(previous.name)}”` : ''}, aired on ${esc(formatAir(previous, show))}.`
    : ''
  return `There's no date for the next episode of ${name} yet.${last} Track it here and you'll see the date as soon as it's announced.`
}

function scheduleText(show) {
  if (show.status === 'Ended') return ''
  const days = show.schedule?.days ?? []
  if (!days.length || !show.schedule?.time) return ''
  const plural = days.map((d) => `${d}s`)
  const list = plural.length > 1 ? `${plural.slice(0, -1).join(', ')} and ${plural.at(-1)}` : plural[0]
  return `New episodes of ${esc(show.name)} usually air on ${esc(list)} at ${esc(show.schedule.time)} ${esc(zoneName(zoneOf(show)))}${channel(show) ? ` on ${esc(channel(show).name)}` : ''}.`
}

export function renderShowPage(data, { siteUrl, css, clientScript, others, gaId }) {
  const { show, next, previous, upcoming, seasons, slug } = data
  const canonical = siteUrl ? `${siteUrl}/next-episode/${slug}/` : null
  const image = show.image?.original ?? show.image?.medium ?? null
  const summary = stripTags(show.summary)
  const net = channel(show)?.name

  // Titles and descriptions mirror how people search: most queries spell out the
  // episode ("abbott elementary season 6 episode 8 release date"), so we do too,
  // and the description leads with the actual date so the answer is in the snippet.
  const epWords = (ep) => `Season ${ep.season} Episode ${ep.number ?? '?'}`
  const title = next
    ? `${show.name} ${epWords(next)} Release Date & Time | When Is It Back`
    : show.status === 'Ended'
      ? `Is ${show.name} Coming Back? Series Status | When Is It Back`
      : `When Is ${show.name} Back? Next Episode Release Date | When Is It Back`
  const lastLine = previous
    ? ` The latest episode, ${epWords(previous)}, aired ${shortAir(previous, show)}.`
    : ''
  const description = next
    ? `${show.name} ${epWords(next)}${next.name ? ` ("${next.name}")` : ''} ${next.airtime ? 'airs' : 'is out'} ${shortAir(next, show)}${net ? ` on ${net}` : ''}. See the countdown, upcoming episodes and air times in your time zone.`
    : show.status === 'Ended'
      ? `${show.name} has ended, so no new episodes are coming.${lastLine}`
      : `When is ${show.name} back? There's no date for the next episode yet.${lastLine} Track ${show.name} for free and see the date as soon as it's announced.`

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TVSeries',
    name: show.name,
    ...(summary && { description: summary }),
    ...(image && { image }),
    ...(show.premiered && { startDate: show.premiered }),
    ...(show.ended && { endDate: show.ended }),
    ...(show.genres?.length && { genre: show.genres }),
    ...(seasons && { numberOfSeasons: seasons }),
    ...(canonical && { url: canonical }),
    ...(net && { productionCompany: { '@type': 'Organization', name: net } }),
    ...(next && {
      episode: {
        '@type': 'TVEpisode',
        name: next.name || code(next),
        episodeNumber: next.number,
        partOfSeason: { '@type': 'TVSeason', seasonNumber: next.season },
        ...(next.airdate && { datePublished: next.airdate }),
      },
    }),
  }

  const details = [
    ['Network', net],
    ['Status', show.status],
    ['Premiered', show.premiered && new Date(show.premiered).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })],
    ['Seasons', seasons || null],
    ['Genres', show.genres?.join(', ')],
  ].filter(([, v]) => v)

  const body = `
  <main>
    <nav class="sp-crumbs" aria-label="Breadcrumb">
      <a href="/">When Is It Back</a> › <a href="/next-episode/">Next episode dates</a> › <span>${esc(show.name)}</span>
    </nav>

    <div class="sp-hero">
      ${image ? `<img class="sp-poster" src="${esc(show.image.medium ?? image)}" alt="${esc(show.name)} poster" width="210" height="295" />` : ''}
      <div class="sp-hero-text">
        <h1>When is the next episode of ${esc(show.name)}?</h1>

        <div class="sp-answer" id="next-episode" data-show-id="${show.id}">
          ${
            next
              ? `<p class="sp-answer-label">Next episode <span class="badge" data-countdown="${esc(next.airstamp ?? '')}" hidden></span></p>
          <p class="sp-answer-ep"><span class="ep-code">${code(next)}</span> ${esc(next.name ?? '')}</p>
          <p class="sp-answer-date" data-local-time="${esc(next.airstamp ?? '')}" data-has-time="${next.airtime ? '1' : ''}">${esc(formatAir(next, show))}</p>`
              : `<p class="sp-answer-label">Next episode</p>
          <p class="sp-answer-ep">${show.status === 'Ended' ? 'Series ended' : 'Not announced yet'}</p>`
          }
        </div>

        <p>${answerText(data)}</p>
        ${scheduleText(show) ? `<p>${scheduleText(show)}</p>` : ''}

        <a class="pill pill-accent sp-cta" href="/?add=${show.id}">Track ${esc(show.name)}</a>
        <p class="muted small">Free, and you don't need an account. We'll show you every new episode date for the shows you follow.</p>
      </div>
    </div>

    ${
      upcoming.length
        ? `<section>
      <h2>Upcoming ${esc(show.name)} episodes</h2>
      <table class="sp-table">
        <thead><tr><th>Episode</th><th>Title</th><th>Air date</th></tr></thead>
        <tbody>
          ${upcoming.map((e) => `<tr><td class="ep-code">${code(e)}</td><td>${esc(e.name || 'TBA')}</td><td>${esc(shortDate(e, show))}</td></tr>`).join('\n          ')}
        </tbody>
      </table>
    </section>`
        : ''
    }

    ${
      previous
        ? `<section>
      <h2>Latest episode</h2>
      <p><span class="ep-code">${code(previous)}</span> ${previous.name ? `“${esc(previous.name)}”` : ''}, aired ${esc(formatAir(previous, show))}.</p>
    </section>`
        : ''
    }

    <section>
      <h2>About ${esc(show.name)}</h2>
      ${summary ? `<p>${esc(summary)}</p>` : ''}
      <dl class="sp-details">
        ${details.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('\n        ')}
      </dl>
    </section>

    <section>
      <h2>Next episode dates for other shows</h2>
      <ul class="sp-links">
        ${others.filter((o) => o.slug !== slug).map((o) => `<li><a href="/next-episode/${esc(o.slug)}/">${esc(o.show.name)}</a></li>`).join('\n        ')}
      </ul>
    </section>
  </main>`

  return layout({
    title,
    description,
    canonical,
    ogImage: image,
    css,
    gaId,
    head: `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>\n<script type="module">${clientScript}</script>`,
    body,
  })
}

export function renderIndexPage(shows, { siteUrl, css, clientScript, gaId }) {
  const time = (d) => (d.next?.airstamp ? Date.parse(d.next.airstamp) : Infinity)
  const sorted = [...shows].sort((a, b) => time(a) - time(b) || a.show.name.localeCompare(b.show.name))
  const canonical = siteUrl ? `${siteUrl}/next-episode/` : null
  const body = `
  <main>
    <nav class="sp-crumbs" aria-label="Breadcrumb"><a href="/">When Is It Back</a> › <span>Next episode dates</span></nav>
    <h1>Next episode air dates for popular TV shows</h1>
    <p>When is the next episode on? Here are the next air dates for some of the most popular TV and streaming shows, soonest first. To follow any show, not just these, <a href="/">open the tracker</a>.</p>
    <ul class="cards sp-index">
      ${sorted
        .map(
          (d) => `<li class="card${d.next ? '' : ' card-dim'}">
        ${d.show.image?.medium ? `<img class="poster" src="${esc(d.show.image.medium)}" alt="" loading="lazy" width="68" height="96" />` : '<div class="poster placeholder"></div>'}
        <div class="card-body">
          <div class="card-head"><h2><a href="/next-episode/${esc(d.slug)}/">${esc(d.show.name)}</a></h2>${d.next ? `<span class="badge" data-countdown="${esc(d.next.airstamp ?? '')}" hidden></span>` : ''}</div>
          ${channel(d.show) ? `<p class="network">${esc(channel(d.show).name)}</p>` : ''}
          ${
            d.next
              ? `<p class="ep"><span class="ep-code">${code(d.next)}</span><span class="ep-name">${esc(d.next.name ?? '')}</span></p>
          <p class="ep-date" data-local-time="${esc(d.next.airstamp ?? '')}" data-has-time="${d.next.airtime ? '1' : ''}">${esc(formatAir(d.next, d.show))}</p>`
              : `<p class="muted">${d.show.status === 'Ended' ? 'Series has ended.' : 'No next episode announced.'}</p>`
          }
        </div>
      </li>`,
        )
        .join('\n      ')}
    </ul>
  </main>`
  return layout({
    title: 'Next Episode Air Dates for Popular TV Shows | When Is It Back',
    description:
      'When is the next episode on? The next air dates for the most popular TV and streaming shows, soonest first, with a countdown to each.',
    canonical,
    ogImage: siteUrl ? `${siteUrl}/og-image.png` : null,
    css,
    gaId,
    head: `<script type="module">${clientScript}</script>`,
    body,
  })
}
