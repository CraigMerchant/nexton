import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'

// Email + password accounts through Supabase Auth.
//
// There's no email provider set up yet, so "Confirm email" must be turned OFF in
// Supabase (Authentication → Sign In / Providers → Email). Otherwise sign-up
// tries to send a confirmation email and the account can't be used. Password
// reset emails also need an email provider, so they aren't offered yet.

export const MIN_PASSWORD_LENGTH = 8
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Current Supabase user (or null), plus whether the initial check has finished. */
export function useAuth() {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(!supabase)

  useEffect(() => {
    if (!supabase) return
    // Fires INITIAL_SESSION straight away, then on every sign-in/out.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return { user, ready }
}

/** Turn Supabase errors into messages a person can act on. */
function friendlyError(error) {
  const code = error?.code ?? ''
  const msg = error?.message ?? ''
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg))
    return 'Wrong email or password.'
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(msg))
    return 'There is already an account with that email. Try signing in instead.'
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || /rate limit/i.test(msg))
    return 'Too many attempts. Wait a minute and try again.'
  if (code === 'email_not_confirmed')
    return "This account isn't active yet. Please try again later."
  return msg || 'Something went wrong. Please try again.'
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new Error(friendlyError(error))
}

export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password })
  if (error) throw new Error(friendlyError(error))
  // If "Confirm email" is still on in Supabase, sign-up returns no session (and,
  // for an existing address, a placeholder user with no identities) instead of
  // an error.
  if (!data.session) {
    if (data.user && data.user.identities?.length === 0)
      throw new Error('There is already an account with that email. Try signing in instead.')
    // Developer hint: Supabase has "Confirm email" turned ON. Turn it off under
    // Authentication → Sign In / Providers → Email → Confirm email, then delete
    // any accounts created while it was on (Authentication → Users).
    console.warn('[auth] Sign-up returned no session: turn off "Confirm email" in Supabase (Authentication → Sign In / Providers → Email).')
    throw new Error("We couldn't finish creating your account. Please try again later.")
  }
}

export async function signOut() {
  await supabase.auth.signOut()
}
