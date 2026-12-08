import { db, handler, json } from "../../lib/db.js";
import { requireStudent } from "../../lib/auth.js";
import { getLevels } from "../../lib/adaptive.js";
import { SUBTESTS } from "../../lib/bank.js";
import { studentName } from "../../lib/students.js";

// Home screen data: name, level per subtest, simple progress stats.
export const onRequestGet = handler(async ({ request, env }) => {
  const DB = await db(env);
  const student = await requireStudent(request, env, DB);
  
  const levels = await getLevels(DB, env, student);
  const weekAgo = Date.now() - 7 * 864e5;
  const done = await DB.prepare("SELECT COUNT(*) n FROM sessions WHERE student = ? AND finished_at IS NOT NULL").bind(student).first();
  const week = await DB.prepare("SELECT COUNT(*) n FROM sessions WHERE student = ? AND finished_at > ?").bind(student, weekAgo).first();
  const days = (
    await DB.prepare("SELECT DISTINCT date(finished_at/1000, 'unixepoch', '+11 hours') d FROM sessions WHERE student = ? AND finished_at IS NOT NULL ORDER BY d DESC LIMIT 60").bind(student).all()
  ).results.map((r) => r.d);
  const toReview = await DB.prepare(
    `SELECT COUNT(*) n FROM attempts a JOIN (SELECT question_id, MAX(created_at) m FROM attempts WHERE student = ?1 GROUP BY question_id) l
     ON a.question_id = l.question_id AND a.created_at = l.m WHERE a.student = ?1 AND a.correct = 0`
  ).bind(student).first();
  const pts = await DB.prepare("SELECT COALESCE(SUM(correct), 0) + COALESCE(SUM(close), 0) * 0.5 n FROM attempts WHERE student = ?").bind(student).first();
  return json({
    name: studentName(env, student),
    isTest: student !== "chloe",
    points: Math.round(pts.n * 10),
    subtests: Object.entries(SUBTESTS).map(([k, v]) => ({ key: k, ...v, level: levels[k].level })),
    sessionsDone: done.n,
    sessionsThisWeek: week.n,
    streak: streakDays(days),
    toReview: toReview.n,
  });
});

// Consecutive days (Sydney time) with at least one finished session, ending today or yesterday.
function streakDays(days) {
  if (!days.length) return 0;
  const fmt = (t) => new Date(t + 11 * 3600e3).toISOString().slice(0, 10);
  let cursor = Date.now();
  if (days[0] !== fmt(cursor)) cursor -= 864e5;
  let n = 0;
  for (const d of days) {
    if (d === fmt(cursor)) {
      n++;
      cursor -= 864e5;
    } else break;
  }
  return n;
}
