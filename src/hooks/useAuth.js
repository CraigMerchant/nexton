import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'

/** Current Supabase user (or null), plus whether the initial check has finished. */
export function useAuth() {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(!supabase)

  useEffect(() => {
    if (!supabase) return
    // Fires INITIAL_SESSION straight away, then on every sign-in/out. Also picks
    // up the session from the magic-link redirect URL.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return { user, ready }
}

export async function sendMagicLink(email) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin + window.location.pathname },
  })
  if (error) throw error
}

export async function signOut() {
  await supabase.auth.signOut()
}
