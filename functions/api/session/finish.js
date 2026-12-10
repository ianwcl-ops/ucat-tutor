import { db, handler, json, readJson, HttpError } from "../../../lib/db.js";
import { requireStudent } from "../../../lib/auth.js";
import { getLevels } from "../../../lib/adaptive.js";
import { QUESTIONS, STIMULI } from "../../../lib/bank.js";
import { getStats, awardBadges, DAILY_BONUS } from "../../../lib/rewards.js";

// POST { sessionId } -> summary for the end-of-session screen, including streak, weekly goal,
// bonus points and any badges just earned. For exam mode it also returns the full review.
export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  const student = await requireStudent(request, env, DB);
  const { sessionId } = await readJson(request);
  const s = await DB.prepare("SELECT * FROM sessions WHERE id = ?").bind(sessionId).first();
  if (!s || s.student !== student) throw new HttpError(404, "Session not found");
  const ids = JSON.parse(s.question_ids);
  const firstFinish = !s.finished_at;
  if (firstFinish) await DB.prepare("UPDATE sessions SET finished_at = ? WHERE id = ?").bind(Date.now(), sessionId).run();

  let bonus = 0;
  if (firstFinish && s.mode === "daily" && s.answered >= ids.length) {
    bonus = DAILY_BONUS;
    await DB.prepare("INSERT INTO bonus (student, reason, points, at) VALUES (?, 'daily', ?, ?)").bind(student, bonus, Date.now()).run();
  }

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
  const levels = await getLevels(DB, env, student);
  const stats = await getStats(DB, student, levels);
  const newBadges = firstFinish ? await awardBadges(DB, student, stats) : [];

  // Exam review: every question with her answer, the right answer and the explanation.
  const byQ = new Map(attempts.map((a) => [a.question_id, a]));
  const review = s.mode === "exam"
    ? ids.map((id) => {
        const q = QUESTIONS.get(id), a = byQ.get(id);
        return q && { id, subtest: q.subtest, prompt: q.prompt, stimulusTitle: q.stimulus ? STIMULI.get(q.stimulus)?.title : null,
          options: q.options, answer: q.answer, chosen: a ? a.chosen : null, correct: !!a?.correct, close: !!a?.close, explanation: q.explanation };
      }).filter(Boolean)
    : null;

  return json({
    mode: s.mode,
    answered: s.answered,
    score: s.correct,
    total: ids.length,
    fullSession: s.mode !== "daily" && s.answered >= ids.length,
    bySkill,
    levelChanges: changes,
    levels: Object.fromEntries(Object.entries(levels).map(([k, v]) => [k, v.level])),
    missed: attempts.filter((a) => !a.correct).map((a) => ({ id: a.question_id, prompt: QUESTIONS.get(a.question_id)?.prompt, close: !!a.close })),
    bonus,
    streak: stats.streak, bestStreak: stats.bestStreak, weekly: stats.weekly, points: stats.points,
    newBadges,
    review,
  });
});
