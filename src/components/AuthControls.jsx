import { useState } from 'react'
import { sendMagicLink, signOut } from '../hooks/useAuth.js'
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
      {open && <SignInForm onClose={() => onOpenChange(false)} />}
    </div>
  )
}

function SignInForm({ onClose }) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState('idle') // idle | sending | sent | error
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setStatus('sending')
    try {
      await sendMagicLink(email.trim())
      track('sign_in_link_sent')
      setStatus('sent')
    } catch (err) {
      setError(err.message || 'Something went wrong.')
      setStatus('error')
    }
  }

  return (
    <div className="signin" role="dialog" aria-label="Sign in">
      {status === 'sent' ? (
        <>
          <p className="signin-title">Check your email</p>
          <p className="muted small">
            We sent a sign-in link to <strong>{email}</strong>. Open it on this device and
            you'll be signed in.
          </p>
          <button className="pill" onClick={onClose}>
            Done
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          <p className="signin-title">Sign in to sync your shows</p>
          <p className="muted small">We'll email you a link. No password needed.</p>
          <input
            type="email"
            required
            autoFocus
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="signin-input"
          />
          {status === 'error' && <p className="error small">{error}</p>}
          <button className="pill pill-accent wide" disabled={status === 'sending'}>
            {status === 'sending' ? 'Sending…' : 'Send magic link'}
          </button>
        </form>
      )}
    </div>
  )
}
