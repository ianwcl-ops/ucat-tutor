import { db, handler, json, readJson, HttpError } from "../../../lib/db.js";
import { requireStudent } from "../../../lib/auth.js";
import { getLevels, loadHistory, buildSession, SESSION_SIZE } from "../../../lib/adaptive.js";
import { publicQuestion, stimuliFor, SUBTESTS } from "../../../lib/bank.js";
import { EXAM_PACE, sydDate } from "../../../lib/rewards.js";

// POST { subtest: "VR"|"DM"|"QR"|"SJ"|"MIX"|"REVIEW", mode?: "practice"|"daily"|"exam" }
//   practice: 15 questions at her level, with feedback after each.
//   daily:    5 mixed questions, once per day, +bonus points when finished.
//   exam:     15 questions from one area at real UCAT pace (time limit returned), feedback at the end.
export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  const student = await requireStudent(request, env, DB);
  let { subtest, mode = "practice" } = await readJson(request);
  if (!["practice", "daily", "exam"].includes(mode)) throw new HttpError(400, "Unknown mode");
  if (mode === "daily") {
    subtest = "MIX";
    const today = sydDate(Date.now());
    const done = (await DB.prepare("SELECT finished_at FROM sessions WHERE student = ? AND mode = 'daily' AND finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1").bind(student).first());
    if (done && sydDate(done.finished_at) === today) throw new HttpError(409, "You've already done today's challenge. Come back tomorrow!");
  }
  if (mode === "exam" && !SUBTESTS[subtest]) throw new HttpError(400, "Pick one area for exam mode");
  if (subtest !== "MIX" && subtest !== "REVIEW" && !SUBTESTS[subtest]) throw new HttpError(400, "Unknown subtest");
  if (subtest === "REVIEW") mode = "review";

  const size = mode === "daily" ? 5 : SESSION_SIZE;
  const qs = buildSession(subtest, await getLevels(DB, env, student), await loadHistory(DB, student), size);
  if (!qs.length) throw new HttpError(404, subtest === "REVIEW" ? "Nothing to revisit right now. Nice work!" : "No questions available yet");
  const id = crypto.randomUUID();
  await DB.prepare("INSERT INTO sessions (id, subtest, started_at, question_ids, student, mode) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, subtest, Date.now(), JSON.stringify(qs.map((q) => q.id)), student, mode)
    .run();
  return json({
    sessionId: id, subtest, mode,
    timeLimit: mode === "exam" ? EXAM_PACE[subtest] * qs.length : null,
    questions: qs.map(publicQuestion), stimuli: stimuliFor(qs),
  });
});
