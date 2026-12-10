// How sessions are built and how levels move.
//
// Levels: 1 = Year 8 standard … 5 = real UCAT standard.
// Moving up: 8 of her last 10 answers at (or above) her level are right.
// Moving down: 4 or fewer of her last 10 are right.
// In Situational Judgement, an answer one step from the key counts as half right,
// which mirrors UCAT partial marks.
import { BY_SUBTEST, SUBTESTS } from "./bank.js";

export const SESSION_SIZE = 15;
const WINDOW = 10, UP_AT = 8, DOWN_AT = 4;

export async function getLevels(DB, env, student = "chloe") {
  const start = Math.min(5, Math.max(1, parseInt(env.START_LEVEL || "2", 10)));
  const rows = (await DB.prepare("SELECT subtest, level, recent FROM student_levels WHERE student = ?").bind(student).all()).results;
  const levels = {};
  for (const s of Object.keys(SUBTESTS)) {
    const r = rows.find((x) => x.subtest === s);
    levels[s] = r ? { level: r.level, recent: JSON.parse(r.recent) } : { level: start, recent: [] };
  }
  return levels;
}

// Record one answer against the level rule. Returns {from, to} if the level changed.
export async function applyResult(DB, env, student, subtest, qLevel, score) {
  const levels = await getLevels(DB, env, student);
  const cur = levels[subtest];
  if (qLevel < cur.level) return null; // easier review questions don't move the level
  const recent = [...cur.recent, score].slice(-WINDOW);
  let to = cur.level;
  if (recent.length >= WINDOW) {
    const sum = recent.reduce((a, b) => a + b, 0);
    if (sum >= UP_AT && cur.level < 5) to = cur.level + 1;
    else if (sum <= DOWN_AT && cur.level > 1) to = cur.level - 1;
  }
  const now = Date.now();
  const stmts = [
    DB.prepare(
      "INSERT INTO student_levels (student, subtest, level, recent, updated_at) VALUES (?5, ?1, ?2, ?3, ?4) ON CONFLICT(student, subtest) DO UPDATE SET level = ?2, recent = ?3, updated_at = ?4"
    ).bind(subtest, to, JSON.stringify(to === cur.level ? recent : []), now, student),
  ];
  if (to !== cur.level)
    stmts.push(DB.prepare("INSERT INTO level_history (subtest, from_level, to_level, at, student) VALUES (?, ?, ?, ?, ?)").bind(subtest, cur.level, to, now, student));
  await DB.batch(stmts);
  return to !== cur.level ? { from: cur.level, to } : null;
}

const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// history: Map questionId -> { lastSeen, lastCorrect }
function pickFromSubtest(subtest, n, level, history, chosen) {
  const pool = BY_SUBTEST[subtest];
  const picked = [];
  const take = (q) => {
    if (picked.length < n && !chosen.has(q.id)) {
      picked.push(q);
      chosen.add(q.id);
    }
  };

  // 1. Review: up to 2 questions she got wrong last time she saw them (oldest first).
  const reviewCount = n >= 10 ? 2 : n >= 4 ? 1 : 0;
  pool
    .filter((q) => history.has(q.id) && !history.get(q.id).lastCorrect)
    .sort((a, b) => history.get(a.id).lastSeen - history.get(b.id).lastSeen)
    .slice(0, reviewCount)
    .forEach(take);

  // 2. Main questions: ~80% at her level, ~20% one level up (a stretch).
  const remaining = n - picked.length;
  const stretch = level < 5 ? Math.round(remaining * 0.2) : 0;
  const plan = [
    [level, remaining - stretch],
    [level + 1, stretch],
  ];

  for (const [target, count] of plan) {
    let need = count;
    // Try the target level first, then nearby levels if the bank is thin there.
    const order = [target, target - 1, target + 1, target - 2, target + 2, target - 3, target + 3].filter((l) => l >= 1 && l <= 5);
    for (const lvl of order) {
      if (need <= 0) break;
      const units = groupByStimulus(pool.filter((q) => q.level === lvl && !chosen.has(q.id)));
      // Unseen first, then least recently seen. Questions sharing a passage stay together.
      units.sort((a, b) => unitScore(a, history) - unitScore(b, history));
      for (const unit of units) {
        for (const q of unit) {
          if (need <= 0) break;
          const before = picked.length;
          take(q);
          if (picked.length > before) need--;
        }
        if (need <= 0) break;
      }
    }
  }
  return picked;
}

function groupByStimulus(qs) {
  const groups = new Map();
  for (const q of shuffle([...qs])) {
    const key = q.stimulus || q.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(q);
  }
  return [...groups.values()];
}

function unitScore(unit, history) {
  // Lower = picked first. Unseen units score 0; seen ones score by how recently.
  const seen = unit.map((q) => history.get(q.id)?.lastSeen || 0);
  return Math.max(...seen) + Math.random();
}

export function buildSession(subtest, levels, history, size = SESSION_SIZE) {
  const chosen = new Set();
  let qs = [];
  if (subtest === "REVIEW") {
    // Up to 15 questions she got wrong last time she saw them, oldest first.
    const all = Object.values(BY_SUBTEST).flat();
    qs = all
      .filter((q) => history.has(q.id) && !history.get(q.id).lastCorrect)
      .sort((a, b) => history.get(a.id).lastSeen - history.get(b.id).lastSeen)
      .slice(0, size);
  } else if (subtest === "MIX") {
    const keys = shuffle(Object.keys(SUBTESTS));
    const sizes = size === SESSION_SIZE ? [4, 4, 4, 3] : keys.map((_, i) => Math.floor(size / 4) + (i < size % 4 ? 1 : 0));
    keys.forEach((s, i) => qs.push(...pickFromSubtest(s, sizes[i], levels[s].level, history, chosen)));
  } else {
    qs = pickFromSubtest(subtest, size, levels[subtest].level, history, chosen);
  }
  // Keep questions about the same passage next to each other.
  const order = [];
  const seenStim = new Set();
  for (const q of qs) {
    if (q.stimulus) {
      if (seenStim.has(q.stimulus)) continue;
      seenStim.add(q.stimulus);
      order.push(...qs.filter((x) => x.stimulus === q.stimulus));
    } else order.push(q);
  }
  return order;
}

export async function loadHistory(DB, student = "chloe") {
  const rows = (
    await DB.prepare(
      `SELECT a.question_id, a.created_at, a.correct, a.close FROM attempts a
       JOIN (SELECT question_id, MAX(created_at) m FROM attempts WHERE student = ?1 GROUP BY question_id) l
       ON a.question_id = l.question_id AND a.created_at = l.m WHERE a.student = ?1`
    ).bind(student).all()
  ).results;
  const h = new Map();
  for (const r of rows) h.set(r.question_id, { lastSeen: r.created_at, lastCorrect: !!r.correct });
  return h;
}
