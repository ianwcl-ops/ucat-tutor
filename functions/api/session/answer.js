import { db, handler, json, readJson, HttpError } from "../../../lib/db.js";
import { requireStudent } from "../../../lib/auth.js";
import { applyResult } from "../../../lib/adaptive.js";
import { QUESTIONS } from "../../../lib/bank.js";

// POST { sessionId, questionId, chosen, ms } -> correct answer + explanation.
export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  const student = await requireStudent(request, env, DB);
  const { sessionId, questionId, chosen, ms } = await readJson(request);
  
  const s = await DB.prepare("SELECT * FROM sessions WHERE id = ?").bind(sessionId).first();
  if (!s || s.student !== student) throw new HttpError(404, "Session not found");
  if (!JSON.parse(s.question_ids).includes(questionId)) throw new HttpError(400, "Question not in this session");
  const q = QUESTIONS.get(questionId);
  if (!q) throw new HttpError(404, "Question not found");
  const pick = Number(chosen);
  if (!Number.isInteger(pick) || pick < 0 || pick >= q.options.length) throw new HttpError(400, "Invalid choice");

  const correct = pick === q.answer;
  const close = !correct && q.subtest === "SJ" && Math.abs(pick - q.answer) === 1;
  const score = correct ? 1 : close ? 0.5 : 0;

  const ins = await DB.prepare(
    "INSERT OR IGNORE INTO attempts (session_id, question_id, subtest, level, chosen, correct, close, ms, created_at, student) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(sessionId, questionId, q.subtest, q.level, pick, correct ? 1 : 0, close ? 1 : 0, Math.min(Number(ms) || 0, 36e5), Date.now(), student)
    .run();

  let levelChange = null;
  if (ins.meta.changes) {
    await DB.prepare("UPDATE sessions SET answered = answered + 1, correct = correct + ? WHERE id = ?").bind(score, sessionId).run();
    levelChange = await applyResult(DB, env, student, q.subtest, q.level, score);
  }
  return json({ correct, close, answer: q.answer, explanation: q.explanation, trap: q.trap || null, levelChange });
});
