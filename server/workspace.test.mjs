import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from './app.js';
import { openDatabase } from './db.js';

async function start(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

function stop(server) {
  return new Promise(resolve => server.close(resolve));
}

function client(getBase) {
  let cookie;
  return async (path, { method = 'GET', body, origin } = {}) => {
    const response = await fetch(getBase() + path, {
      method,
      headers: {
        ...(cookie && { Cookie: cookie }),
        ...(origin && { Origin: origin }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: response.status, setCookie, data: response.status === 204 ? null : await response.json() };
  };
}

const alice = { email: 'alice@example.test', password: 'alice test password' };
const bob = { email: 'bob@example.test', password: 'bob test password' };

test('cookies, task ownership, filtering, persistence, admin access and logout', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'daymark-'));
  const path = join(directory, 'test.sqlite');
  let db = openDatabase(path);
  let server = createServer(createApp({ db }));
  try {
    let base = await start(server);
    const call = client(() => base);
    const other = client(() => base);
    assert.equal((await call('/api/ready')).status, 200);
    assert.equal((await call('/api/me')).status, 401);
    assert.equal((await call('/api/auth/register', { method: 'POST', body: {} })).status, 400);
    assert.equal((await call('/api/auth/register', { method: 'POST', body: alice, origin: 'https://other.example' })).status, 403);
    const registration = await call('/api/auth/register', { method: 'POST', body: { ...alice, role: 'admin' }, origin: base });
    assert.equal(registration.status, 201);
    assert.match(registration.setCookie, /HttpOnly/i);
    assert.match(registration.setCookie, /SameSite=Strict/i);
    assert.deepEqual(registration.data, { user: { id: 1, email: alice.email, role: 'user' } });
    assert.equal((await call('/api/auth/register', { method: 'POST', body: alice })).status, 409);
    assert.equal((await other('/api/auth/register', { method: 'POST', body: bob })).status, 201);
    assert.equal((await call('/api/admin/stats')).status, 403);
    assert.equal((await call('/api/tasks?status=invalid')).status, 400);
    assert.equal((await call('/api/tasks', { method: 'POST', body: { title: 'x'.repeat(17000) } })).status, 413);

    const first = await call('/api/tasks', { method: 'POST', body: { title: 'First task' }, origin: base });
    const second = await call('/api/tasks', { method: 'POST', body: { title: 'Second task' } });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    const item = `/api/tasks/${first.data.id}`;
    assert.equal((await other(item)).status, 404);
    assert.equal((await other(item, { method: 'DELETE' })).status, 404);
    assert.equal((await other(item, { method: 'PATCH', body: { done: true } })).status, 404);
    assert.equal((await call(item, { method: 'PATCH', body: { done: 'true' } })).status, 400);
    assert.deepEqual((await call(item, { method: 'PATCH', body: { title: 'Updated task', done: true } })).data,
      { id: first.data.id, title: 'Updated task', done: true });
    const page = await call('/api/tasks?limit=1');
    assert.equal(page.data.nextCursor, second.data.id);
    assert.deepEqual(page.data.counts, { total: 2, completed: 1 });
    assert.equal((await call(`/api/tasks?before=${page.data.nextCursor}`)).data.tasks[0].id, first.data.id);
    assert.deepEqual((await call('/api/tasks?status=done')).data.tasks.map(task => task.id), [first.data.id]);
    assert.deepEqual((await call('/api/tasks?status=open')).data.tasks.map(task => task.id), [second.data.id]);
    db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(alice.email);
    db.prepare('UPDATE sessions SET expires_at = 0 WHERE user_id = 2').run();

    await stop(server);
    db.close();
    db = openDatabase(path);
    server = createServer(createApp({ db }));
    base = await start(server);
    assert.deepEqual((await call('/api/admin/stats')).data, { users: 2, tasks: 2 });
    assert.equal((await other('/api/me')).status, 401);
    assert.equal((await call(item)).data.done, true);
    assert.equal((await call(item, { method: 'DELETE' })).status, 204);
    assert.equal((await call(item)).status, 404);
    assert.equal((await call('/api/auth/logout', { method: 'POST', origin: base })).status, 204);
    assert.equal((await call('/api/me')).status, 401);
    assert.equal((await call('/api/auth/login', { method: 'POST', body: { ...alice, password: bob.password } })).status, 401);
    assert.equal((await call('/api/auth/login', { method: 'POST', body: alice })).status, 200);
  } finally {
    await stop(server);
    db.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('integration maps a permitted upstream response and rejects bad responses', async () => {
  let reply = res => res.end(JSON.stringify({ id: 1, title: 'Sample', completed: true, extra: 'ignored' }));
  const upstream = createServer((_req, res) => reply(res));
  const db = openDatabase(':memory:');
  const todoUrl = await start(upstream);
  const server = createServer(createApp({ db, todoUrl, secureCookie: true }));
  try {
    const base = await start(server);
    const call = client(() => base);
    assert.equal((await call('/api/integrations/example-todo')).status, 401);
    const registration = await call('/api/auth/register', { method: 'POST', body: alice });
    assert.match(registration.setCookie, /; Secure/i);
    assert.deepEqual((await call('/api/integrations/example-todo')).data, { id: 1, title: 'Sample', done: true });
    reply = res => res.writeHead(503).end();
    assert.equal((await call('/api/integrations/example-todo')).status, 502);
    reply = res => res.end(JSON.stringify({ id: 1, title: 'x'.repeat(17000), completed: true }));
    assert.equal((await call('/api/integrations/example-todo')).status, 502);
  } finally {
    await stop(server);
    await stop(upstream);
    db.close();
  }
});
