import { useState } from 'react'
import { request } from './api.js'

export default function AccountForm({ onSignIn }) {
  const [mode, setMode] = useState('login')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const joining = mode === 'register'

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const credentials = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const { user } = await request(`/api/auth/${mode}`, { method: 'POST', body: credentials })
      onSignIn(user)
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-intro">
        <div className="auth-mark" aria-hidden="true">✓</div>
        <h1>Make time for<br />what matters.</h1>
        <p>Organize your tasks, track what’s done, and pick up where you left off.</p>
      </section>
      <section className="panel auth-panel" aria-labelledby="auth-heading">
        <h2 id="auth-heading">{joining ? 'Create an account' : 'Sign in to Daymark'}</h2>
        <form onSubmit={submit}>
          <label htmlFor="account-email">Email</label>
          <input id="account-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} required />
          <label htmlFor="account-password">Password</label>
          <input id="account-password" name="password" type="password" minLength={12} maxLength={256}
            autoComplete={joining ? 'new-password' : 'current-password'}
            aria-describedby={joining ? 'password-hint' : undefined} required />
          {joining && <small id="password-hint">Use at least 12 characters.</small>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : joining ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="auth-switch">
          {joining ? 'Already have an account?' : 'New to Daymark?'}
          <button className="text-button" type="button" disabled={busy} onClick={() => {
            setError('')
            setMode(joining ? 'login' : 'register')
          }}>{joining ? 'Sign in instead' : 'Create an account'}</button>
        </p>
      </section>
    </main>
  )
}
