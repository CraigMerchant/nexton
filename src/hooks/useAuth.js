import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { track } from '../lib/analytics.js'

/** Current Supabase user (or null), plus whether the initial check has finished. */
export function useAuth() {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(!supabase)

  useEffect(() => {
    if (!supabase) return
    // Fires INITIAL_SESSION straight away, then on every sign-in/out. Also picks
    // up the session from the magic-link redirect URL.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // GA4's recommended "login" event: sent once, the first time a session
      // appears after this browser requested a magic link.
      if (session && localStorage.getItem(PENDING_LOGIN_KEY)) {
        localStorage.removeItem(PENDING_LOGIN_KEY)
        track('login', { method: 'magic_link' })
      }
      setUser(session?.user ?? null)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return { user, ready }
}

const PENDING_LOGIN_KEY = 'whenisitback.pendingLogin'

export async function sendMagicLink(email) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin + window.location.pathname },
  })
  if (error) throw error
  try {
    localStorage.setItem(PENDING_LOGIN_KEY, '1')
  } catch {
    // Storage unavailable: the login just won't be counted.
  }
}

export async function signOut() {
  await supabase.auth.signOut()
}
