import { db, handler, json, readJson, HttpError } from "../../../lib/db.js";
import { requireStudent } from "../../../lib/auth.js";
import { getLevels, loadHistory, buildSession } from "../../../lib/adaptive.js";
import { publicQuestion, stimuliFor, SUBTESTS } from "../../../lib/bank.js";

// POST { subtest: "VR"|"DM"|"QR"|"SJ"|"MIX" } -> 15 questions without answers.
export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  const student = await requireStudent(request, env, DB);
  const { subtest } = await readJson(request);
  if (subtest !== "MIX" && subtest !== "REVIEW" && !SUBTESTS[subtest]) throw new HttpError(400, "Unknown subtest");
  const qs = buildSession(subtest, await getLevels(DB, env, student), await loadHistory(DB, student));
  if (!qs.length) throw new HttpError(404, subtest === "REVIEW" ? "Nothing to revisit right now. Nice work!" : "No questions available yet");
  const id = crypto.randomUUID();
  await DB.prepare("INSERT INTO sessions (id, subtest, started_at, question_ids, student) VALUES (?, ?, ?, ?, ?)")
    .bind(id, subtest, Date.now(), JSON.stringify(qs.map((q) => q.id)), student)
    .run();
  return json({ sessionId: id, subtest, questions: qs.map(publicQuestion), stimuli: stimuliFor(qs) });
});
