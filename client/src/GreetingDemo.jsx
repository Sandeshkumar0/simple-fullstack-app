import { useState } from 'react'
import { sendHello } from './api.js'

export default function GreetingDemo() {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name')
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const data = await sendHello(name, import.meta.env.VITE_API_BASE_URL || '')
      setMessage(data.message)
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="panel greeting">
      <summary>Greeting API demo</summary>
      <form className="inline-form" onSubmit={submit}>
        <label className="sr-only" htmlFor="greeting-name">Your name</label>
        <input id="greeting-name" name="name" placeholder="Your name" required maxLength={100} />
        <button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send greeting'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </details>
  )
}
