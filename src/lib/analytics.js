// Sends custom events to Google Analytics. The gtag script is only on the page in
// production builds, so in dev (or if it's blocked) these calls do nothing.
export function track(event, params = {}) {
  try {
    window.gtag?.('event', event, params)
  } catch {
    // Analytics must never break the app.
  }
}
