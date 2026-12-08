import { db, handler, json, readJson, HttpError } from "../../../lib/db.js";
import { requireStudent } from "../../../lib/auth.js";
import { getLevels } from "../../../lib/adaptive.js";
import { QUESTIONS } from "../../../lib/bank.js";

// POST { sessionId } -> summary for the end-of-session screen.
export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  const student = await requireStudent(request, env, DB);
  const { sessionId } = await readJson(request);
  
  const s = await DB.prepare("SELECT * FROM sessions WHERE id = ?").bind(sessionId).first();
  if (!s || s.student !== student) throw new HttpError(404, "Session not found");
  if (!s.finished_at) await DB.prepare("UPDATE sessions SET finished_at = ? WHERE id = ?").bind(Date.now(), sessionId).run();
  const attempts = (await DB.prepare("SELECT * FROM attempts WHERE session_id = ? ORDER BY id").bind(sessionId).all()).results;
  const bySkill = {};
  for (const a of attempts) {
    const q = QUESTIONS.get(a.question_id);
    const k = q?.skill || "other";
    bySkill[k] ??= { right: 0, total: 0 };
    bySkill[k].total++;
    bySkill[k].right += a.correct ? 1 : a.close ? 0.5 : 0;
  }
  const changes = (await DB.prepare("SELECT subtest, from_level, to_level FROM level_history WHERE student = ? AND at >= ? ORDER BY at").bind(student, s.started_at).all()).results;
  return json({
    answered: s.answered,
    score: s.correct,
    total: JSON.parse(s.question_ids).length,
    bySkill,
    levelChanges: changes,
    levels: await getLevels(DB, env, student).then((l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v.level]))),
    missed: attempts.filter((a) => !a.correct).map((a) => ({ id: a.question_id, prompt: QUESTIONS.get(a.question_id)?.prompt, close: !!a.close })),
  });
});
