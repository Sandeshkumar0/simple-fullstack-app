import express from 'express';
import cors from 'cors';
import { createAuth } from './auth.js';
import { openDatabase } from './db.js';
import { HttpError } from './http.js';
import { fetchExampleTodo } from './integration.js';
import { createTasks, readInt } from './tasks.js';

const SESSION_COOKIE = 'daymark_session';

function sessionToken(req) {
  return req.headers.cookie?.split(';').map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
}

export function createApp({ db = openDatabase(':memory:'), publicOrigin, secureCookie = false, todoUrl } = {}) {
  const app = express();
  const auth = createAuth(db);
  const tasks = createTasks(db);
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: secureCookie, path: '/api' };
  const userCount = db.prepare('SELECT COUNT(*) AS users FROM users');
  const taskCount = db.prepare('SELECT COUNT(*) AS tasks FROM tasks');
  const ready = db.prepare('SELECT id FROM users LIMIT 1');

  app.disable('x-powered-by');
  app.enable('case sensitive routing');
  app.use(express.json({ limit: '16kb' }));
  app.get('/api/health', cors(), (_req, res) => res.json({ status: 'ok', service: 'simple-fullstack-api' }));
  app.options('/hello', cors());
  app.post('/hello', cors(), (req, res) => {
    const name = req.body?.name;
    if (typeof name !== 'string' || !name.trim() || name.length > 100) {
      return res.status(400).json({ error: 'Name must contain 1–100 characters.' });
    }
    res.json({ message: `hello my name is ${name}` });
  });

  const api = express.Router({ caseSensitive: true, strict: true });
  app.use('/api', api);
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    const origin = req.get('origin');
    const expectedOrigin = publicOrigin ?? `${req.protocol}://${req.get('host')}`;
    if (origin && ['POST', 'PATCH', 'DELETE'].includes(req.method) && origin !== expectedOrigin) {
      return next(new HttpError(403, 'This request must come from the app’s origin.'));
    }
    next();
  });
  api.get('/ready', (_req, res) => {
    ready.get();
    res.json({ status: 'ready' });
  });

  function credentials(req) {
    if (!req.is('application/json')) throw new HttpError(415, 'Send an application/json body.');
    if (!req.body || Array.isArray(req.body) || typeof req.body !== 'object') {
      throw new HttpError(400, 'Expected a JSON object.');
    }
    return req.body;
  }

  function signIn(res, status, user) {
    const { token, expiresAt } = auth.issueSession(user.id);
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions, expires: new Date(expiresAt) });
    res.status(status).json({ user });
  }

  api.post('/auth/register', async (req, res) => signIn(res, 201, await auth.register(credentials(req))));
  api.post('/auth/login', async (req, res) => signIn(res, 200, await auth.login(credentials(req))));
  api.post('/auth/logout', (req, res) => {
    const session = auth.authenticate(sessionToken(req));
    auth.logout(session.hash);
    res.clearCookie(SESSION_COOKIE, cookieOptions).sendStatus(204);
  });
  api.get('/me', (req, res) => res.json({ user: auth.authenticate(sessionToken(req)).user }));

  api.use('/tasks', (req, res, next) => {
    res.locals.user = auth.authenticate(sessionToken(req)).user;
    next();
  });
  api.get('/tasks', (req, res) => {
    const query = new URLSearchParams(req.originalUrl.split('?').slice(1).join('?'));
    res.json(tasks.list(res.locals.user.id, query));
  });
  api.post('/tasks', (req, res) => res.status(201).json(tasks.create(res.locals.user.id, credentials(req))));
  api.get('/tasks/:id', (req, res) => {
    res.json(tasks.get(res.locals.user.id, readTaskId(req)));
  });
  api.patch('/tasks/:id', (req, res) => {
    res.json(tasks.update(res.locals.user.id, readTaskId(req), credentials(req)));
  });
  api.delete('/tasks/:id', (req, res) => {
    tasks.remove(res.locals.user.id, readTaskId(req));
    res.sendStatus(204);
  });
  api.get('/admin/stats', (req, res) => {
    if (auth.authenticate(sessionToken(req)).user.role !== 'admin') {
      throw new HttpError(403, 'Admin role required.');
    }
    res.json({ ...userCount.get(), ...taskCount.get() });
  });
  api.get('/integrations/example-todo', async (req, res) => {
    auth.authenticate(sessionToken(req));
    res.json(await fetchExampleTodo(todoUrl));
  });

  app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large.' });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    if (error.status === 400 || error.status === 415) {
      return res.status(error.status).json({ error: 'Invalid request.' });
    }
    console.error('Unexpected request error:', error.message);
    res.status(500).json({ error: 'Internal server error.' });
  });
  return app;
}

function readTaskId(req) {
  return readInt(req.params.id, 1, Number.MAX_SAFE_INTEGER, 'task ID');
}

export default createApp();
