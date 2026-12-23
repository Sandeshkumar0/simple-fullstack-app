import { HttpError } from './http.js';

const DEFAULT_TODO_URL = 'https://jsonplaceholder.typicode.com/todos/1';
const MAX_UPSTREAM_BYTES = 16 * 1024;

async function fetchExampleTodo(url = DEFAULT_TODO_URL) {
  const signal = AbortSignal.timeout(3000);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error('Unexpected upstream response');
    }
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_UPSTREAM_BYTES) {
        await reader.cancel();
        throw new Error('Upstream response is too large');
      }
      chunks.push(value);
    }
    const todo = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!todo || !Number.isSafeInteger(todo.id) || typeof todo.title !== 'string' || typeof todo.completed !== 'boolean') {
      throw new Error('Unexpected upstream data');
    }
    return { id: todo.id, title: todo.title, done: todo.completed };
  } catch {
    if (signal.aborted) throw new HttpError(504, 'External API timed out');
    throw new HttpError(502, 'External API returned an invalid response or is unavailable');
  }
}

export { fetchExampleTodo };
