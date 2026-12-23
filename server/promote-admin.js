import 'dotenv/config';
import { normalizeEmail } from './auth.js';
import { openDatabase } from './db.js';

let db;
try {
  const email = normalizeEmail(process.argv[2]);
  db = openDatabase(process.env.DATABASE_PATH || 'data/daymark.sqlite');
  const result = db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
  if (!result.changes) throw new Error('Register this email before promoting it');
  console.log(`Admin role granted to ${email}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  db?.close();
}
