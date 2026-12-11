# When Is It Back

Live at [whenisitback.com](https://whenisitback.com).

Track TV shows and see when the next episode airs. Data comes from the free [TVmaze API](https://www.tvmaze.com/api).

```bash
npm install
npm run dev
```

## How it works

- Search for a show and add it. Only the show's id, name and poster are stored.
- **Signed out:** the list is kept in `localStorage` (`nexton.shows.v1`, a key left over from the app's original name; changing it would lose people's saved lists), so people can try the app without signing up.
- **Signed in** (email and password, through Supabase Auth): the list is kept in the Supabase table `user_shows`. On sign-in, any shows saved locally are merged into the account (duplicates are ignored) and the local copy is cleared.
- Each time the app loads, it fetches next-episode data fresh from TVmaze. It also refreshes when you return to a tab that has been open for over 30 minutes, and there's a Refresh button.
- Shows are grouped into **Coming up**, **Waiting for news** and **Ended**. Air times are shown in your local time zone.

## Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run `supabase/schema.sql`. It creates the `user_shows` table and a Row Level Security policy so each user can only see and change their own rows.
3. Under **Authentication → URL Configuration**, set the Site URL to `http://localhost:5173`, and add any deployed URL to the Redirect URLs.
4. Copy `.env.example` to `.env.local` and fill in the project URL and the anon/publishable key from **Project Settings → API**. Restart `npm run dev`.

Without `.env.local`, the app runs in local-only mode and the Sign in button is hidden.

### Accounts: email and password

Sign-in uses an email address and password. There's no email provider set up yet, so:

- In Supabase, go to **Authentication → Sign In / Providers → Email** and turn **Confirm email** off. If it's left on, new accounts wait for a confirmation email that never arrives, and they can't sign in.
- Email addresses aren't verified, and there's no "forgot password" option, since both need an email provider. Once you've added one under **Authentication → Emails**, you can turn confirmation back on and add password resets (`supabase.auth.resetPasswordForEmail`).
- Passwords need at least 8 characters (Supabase's own minimum is 6).

## SEO

- `index.html` has the title, meta description, social preview tags, `WebApplication` structured data, and an About and FAQ section written into the HTML. Search engines can read that section without running JavaScript.
- `VITE_SITE_URL` is set to `https://whenisitback.com` in `.env.production`. Production builds use it to add the canonical link, `og:url` and an absolute `og:image`, and to write `robots.txt` and `sitemap.xml`. The sitemap lists the home page, `/next-episode/` and every show page, and `robots.txt` points to it. In `npm run dev` you can preview both at `/sitemap.xml` and `/robots.txt`. Submit `https://whenisitback.com/sitemap.xml` in Google Search Console and Bing Webmaster Tools.
- The social preview image is `public/og-image.png` (1200×630).

### Show pages (`/next-episode/<show>/`)

`npm run build` creates a static page for each show listed in `seo/shows.js` (about 45 popular series). Each page answers "When is the next episode of X?" and includes the next episode's date and time, upcoming episodes, the latest episode, show details, structured data, links to the other shows, and a "Track this show" button. The button opens the app with `/?add=<id>`, which adds the show automatically. There's also an index page at `/next-episode/` that lists every show by next air date, and the home page links to all of them.

- The data comes from TVmaze at build time, so the build needs internet access. Shows that can't be matched or loaded are skipped with a warning. To build without the show pages, set `SKIP_SHOW_PAGES=1`.
- When someone views a page, a small script converts times to their own time zone, adds the countdown, and re-checks TVmaze so the next episode is current.
- Search engines only see what was true at build time, so **rebuild regularly (daily is ideal)**, for example with a scheduled build hook on Netlify or Vercel, or a GitHub Actions cron job.
- Pages come from two lists:
  - `seo/shows.js`: hand-picked shows. Each entry needs the name and premiere year; the year picks the right show when several share a name.
  - `seo/discovered-shows.json`: popular shows found automatically by `npm run discover-shows` (`seo/discover.js`). It looks at TVmaze's US, UK and streaming schedules for the next 14 days and adds up to 25 English-language scripted, animated or reality shows per run, with a TVmaze popularity score of 90 or more. Shows are only ever added, so pages keep their URLs through mid-season breaks. To stop a show getting a page, put its TVmaze id in `blocked`.
- `.github/workflows/discover-shows.yml` runs the discovery every Monday and commits any new shows. You can also run it by hand from the repo's **Actions** tab.
- Shows that have ended are skipped at build time, so they don't leave thin pages behind.
- Page titles spell out the episode ("Abbott Elementary Season 6 Episode 8 Release Date & Time"), because that's how most searches are phrased. Descriptions lead with the air date and network.
- In `npm run dev`, the show pages are rendered when you request them, so you can preview them at `/next-episode/...`. Data is cached for 10 minutes. The first load of `/next-episode/` takes a while, because it fetches every show.
- Search engines find the pages through three routes: the "Popular shows" link in the app header, the links in the home page's About section (in the static HTML, so crawlers can read them without JavaScript), and `sitemap.xml`. Each show page also links to all the others.

## Analytics

Google Analytics 4 (`VITE_GA_ID` in `.env.production`) is added to the home page and every show page in production builds only, so dev visits aren't counted. Besides page views, the app sends these events through `src/lib/analytics.js`:

| Event | When | Parameters |
|---|---|---|
| `add_show` | A show is added | `show_id`, `show_name`, `source` (`search` or `show_page`), `signed_in` |
| `remove_show` | A show is removed | `show_id`, `show_name` |
| `sign_up` | An account is created | `method: password` |
| `login` | Someone signs in | `method: password` |
| `sync_local_shows` | Shows saved on the device are moved into an account | `count` |



```
src/
  api/tvmaze.js          TVmaze calls (search, show + next episode, batched fetch)
  lib/supabase.js        Supabase client (null when not configured)
  lib/analytics.js       track() helper for Google Analytics events
  storage/
    showStore.js         picks local or remote store; syncs local → account on sign-in
    localStore.js        localStorage store
    remoteStore.js       Supabase store
  components/            ShowSearch, ShowCard, AuthControls
  hooks/                 useAuth (session, sign-in/sign-up), useDebouncedValue
seo/
  plugin.js              Vite plugin: meta tags, show pages, robots.txt, sitemap
  shows.js               curated list of shows that get a page
  fetchShows.js          build-time TVmaze fetching
  render.js              HTML templates for show pages and index
  showPageClient.js      small script on the show pages (local times, live refresh)
supabase/schema.sql      table + RLS policy
  utils/dates.js         relative labels and local-time formatting
```
