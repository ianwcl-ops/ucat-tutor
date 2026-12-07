// D1 storage. Tables are created automatically on first use, so there is no
// separate migration step when setting up.
let ready = false;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sessions (
     id TEXT PRIMARY KEY, subtest TEXT NOT NULL, started_at INTEGER NOT NULL,
     finished_at INTEGER, question_ids TEXT NOT NULL,
     answered INTEGER NOT NULL DEFAULT 0, correct REAL NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS attempts (
     id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL,
     question_id TEXT NOT NULL, subtest TEXT NOT NULL, level INTEGER NOT NULL,
     chosen INTEGER NOT NULL, correct INTEGER NOT NULL, close INTEGER NOT NULL DEFAULT 0,
     ms INTEGER, created_at INTEGER NOT NULL, UNIQUE(session_id, question_id))`,
  `CREATE INDEX IF NOT EXISTS attempts_q ON attempts(question_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS levels (
     subtest TEXT PRIMARY KEY, level INTEGER NOT NULL, recent TEXT NOT NULL DEFAULT '[]',
     updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS level_history (
     id INTEGER PRIMARY KEY AUTOINCREMENT, subtest TEXT NOT NULL,
     from_level INTEGER NOT NULL, to_level INTEGER NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
     id INTEGER PRIMARY KEY AUTOINCREMENT, ok INTEGER NOT NULL, at INTEGER NOT NULL)`,
];

export async function db(env) {
  if (!env.DB) throw new HttpError(500, "Database not connected. Add a D1 binding named DB in Cloudflare.");
  if (!ready) {
    await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
    ready = true;
  }
  return env.DB;
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

// Wraps a handler so thrown HttpErrors become clean JSON responses.
export function handler(fn) {
  return async (ctx) => {
    try {
      return await fn(ctx);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something went wrong" }, 500);
    }
  };
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Invalid request");
  }
}

export async function getSetting(DB, key) {
  const r = await DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  return r ? r.value : null;
}
export async function setSetting(DB, key, value) {
  await DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, String(value)).run();
}
