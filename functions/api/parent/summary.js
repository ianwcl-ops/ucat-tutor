import { db, handler, json } from "../../../lib/db.js";
import { requireParent } from "../../../lib/auth.js";
import { getLevels } from "../../../lib/adaptive.js";
import { QUESTIONS, STIMULI, SUBTESTS } from "../../../lib/bank.js";
import { getStats, badgeList, skillMap, awardBadges } from "../../../lib/rewards.js";

// Everything the parent dashboard shows, in one request. Chloe only: the "Dad" test profile is never included.
export const onRequestGet = handler(async ({ request, env }) => {
  const DB = await db(env);
  const viewer = await requireParent(request, env, DB);
  const now = Date.now();
  const sessions = (await DB.prepare("SELECT * FROM sessions WHERE student = 'chloe' AND finished_at IS NOT NULL ORDER BY finished_at DESC").all()).results;
  const attempts = (await DB.prepare("SELECT * FROM attempts WHERE student = 'chloe' ORDER BY created_at DESC").all()).results;
  const history = (await DB.prepare("SELECT * FROM level_history WHERE student = 'chloe' ORDER BY at").all()).results;
  const levels = await getLevels(DB, env);

  const score = (a) => (a.correct ? 1 : a.close ? 0.5 : 0);
  const pct = (list) => (list.length ? Math.round((list.reduce((s, a) => s + score(a), 0) / list.length) * 100) : null);
  const last30 = attempts.filter((a) => a.created_at > now - 30 * 864e5);

  const subtests = Object.entries(SUBTESTS).map(([k, v]) => {
    const all = attempts.filter((a) => a.subtest === k);
    const recent = last30.filter((a) => a.subtest === k);
    const ms = all.filter((a) => a.ms > 0).map((a) => a.ms);
    return {
      key: k, name: v.name, level: levels[k].level,
      answered: all.length, accuracy: pct(all), accuracy30: pct(recent),
      avgSeconds: ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length / 1000) : null,
    };
  });

  const skills = {};
  for (const a of attempts) {
    const q = QUESTIONS.get(a.question_id);
    if (!q) continue;
    const key = `${q.subtest}:${q.skill}`;
    skills[key] ??= { subtest: q.subtest, skill: q.skill, list: [] };
    skills[key].list.push(a);
  }

  // Weekly sessions and accuracy for the last 8 weeks (Monday-start, Sydney time).
  const weeks = [];
  const syd = (t) => new Date(t + 11 * 3600e3);
  const today = syd(now);
  const monday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - ((today.getUTCDay() + 6) % 7) * 864e5 - 11 * 3600e3;
  for (let i = 7; i >= 0; i--) {
    const from = monday - i * 7 * 864e5, to = from + 7 * 864e5;
    weeks.push({
      weekStart: new Date(from + 11 * 3600e3).toISOString().slice(0, 10),
      sessions: sessions.filter((s) => s.finished_at >= from && s.finished_at < to).length,
      accuracy: pct(attempts.filter((a) => a.created_at >= from && a.created_at < to)),
    });
  }

  // Missed questions: every wrong attempt, flagged if she has since got it right.
  const latest = new Map();
  for (const a of attempts) if (!latest.has(a.question_id)) latest.set(a.question_id, a);
  const missed = attempts
    .filter((a) => !a.correct)
    .slice(0, 200)
    .map((a) => {
      const q = QUESTIONS.get(a.question_id);
      if (!q) return null;
      return {
        questionId: q.id, subtest: q.subtest, level: q.level, skill: q.skill, at: a.created_at, close: !!a.close,
        stimulusTitle: q.stimulus ? STIMULI.get(q.stimulus)?.title : null,
        prompt: q.prompt, options: q.options, chosen: a.chosen, answer: q.answer, explanation: q.explanation,
        sinceCorrected: !!latest.get(q.id)?.correct,
      };
    })
    .filter(Boolean);

  const stats = await getStats(DB, "chloe", levels);
  await awardBadges(DB, "chloe", stats);
  const rewards = {
    streak: stats.streak, bestStreak: stats.bestStreak, saversLeft: stats.saversLeft, weekly: stats.weekly,
    weeksGoalMet: stats.weeksGoalMet, points: stats.points, bestScore: stats.bestScore,
    dailyDone: stats.dailyDone, examsDone: stats.examsDone,
    badges: await badgeList(DB, "chloe"),
    skills: await skillMap(DB, "chloe"),
  };

  return json({
    viewer,
    rewards,
    student: env.STUDENT_NAME || "Student",
    totals: {
      sessions: sessions.length,
      sessionsThisWeek: sessions.filter((s) => s.finished_at > now - 7 * 864e5).length,
      answered: attempts.length,
      accuracy: pct(attempts),
      accuracy30: pct(last30),
      lastSession: sessions[0]?.finished_at || null,
    },
    subtests,
    skills: Object.values(skills).map((s) => ({ subtest: s.subtest, skill: s.skill, answered: s.list.length, accuracy: pct(s.list) })),
    weeks,
    levelHistory: history,
    recentSessions: sessions.slice(0, 20).map((s) => ({
      at: s.finished_at, subtest: s.subtest, mode: s.mode, score: s.correct, total: JSON.parse(s.question_ids).length,
      minutes: Math.max(1, Math.round((s.finished_at - s.started_at) / 60000)),
    })),
    missed,
  });
});
