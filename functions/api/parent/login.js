import { db, handler, json, readJson, HttpError } from "../../../lib/db.js";
import { parentPasswordSet, setParentPassword, checkParentPassword, makeParentToken } from "../../../lib/auth.js";

// GET  -> { passwordSet }  (so the page knows whether to show "create" or "sign in")
// POST { password, create? } -> { token }
//   create: only allowed while no password exists yet (first visit).
//   Locks for 15 minutes after 5 wrong passwords.
export const onRequestGet = handler(async ({ env }) => {
  return json({ passwordSet: await parentPasswordSet(await db(env)) });
});

export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  await DB.prepare("CREATE TABLE IF NOT EXISTS parent_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, ok INTEGER NOT NULL, at INTEGER NOT NULL)").run();
  const { n } = await DB.prepare("SELECT COUNT(*) n FROM parent_attempts WHERE ok = 0 AND at > ?").bind(Date.now() - 15 * 60e3).first();
  if (n >= 5) throw new HttpError(429, "Too many tries. Wait 15 minutes and try again.");

  const { password, create } = await readJson(request);
  if (create) {
    if (await parentPasswordSet(DB)) throw new HttpError(409, "A parent password already exists. Please sign in.");
    await setParentPassword(DB, password);
  } else {
    const ok = await checkParentPassword(DB, password);
    await DB.prepare("INSERT INTO parent_attempts (ok, at) VALUES (?, ?)").bind(ok ? 1 : 0, Date.now()).run();
    if (!ok) throw new HttpError(401, "That password isn't right");
  }
  return json({ token: await makeParentToken(DB, env) });
});
