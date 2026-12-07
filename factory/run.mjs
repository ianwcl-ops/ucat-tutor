#!/usr/bin/env node
// Question factory: tops up the bank using Claude Code on this PC.
//
//   npm run factory                 # fill every subtest/level up to the target (default 30)
//   npm run factory -- --target 40  # different target
//   npm run factory -- --only QR --level 3 --batch 8
//
// For each batch:
//   1. WRITER agent writes new questions          -> factory/inbox/<batch>.json
//   2. CHECKER agent (fresh context, never sees
//      the answers) solves them blind, running
//      code for every calculation                  -> factory/inbox/<batch>.solve.json
//   3. This script compares the answers:
//        agree           -> factory/review/<batch>.json   (ready to approve)
//        disagree/flagged -> factory/rejected/<batch>.json (with reasons)
// Then run `npm run review` to spot-check and publish.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const DIRS = { inbox: join(ROOT, "factory/inbox"), review: join(ROOT, "factory/review"), rejected: join(ROOT, "factory/rejected"), logs: join(ROOT, "factory/logs") };
Object.values(DIRS).forEach((d) => mkdirSync(d, { recursive: true }));

const args = Object.fromEntries(process.argv.slice(2).join(" ").split("--").filter(Boolean).map((a) => { const [k, ...v] = a.trim().split(/\s+/); return [k, v.join(" ") || true]; }));
const TARGET = +(args.target || 30);
const BATCH = +(args.batch || 8); // questions per writer call (VR/QR/SJ round to groups of 4)
const SUBTESTS = args.only ? [String(args.only).toUpperCase()] : ["VR", "DM", "QR", "SJ"];
const LEVELS = args.level ? [+args.level] : [1, 2, 3, 4, 5];
const MAX_BATCHES = +(args.max || 20); // safety cap per run
const CLAUDE = process.env.CLAUDE_BIN || "claude";

function bankCounts() {
  const counts = {}, titles = {};
  for (const s of ["VR", "DM", "QR", "SJ"]) {
    const files = [join(ROOT, `data/questions/${s.toLowerCase()}.json`), ...listJson(DIRS.review).filter((f) => f.includes(`${s.toLowerCase()}-`))];
    for (const f of files) {
      if (!existsSync(f)) continue;
      const d = JSON.parse(readFileSync(f, "utf8"));
      for (const q of d.questions) counts[`${s}${q.level}`] = (counts[`${s}${q.level}`] || 0) + 1;
      titles[s] = [...(titles[s] || []), ...Object.values(d.stimuli || {}).map((x) => x.title), ...d.questions.filter((q) => !q.stimulus).map((q) => q.prompt.slice(0, 60))];
    }
  }
  return { counts, titles };
}
const listJson = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => join(d, f)) : []);

function claude(prompt, logName) {
  const out = execFileSync(CLAUDE, [
    "-p", prompt,
    "--output-format", "json",
    "--max-turns", "40",
    "--allowedTools", "Read,Write,Edit,Bash(python3:*),Bash(python:*),Bash(node:*)",
  ], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 30 * 60e3 });
  writeFileSync(join(DIRS.logs, `${logName}.log.json`), out);
  return out;
}

function writerPrompt(subtest, level, n, batchId, avoid) {
  return `You are writing original UCAT ANZ practice questions. Read factory/GUIDE.md first, and look at data/questions/${subtest.toLowerCase()}.json for the exact style and format.

Write ${n} new ${subtest} questions at LEVEL ${level}.
- Question ids must be "${subtest.toLowerCase()}-${level}-${batchId}-01", "-02", and so on. Stimulus ids must be "${subtest.toLowerCase()}-${level}-${batchId}-a", "-b", and so on.
- Use topics and scenarios different from these existing ones: ${avoid.slice(-60).join(" | ") || "(none yet)"}.
- For any maths, compute every answer and every distractor with python3 or node before writing it. Never use mental arithmetic.
- For logic puzzles, enumerate all arrangements in code to confirm there is exactly one solution.

Save the result as valid JSON (same shape as the data files: {"subtest","stimuli","questions"}) to factory/inbox/${batchId}.json. Then run: node scripts/validate.mjs --file factory/inbox/${batchId}.json and fix any problems it reports. Reply with just "done".`;
}

function checkerPrompt(batchId) {
  return `You are an independent checker for UCAT ANZ practice questions for a Year 9 student. Read factory/GUIDE.md.

Open factory/inbox/${batchId}.blind.json. It contains questions WITHOUT their answers. Do not open any other file in factory/inbox. Solve every question yourself:
- VR: judge only from the passage. True = stated or follows; False = contradicted; Can't tell = not enough information.
- DM/QR: compute with python3 or node; for puzzles, enumerate to confirm the answer is unique.
- SJ: rate as a UCAT marker would (safety, honesty, confidentiality, respect, raising concerns promptly).
Also flag any question that is ambiguous, factually wrong, unclear, or unsuitable for a 13-14 year old.

Write factory/inbox/${batchId}.solve.json as {"<question id>": {"answer": <0-based index>, "confidence": "high|medium|low", "flag": "<problem, or empty string>"}} for EVERY question. Reply with just "done".`;
}

let made = 0;
for (const subtest of SUBTESTS) {
  for (const level of LEVELS) {
    while (made < MAX_BATCHES) {
      const { counts, titles } = bankCounts();
      const have = counts[`${subtest}${level}`] || 0;
      if (have >= TARGET) break;
      const grouped = subtest !== "DM";
      let n = Math.min(BATCH, TARGET - have);
      if (grouped) n = Math.max(4, Math.round(n / 4) * 4);
      const batchId = `g${Date.now().toString(36)}`;
      console.log(`\n▶ ${subtest} L${level}: have ${have}/${TARGET}, writing ${n} (batch ${batchId})`);

      try {
        claude(writerPrompt(subtest, level, n, batchId, titles[subtest] || []), `${batchId}-writer`);
        const file = join(DIRS.inbox, `${batchId}.json`);
        const data = JSON.parse(readFileSync(file, "utf8"));

        // Blind copy for the checker: no answers, explanations or traps.
        const blind = { ...data, questions: data.questions.map(({ answer, explanation, trap, ...rest }) => rest) };
        writeFileSync(join(DIRS.inbox, `${batchId}.blind.json`), JSON.stringify(blind, null, 2));
        claude(checkerPrompt(batchId), `${batchId}-checker`);
        const solve = JSON.parse(readFileSync(join(DIRS.inbox, `${batchId}.solve.json`), "utf8"));

        const ok = [], bad = [];
        for (const q of data.questions) {
          const s = solve[q.id];
          const near = subtest === "SJ" && s && Math.abs(s.answer - q.answer) === 1;
          if (!s) bad.push({ q, reason: "checker gave no answer" });
          else if (s.flag) bad.push({ q, reason: `flagged: ${s.flag}` });
          else if (s.answer !== q.answer && !near) bad.push({ q, reason: `checker chose ${s.answer}, key is ${q.answer}` });
          else ok.push({ ...q, _check: near ? "SJ rating one step apart" : `agreed (${s.confidence})` });
        }
        // Keep passages complete: if one question from a passage fails, hold the whole passage back.
        const badStim = new Set(bad.map((b) => b.q.stimulus).filter(Boolean));
        const keep = ok.filter((q) => !badStim.has(q.stimulus));
        const held = ok.filter((q) => badStim.has(q.stimulus)).map((q) => ({ q, reason: "same passage as a failed question" }));
        const usedStim = (qs) => Object.fromEntries(Object.entries(data.stimuli || {}).filter(([id]) => qs.some((q) => q.stimulus === id)));

        if (keep.length) writeFileSync(join(DIRS.review, `${subtest.toLowerCase()}-${batchId}.json`), JSON.stringify({ subtest, stimuli: usedStim(keep), questions: keep }, null, 2));
        if (bad.length || held.length) writeFileSync(join(DIRS.rejected, `${subtest.toLowerCase()}-${batchId}.json`), JSON.stringify({ subtest, stimuli: data.stimuli, rejected: [...bad, ...held] }, null, 2));
        console.log(`  ✓ ${keep.length} passed both agents, ✗ ${bad.length + held.length} held back`);
      } catch (e) {
        console.error(`  ✗ batch ${batchId} failed: ${e.message.split("\n")[0]}`);
      }
      made++;
    }
  }
}
console.log(`\nDone. ${made} batch(es) run. Next: npm run review`);
