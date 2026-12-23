import { HttpError } from './http.js';

function getTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title || title.length > 200) throw new HttpError(400, 'Title must be 1 to 200 characters');
  return title;
}

function readInt(value, min, max, label) {
  const number = /^(0|[1-9]\d*)$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(number) || number < min || number > max) {
    throw new HttpError(400, `Invalid ${label}`);
  }
  return number;
}

function createTasks(db) {
  const insert = db.prepare('INSERT INTO tasks (owner_id, title) VALUES (?, ?) RETURNING id, title, done');
  const list = db.prepare(`
    SELECT id, title, done FROM tasks
    WHERE owner_id = ? AND (? IS NULL OR id < ?) AND (? IS NULL OR done = ?)
    ORDER BY id DESC LIMIT ?
  `);
  const counts = db.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(done), 0) AS completed FROM tasks WHERE owner_id = ?');
  const find = db.prepare('SELECT id, title, done FROM tasks WHERE owner_id = ? AND id = ?');
  const update = db.prepare(`
    UPDATE tasks SET title = COALESCE(?, title), done = COALESCE(?, done)
    WHERE owner_id = ? AND id = ? RETURNING id, title, done
  `);
  const remove = db.prepare('DELETE FROM tasks WHERE owner_id = ? AND id = ?');

  function toTask(row) {
    if (!row) throw new HttpError(404, 'Task not found');
    return { ...row, done: Boolean(row.done) };
  }

  return {
    create: (ownerId, body) => toTask(insert.get(ownerId, getTitle(body.title))),
    list(ownerId, query) {
      const before = query.has('before') ? readInt(query.get('before'), 1, Number.MAX_SAFE_INTEGER, 'before cursor') : null;
      const limit = readInt(query.get('limit') ?? '20', 1, 100, 'limit');
      const status = query.get('status') ?? 'all';
      if (!['all', 'open', 'done'].includes(status)) throw new HttpError(400, 'Invalid task status');
      const done = status === 'all' ? null : Number(status === 'done');
      const rows = list.all(ownerId, before, before, done, done, limit + 1);
      const tasks = rows.slice(0, limit).map(toTask);
      return { tasks, nextCursor: rows.length > limit ? tasks.at(-1).id : null, counts: counts.get(ownerId) };
    },
    get: (ownerId, id) => toTask(find.get(ownerId, id)),
    update(ownerId, id, body) {
      const hasTitle = Object.hasOwn(body, 'title');
      const hasDone = Object.hasOwn(body, 'done');
      if ((!hasTitle && !hasDone) || (hasDone && typeof body.done !== 'boolean')) {
        throw new HttpError(400, 'Provide a title or a boolean done field');
      }
      const title = hasTitle ? getTitle(body.title) : null;
      const done = hasDone ? Number(body.done) : null;
      return toTask(update.get(title, done, ownerId, id));
    },
    remove(ownerId, id) {
      if (!remove.run(ownerId, id).changes) throw new HttpError(404, 'Task not found');
    }
  };
}

export { createTasks, readInt };
