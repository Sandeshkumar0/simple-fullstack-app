export async function request(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  })
  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    const error = new Error(data?.error || `Request failed (${response.status}). Try again.`)
    error.status = response.status
    throw error
  }
  return data;
}

export function sendHello(name, baseUrl = '') {
  return request(`${baseUrl}/hello`, { method: 'POST', body: { name } })
}

export function listTasks(status, before, signal) {
  const query = new URLSearchParams({ status })
  if (before !== null) query.set('before', before)
  return request(`/api/tasks?${query}`, { signal })
}
