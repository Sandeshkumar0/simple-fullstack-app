import { useState } from 'react'
import { sendHello } from './api'

function App() {

  const [name, setName] = useState('');
  const [message, setMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const sendData = async () => {
    if (loading) return;
    setLoading(true); setError('');
    try { const data=await sendHello(name, import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'); setMessage(data.message); }
    catch { setError('The server could not complete the request. Check that it is running, then retry.'); }
    finally { setLoading(false); }
  };

  return (
    <div style={{ padding: '40px' }}>
      <h1>Frontend</h1>

      <input aria-label="Your name"
        type="text"
        placeholder="name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />

      <button onClick={sendData} disabled={loading}>{loading ? "Sending…" : "SEND"}</button>
      {error && <p role="alert">{error}</p>}

      <p role="status">{message}</p>

    </div>
  )
}

export default App;