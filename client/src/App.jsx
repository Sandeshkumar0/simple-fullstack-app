import { useCallback, useEffect, useState } from 'react'
import AccountForm from './AccountForm.jsx'
import GreetingDemo from './GreetingDemo.jsx'
import Workspace from './Workspace.jsx'
import { request } from './api.js'
import './App.css'

export default function App() {
  const [session, setSession] = useState({ phase: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState('')
  const expireSession = useCallback(() => {
    setSession({ phase: 'guest' })
    setError('Your session ended. Sign in to continue.')
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    request('/api/me', { signal: controller.signal }).then(({ user }) => {
      if (!controller.signal.aborted) setSession({ phase: 'active', user })
    }).catch(error => {
      if (controller.signal.aborted) return
      setSession(error.status === 401 ? { phase: 'guest' } : { phase: 'failed', message: error.message })
    })
    return () => controller.abort()
  }, [attempt])

  async function signOut() {
    setSigningOut(true)
    setError('')
    try {
      await request('/api/auth/logout', { method: 'POST' })
      setSession({ phase: 'guest' })
    } catch (error) {
      if (error.status === 401) expireSession()
      else setError(error.message)
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a href="/" className="brand"><span aria-hidden="true">✓</span>Daymark</a>
          {session.phase === 'active' && (
            <div className="account">
              <span title={session.user.email}>{session.user.email}</span>
              <button type="button" disabled={signingOut} onClick={signOut}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          )}
        </div>
      </header>
      <div className="shell">
        {error && <p className="error global-error" role="alert">{error}</p>}
        {session.phase === 'loading' && <main className="panel startup" role="status">Loading your workspace…</main>}
        {session.phase === 'failed' && (
          <main className="panel startup">
            <p className="error" role="alert">{session.message}</p>
            <button onClick={() => {
              setSession({ phase: 'loading' })
              setAttempt(attempt + 1)
            }}>Try again</button>
          </main>
        )}
        {session.phase === 'guest' && <AccountForm onSignIn={user => {
          setError('')
          setSession({ phase: 'active', user })
        }} />}
        {session.phase === 'active' && <Workspace key={session.user.id} user={session.user} onExpired={expireSession} />}
        <footer><GreetingDemo /></footer>
      </div>
    </>
  )
}
