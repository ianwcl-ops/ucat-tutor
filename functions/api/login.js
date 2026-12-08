import { db, handler, json, readJson, HttpError } from "../../lib/db.js";
import { makeToken, checkPin } from "../../lib/auth.js";
import { studentName } from "../../lib/students.js";

// POST { pin } -> { token, name }. Locks for 15 minutes after 5 wrong PINs.
export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  const since = Date.now() - 15 * 60e3;
  const { n } = await DB.prepare("SELECT COUNT(*) n FROM login_attempts WHERE ok = 0 AND at > ?").bind(since).first();
  if (n >= 5) throw new HttpError(429, "Too many tries. Wait 15 minutes and try again.");

  const { pin } = await readJson(request);
  const student = await checkPin(DB, env, String(pin || ""));
  await DB.prepare("INSERT INTO login_attempts (ok, at) VALUES (?, ?)").bind(student ? 1 : 0, Date.now()).run();
  if (!student) throw new HttpError(401, "That PIN isn't right");
  await DB.prepare("DELETE FROM login_attempts WHERE ok = 0").run();
  return json({ token: await makeToken(DB, env, student), name: studentName(env, student) });
});
