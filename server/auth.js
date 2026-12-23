import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './http.js';

const deriveKey = promisify(scrypt);
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const SESSION_MS = 8 * 60 * 60 * 1000;
const DUMMY_HASH = `${randomBytes(16).toString('hex')}:${randomBytes(64).toString('hex')}`;
const tokenHash = token => createHash('sha256').update(token).digest('hex');

function normalizeEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'A valid email is required');
  }
  return email;
}

function createAuth(db) {
  const insertUser = db.prepare(`
    INSERT INTO users (email, password_hash) VALUES (?, ?)
    ON CONFLICT (email) DO NOTHING RETURNING id, email, role
  `);
  const findUser = db.prepare('SELECT id, email, role, password_hash FROM users WHERE email = ?');
  const removeExpiredSessions = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  const insertSession = db.prepare('INSERT INTO sessions VALUES (?, ?, ?)');
  const findSession = db.prepare(`
    SELECT users.id, users.email, users.role FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `);
  const removeSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  let passwordJobs = 0;

  async function passwordKey(password, salt) {
    // Bound both memory use and the queue waiting on the crypto thread pool.
    if (passwordJobs >= 4) throw new HttpError(503, 'Authentication is busy. Try again shortly');
    passwordJobs++;
    try {
      return await deriveKey(password, salt, 64, SCRYPT_OPTIONS);
    } finally {
      passwordJobs--;
    }
  }

  function readCredentials(body) {
    const email = normalizeEmail(body.email);
    if (typeof body.password !== 'string' || body.password.length < 12 || Buffer.byteLength(body.password) > 256) {
      throw new HttpError(400, 'Password must be at least 12 characters and at most 256 bytes');
    }
    return { email, password: body.password };
  }

  async function register(body) {
    const { email, password } = readCredentials(body);
    const salt = randomBytes(16).toString('hex');
    const key = await passwordKey(password, salt);
    const user = insertUser.get(email, `${salt}:${key.toString('hex')}`);
    if (!user) throw new HttpError(409, 'Email is already registered');
    return user;
  }

  async function login(body) {
    const { email, password } = readCredentials(body);
    const user = findUser.get(email);
    const [salt, hash] = (user?.password_hash ?? DUMMY_HASH).split(':');
    const key = await passwordKey(password, salt);
    if (!timingSafeEqual(key, Buffer.from(hash, 'hex')) || !user) {
      throw new HttpError(401, 'Invalid email or password');
    }
    return { id: user.id, email: user.email, role: user.role };
  }

  function issueSession(userId) {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    const expiresAt = now + SESSION_MS;
    removeExpiredSessions.run(now);
    insertSession.run(tokenHash(token), userId, expiresAt);
    return { token, expiresAt };
  }

  function authenticate(token) {
    const hash = /^[\w-]{43}$/.test(token) && tokenHash(token);
    const user = hash && findSession.get(hash, Date.now());
    if (!user) throw new HttpError(401, 'Sign in to continue.');
    return { user, hash };
  }

  return { register, login, issueSession, authenticate, logout: hash => removeSession.run(hash) };
}

export { createAuth, normalizeEmail };
