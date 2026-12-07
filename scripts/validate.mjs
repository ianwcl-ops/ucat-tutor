// Checks every question file for structural problems. Exits non-zero on any error,
// which also stops a Cloudflare deploy, so a broken bank never goes live.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = new URL("../data/questions/", import.meta.url).pathname;
const SUBTESTS = ["VR", "DM", "QR", "SJ"];
const errors = [];
const ids = new Set();
let count = 0;

// --file <path>: check one new batch, and make sure its ids don't clash with the bank.
const fi = process.argv.indexOf("--file");
const single = fi > 0 ? process.argv[fi + 1] : null;
if (single) for (const f of readdirSync(DIR).filter((f) => f.endsWith(".json")))
  for (const q of JSON.parse(readFileSync(join(DIR, f), "utf8")).questions) ids.add(q.id);
const targets = single ? [single] : readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => join(DIR, f));

for (const path of targets) {
  const file = path.split("/").pop();
  let data;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    errors.push(`${file}: invalid JSON (${e.message})`);
    continue;
  }
  if (!SUBTESTS.includes(data.subtest)) errors.push(`${file}: bad subtest "${data.subtest}"`);
  const stimuli = data.stimuli || {};
  for (const q of data.questions || []) {
    const where = `${file} ${q.id || "(no id)"}`;
    count++;
    if (!q.id) errors.push(`${where}: missing id`);
    else if (ids.has(q.id)) errors.push(`${where}: duplicate id`);
    else ids.add(q.id);
    if (!Number.isInteger(q.level) || q.level < 1 || q.level > 5) errors.push(`${where}: level must be 1-5`);
    if (!q.prompt || typeof q.prompt !== "string") errors.push(`${where}: missing prompt`);
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 5) errors.push(`${where}: needs 2-5 options`);
    else if (new Set(q.options).size !== q.options.length) errors.push(`${where}: duplicate options`);
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options || []).length) errors.push(`${where}: answer index out of range`);
    if (!q.explanation || q.explanation.length < 20) errors.push(`${where}: explanation missing or too short`);
    if (q.stimulus && !stimuli[q.stimulus]) errors.push(`${where}: stimulus "${q.stimulus}" not found`);
  }
}

if (errors.length) {
  console.error(`✗ ${errors.length} problem(s) in the question bank:\n  ` + errors.join("\n  "));
  process.exit(1);
}
console.log(`✓ Question bank OK: ${count} questions`);
