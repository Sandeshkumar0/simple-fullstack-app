import 'dotenv/config';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { openDatabase } from './db.js';

const port = Number(process.env.PORT || 5000);
const host = process.env.HOST || '127.0.0.1';
const publicOrigin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : undefined;
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535');

const db = openDatabase(process.env.DATABASE_PATH || 'data/daymark.sqlite');
const app = createApp({ db, publicOrigin, secureCookie: publicOrigin?.startsWith('https:') });
const server = createServer({ requestTimeout: 15000, headersTimeout: 10000, connectionsCheckingInterval: 1000 }, app);
server.on('error', error => {
  console.error('API server error:', error.code ?? error.message);
  process.exitCode = 1;
});
server.once('close', () => db.close());
server.listen(port, host, () => console.log(`API listening on ${host}:${port}`));

function shutdown() {
  const deadline = setTimeout(() => server.closeAllConnections(), 10000);
  deadline.unref();
  server.close(() => clearTimeout(deadline));
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
