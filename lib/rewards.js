// Rewards: streaks (with 2 "streak savers" a month), weekly goal, badges, points, themes, skill map.
// Everything is calculated from the stored sessions and answers, so it's always consistent and
// never takes anything away. Each student (Chloe, Dad) has their own.
import { QUESTIONS, BY_SUBTEST, SUBTESTS } from "./bank.js";

export const WEEKLY_GOAL = 3;
export const SAVERS_PER_MONTH = 2;
export const DAILY_BONUS = 50;
// Real UCAT ANZ pace (seconds per question): VR 44 in 22 min, DM 35 in 37, QR 36 in 26, SJ 69 in 26.
export const EXAM_PACE = { VR: 30, DM: 63, QR: 43, SJ: 23 };

export const THEMES = [
  { id: "lavender", name: "Lavender", points: 0 },
  { id: "ocean", name: "Ocean", points: 500 },
  { id: "sunset", name: "Sunset", points: 1500 },
  { id: "mint", name: "Mint", points: 3000 },
  { id: "galaxy", name: "Galaxy", points: 6000 },
];

export const BADGES = [
  { id: "first_session", name: "First steps", desc: "Finish your first full session", icon: "play", test: (s) => s.fullSessions >= 1 },
  { id: "streak_3", name: "On a roll", desc: "Reach a 3-day streak", icon: "flame", test: (s) => s.bestStreak >= 3 },
  { id: "streak_7", name: "One-week wonder", desc: "Reach a 7-day streak", icon: "flame", test: (s) => s.bestStreak >= 7 },
  { id: "streak_14", name: "Fortnight focus", desc: "Reach a 14-day streak", icon: "flame", test: (s) => s.bestStreak >= 14 },
  { id: "streak_30", name: "Unstoppable", desc: "Reach a 30-day streak", icon: "flame", test: (s) => s.bestStreak >= 30 },
  { id: "goal_1", name: "Goal getter", desc: `Hit your weekly goal of ${WEEKLY_GOAL} sessions`, icon: "target", test: (s) => s.weeksGoalMet >= 1 },
  { id: "goal_4", name: "Four-week run", desc: "Hit your weekly goal 4 weeks in a row", icon: "calendar", test: (s) => s.bestWeekRun >= 4 },
  { id: "perfect", name: "Perfect 15", desc: "Get all 15 right in one session", icon: "check", test: (s) => s.perfectSessions >= 1 },
  { id: "sharp", name: "Sharp shooter", desc: "Score 80% or more in 5 full sessions", icon: "target", test: (s) => s.sessions80 >= 5 },
  { id: "level_up", name: "Level up", desc: "Move up a level in any area", icon: "trophy", test: (s) => s.levelUps >= 1 },
  { id: "all_rounder", name: "All-rounder", desc: "Practise all four areas in one week", icon: "gem", test: (s) => s.allAreasWeek },
  { id: "ucat_level", name: "UCAT standard", desc: "Reach Level 5 in any area", icon: "trophy", test: (s) => s.maxLevel >= 5 },
  { id: "clean_slate", name: "Clean slate", desc: "Score 80%+ in a Revisit mistakes session", icon: "revisit", test: (s) => s.reviewWins >= 1 },
  { id: "daily_7", name: "Challenge accepted", desc: "Complete 7 daily challenges", icon: "flame", test: (s) => s.dailyDone >= 7 },
  { id: "sessions_25", name: "Quarter century", desc: "Finish 25 full sessions", icon: "calendar", test: (s) => s.fullSessions >= 25 },
  { id: "questions_500", name: "500 club", desc: "Answer 500 questions", icon: "check", test: (s) => s.answered >= 500 },
  { id: "exam_1", name: "Under the clock", desc: "Finish an exam-mode set", icon: "clock", test: (s) => s.examsDone >= 1 },
];

// ---- Sydney dates ----
const sydFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" });
export const sydDate = (t) => sydFmt.format(new Date(t)); // "2026-12-10"
const addDays = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const mondayOf = (d) => { const x = new Date(d + "T12:00:00Z"); return addDays(d, -((x.getUTCDay() + 6) % 7)); };

// Walk back from `end` (an active day). Gaps of missed days are bridged with streak savers
// (max 2 per calendar month) only if the streak continues on the other side of the gap.
export function streakEndingAt(end, days) {
  let n = 0, d = end;
  const used = {};
  while (true) {
    if (days.has(d)) { n++; d = addDays(d, -1); continue; }
    let gap = 0, g = d;
    while (!days.has(g) && gap < 3) { gap++; g = addDays(g, -1); }
    if (!days.has(g)) break;
    const need = {};
    for (let i = 0, x = d; i < gap; i++, x = addDays(x, -1)) need[x.slice(0, 7)] = (need[x.slice(0, 7)] || 0) + 1;
    if (Object.entries(need).some(([m, k]) => (used[m] || 0) + k > SAVERS_PER_MONTH)) break;
    for (const [m, k] of Object.entries(need)) used[m] = (used[m] || 0) + k;
    d = g;
  }
  return { n, used };
}

export function currentStreak(days, today) {
  // Today hasn't finished yet, so a streak "ending yesterday" is still alive.
  if (days.has(today)) return streakEndingAt(today, days);
  // Allow savers to cover yesterday (and the day before) while today is still open.
  for (let back = 1; back <= 3; back++) {
    const d = addDays(today, -back);
    if (days.has(d)) {
      const r = streakEndingAt(d, days);
      const missed = back - 1;
      if (missed === 0) return r;
      const m = today.slice(0, 7);
      if ((r.used[m] || 0) + missed <= SAVERS_PER_MONTH) { r.used[m] = (r.used[m] || 0) + missed; return r; }
      return { n: 0, used: {} };
    }
  }
  return { n: 0, used: {} };
}

export async function getStats(DB, student, levels) {
  const now = Date.now(), today = sydDate(now), weekStart = mondayOf(today);
  const sessions = (await DB.prepare(
    "SELECT id, subtest, mode, started_at, finished_at, answered, correct, question_ids FROM sessions WHERE student = ? AND finished_at IS NOT NULL"
  ).bind(student).all()).results.map((s) => ({ ...s, total: JSON.parse(s.question_ids).length, day: sydDate(s.finished_at) }));
  const attempts = (await DB.prepare("SELECT question_id, subtest, correct, close, created_at FROM attempts WHERE student = ?").bind(student).all()).results;
  const bonus = await DB.prepare("SELECT COALESCE(SUM(points), 0) p FROM bonus WHERE student = ?").bind(student).first();
  const ups = await DB.prepare("SELECT COUNT(*) n FROM level_history WHERE student = ? AND to_level > from_level").bind(student).first();

  // A "full session" (counts for streaks and goals): a practice, exam or revisit session with every question answered.
  const full = sessions.filter((s) => s.mode !== "daily" && s.answered >= s.total && s.total > 0);
  const days = new Set(full.map((s) => s.day));
  const cur = currentStreak(days, today);
  let best = 0;
  for (const d of days) best = Math.max(best, streakEndingAt(d, days).n);

  // Weekly goal
  const weekCount = (mon) => full.filter((s) => s.day >= mon && s.day < addDays(mon, 7)).length;
  const weeks = [...new Set(full.map((s) => mondayOf(s.day)))].sort();
  let weeksGoalMet = 0, bestWeekRun = 0, run = 0, prev = null;
  for (const w of weeks) {
    const met = weekCount(w) >= WEEKLY_GOAL;
    if (met) { weeksGoalMet++; run = prev && addDays(prev, 7) === w ? run + 1 : 1; prev = w; bestWeekRun = Math.max(bestWeekRun, run); }
  }

  const pct = (s) => (s.total ? s.correct / s.total : 0);
  const thisWeekAreas = new Set(attempts.filter((a) => sydDate(a.created_at) >= weekStart).map((a) => a.subtest));
  const weekAreasEver = {};
  for (const a of attempts) { const w = mondayOf(sydDate(a.created_at)); (weekAreasEver[w] ??= new Set()).add(a.subtest); }
  const points = Math.round(attempts.reduce((p, a) => p + (a.correct ? 10 : a.close ? 5 : 0), 0) + bonus.p);
  const scored = full.filter((s) => s.total >= 10);

  return {
    today,
    streak: cur.n,
    bestStreak: best,
    saversLeft: Math.max(0, SAVERS_PER_MONTH - (cur.used[today.slice(0, 7)] || 0)),
    weekly: { done: weekCount(weekStart), goal: WEEKLY_GOAL },
    weeksGoalMet, bestWeekRun,
    fullSessions: full.length,
    answered: attempts.length,
    points,
    perfectSessions: full.filter((s) => s.total >= 15 && s.correct >= s.total).length,
    sessions80: full.filter((s) => s.total >= 10 && pct(s) >= 0.8).length,
    bestScore: scored.length ? Math.round(Math.max(...scored.map(pct)) * 100) : null,
    levelUps: ups.n,
    maxLevel: levels ? Math.max(...Object.values(levels).map((l) => l.level)) : 0,
    allAreasWeek: Object.values(weekAreasEver).some((s) => s.size >= 4),
    areasThisWeek: thisWeekAreas.size,
    reviewWins: full.filter((s) => s.mode === "review" && pct(s) >= 0.8).length,
    dailyDone: sessions.filter((s) => s.mode === "daily" && s.answered >= s.total).length,
    dailyDoneToday: sessions.some((s) => s.mode === "daily" && s.day === today),
    examsDone: sessions.filter((s) => s.mode === "exam").length,
  };
}

// Award any badges newly earned. Returns the new ones (for the celebration screen).
export async function awardBadges(DB, student, stats) {
  const have = new Set((await DB.prepare("SELECT badge FROM badges WHERE student = ?").bind(student).all()).results.map((r) => r.badge));
  const fresh = BADGES.filter((b) => !have.has(b.id) && b.test(stats));
  if (fresh.length) await DB.batch(fresh.map((b) => DB.prepare("INSERT OR IGNORE INTO badges (student, badge, at) VALUES (?, ?, ?)").bind(student, b.id, Date.now())));
  return fresh.map(({ test, ...b }) => b);
}

export async function badgeList(DB, student) {
  const got = new Map((await DB.prepare("SELECT badge, at FROM badges WHERE student = ?").bind(student).all()).results.map((r) => [r.badge, r.at]));
  return BADGES.map(({ test, ...b }) => ({ ...b, earned: got.has(b.id), at: got.get(b.id) || null }));
}

export const themesFor = (points) => THEMES.map((t) => ({ ...t, unlocked: points >= t.points }));

// Skill map: for each skill, accuracy over its last 10 answers.
export async function skillMap(DB, student) {
  const rows = (await DB.prepare("SELECT question_id, correct, close FROM attempts WHERE student = ? ORDER BY created_at DESC").bind(student).all()).results;
  const per = {};
  for (const r of rows) {
    const q = QUESTIONS.get(r.question_id);
    if (!q) continue;
    const k = `${q.subtest}:${q.skill}`;
    (per[k] ??= []).length < 10 && per[k].push(r.correct ? 1 : r.close ? 0.5 : 0);
  }
  return Object.keys(SUBTESTS).map((st) => {
    const skills = [...new Set(BY_SUBTEST[st].map((q) => q.skill))];
    return {
      subtest: st,
      skills: skills.map((sk) => {
        const list = per[`${st}:${sk}`] || [];
        const acc = list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
        const state = !list.length ? "new" : list.length >= 6 && acc >= 0.8 ? "mastered" : acc >= 0.6 ? "close" : "learning";
        return { skill: sk, answered: list.length, accuracy: acc == null ? null : Math.round(acc * 100), state };
      }),
    };
  });
}
