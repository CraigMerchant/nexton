import { useState } from 'react'
import { EMAIL_PATTERN, MIN_PASSWORD_LENGTH, signIn, signOut, signUp } from '../hooks/useAuth.js'
import { track } from '../lib/analytics.js'

export default function AuthControls({ user, open, onOpenChange }) {
  if (user) {
    return (
      <div className="auth">
        <span className="auth-email" title={user.email}>
          {user.email}
        </span>
        <button className="pill" onClick={signOut}>
          Sign out
        </button>
      </div>
    )
  }

  return (
    <div className="auth">
      <button className="pill pill-accent" onClick={() => onOpenChange(!open)}>
        Sign in
      </button>
      {open && <AuthForm />}
    </div>
  )
}

function AuthForm() {
  const [mode, setMode] = useState('signin') // signin | signup
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const isSignUp = mode === 'signup'

  function switchMode(next) {
    setMode(next)
    setError('')
  }

  function validate() {
    if (!email.trim() || !password) return 'Enter your email and password.'
    if (!EMAIL_PATTERN.test(email.trim())) return 'That email address doesn’t look right.'
    if (isSignUp && password.length < MIN_PASSWORD_LENGTH)
      return `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`
    return ''
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const problem = validate()
    if (problem) return setError(problem)
    setBusy(true)
    setError('')
    try {
      if (isSignUp) {
        await signUp(email, password)
        track('sign_up', { method: 'password' })
      } else {
        await signIn(email, password)
        track('login', { method: 'password' })
      }
      // On success the auth listener updates the app and closes this form.
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="signin" role="dialog" aria-label={isSignUp ? 'Create account' : 'Sign in'}>
      <div className="auth-tabs" role="tablist">
        <button role="tab" aria-selected={!isSignUp} className={!isSignUp ? 'active' : ''} onClick={() => switchMode('signin')}>
          Sign in
        </button>
        <button role="tab" aria-selected={isSignUp} className={isSignUp ? 'active' : ''} onClick={() => switchMode('signup')}>
          Create account
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <p className="muted small">
          {isSignUp
            ? 'Save your shows and see them on any device.'
            : 'Sign in to see your saved shows on this device.'}
        </p>
        <label className="field">
          <span>Email</span>
          <input
            className="signin-input"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck="false"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <div className="password-wrap">
            <input
              className="signin-input"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="link small"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>
        {isSignUp && (
          <p className="muted small">At least {MIN_PASSWORD_LENGTH} characters.</p>
        )}
        {error && <p className="error small">{error}</p>}
        <button className="pill pill-accent wide" disabled={busy}>
          {busy ? (isSignUp ? 'Creating account…' : 'Signing in…') : isSignUp ? 'Create account' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
