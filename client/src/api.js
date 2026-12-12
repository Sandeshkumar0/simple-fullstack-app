export async function sendHello(name, baseUrl = '') {
  const response = await fetch(`${baseUrl}/hello`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
