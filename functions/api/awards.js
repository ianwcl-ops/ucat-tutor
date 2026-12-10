import { db, handler, json, readJson, HttpError, getSetting, setSetting } from "../../lib/db.js";
import { requireStudent } from "../../lib/auth.js";
import { getLevels } from "../../lib/adaptive.js";
import { getStats, badgeList, themesFor, skillMap } from "../../lib/rewards.js";

// GET  -> badges, personal bests, themes and skill map for the signed-in student.
// POST { theme } -> choose an unlocked colour theme.
export const onRequestGet = handler(async ({ request, env }) => {
  const DB = await db(env);
  const student = await requireStudent(request, env, DB);
  const stats = await getStats(DB, student, await getLevels(DB, env, student));
  const themes = themesFor(stats.points);
  return json({
    badges: await badgeList(DB, student),
    bests: { bestStreak: stats.bestStreak, streak: stats.streak, bestScore: stats.bestScore, fullSessions: stats.fullSessions,
      answered: stats.answered, points: stats.points, dailyDone: stats.dailyDone, examsDone: stats.examsDone, weeksGoalMet: stats.weeksGoalMet },
    themes,
    theme: (await getSetting(DB, `theme:${student}`)) || "lavender",
    skills: await skillMap(DB, student),
  });
});

export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  const student = await requireStudent(request, env, DB);
  const { theme } = await readJson(request);
  const stats = await getStats(DB, student, null);
  const t = themesFor(stats.points).find((x) => x.id === theme);
  if (!t) throw new HttpError(400, "Unknown theme");
  if (!t.unlocked) throw new HttpError(403, `Unlocks at ${t.points.toLocaleString("en-AU")} points`);
  await setSetting(DB, `theme:${student}`, theme);
  return json({ ok: true, theme });
});
