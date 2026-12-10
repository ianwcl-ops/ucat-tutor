import { db, handler, json } from "../../lib/db.js";
import { requireStudent } from "../../lib/auth.js";
import { getLevels } from "../../lib/adaptive.js";
import { SUBTESTS } from "../../lib/bank.js";
import { studentName } from "../../lib/students.js";
import { getStats, awardBadges, themesFor } from "../../lib/rewards.js";
import { getSetting } from "../../lib/db.js";

// Home screen data: name, levels, streak, weekly goal, points, daily challenge, theme.
export const onRequestGet = handler(async ({ request, env }) => {
  const DB = await db(env);
  const student = await requireStudent(request, env, DB);
  const levels = await getLevels(DB, env, student);
  const stats = await getStats(DB, student, levels);
  await awardBadges(DB, student, stats); // catches up badges earned before this feature existed
  const toReview = await DB.prepare(
    `SELECT COUNT(*) n FROM attempts a JOIN (SELECT question_id, MAX(created_at) m FROM attempts WHERE student = ?1 GROUP BY question_id) l
     ON a.question_id = l.question_id AND a.created_at = l.m WHERE a.student = ?1 AND a.correct = 0`
  ).bind(student).first();
  const badges = await DB.prepare("SELECT COUNT(*) n FROM badges WHERE student = ?").bind(student).first();
  const themes = themesFor(stats.points);
  let theme = (await getSetting(DB, `theme:${student}`)) || "lavender";
  if (!themes.find((t) => t.id === theme && t.unlocked)) theme = "lavender";
  const nextTheme = themes.find((t) => !t.unlocked) || null;

  return json({
    name: studentName(env, student),
    isTest: student !== "chloe",
    points: stats.points,
    subtests: Object.entries(SUBTESTS).map(([k, v]) => ({ key: k, ...v, level: levels[k].level })),
    sessionsDone: stats.fullSessions,
    sessionsThisWeek: stats.weekly.done,
    weekly: stats.weekly,
    streak: stats.streak,
    bestStreak: stats.bestStreak,
    saversLeft: stats.saversLeft,
    bestScore: stats.bestScore,
    dailyDoneToday: stats.dailyDoneToday,
    toReview: toReview.n,
    badgesEarned: badges.n,
    theme,
    nextTheme,
  });
});
