#!/usr/bin/env node
// Spot-check and publish questions that passed both agents.
//
//   npm run review                     # list batches waiting, and print a random sample of 5 to check
//   npm run review -- --show <file>    # print every question in one batch
//   npm run review -- --approve all    # merge all waiting batches into the bank, validate, commit and push
//   npm run review -- --approve <file> # approve one batch
//   npm run review -- --drop <file>    # discard a batch
import { readFileSync, writeFileSync, readdirSync, unlinkSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { join, basename } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const REVIEW = join(ROOT, "factory/review");
const args = process.argv.slice(2);
const flag = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] || true : null; };
const files = existsSync(REVIEW) ? readdirSync(REVIEW).filter((f) => f.endsWith(".json")) : [];
const L = "ABCDE";

function print(q, stimuli) {
  const s = q.stimulus && stimuli[q.stimulus];
  console.log(`\n── ${q.id}  (L${q.level}, ${q.skill}) – ${q._check || ""}`);
  if (s) console.log(`   [${s.title}] ${s.text.replace(/\s+/g, " ").slice(0, 300)}${s.text.length > 300 ? "…" : ""}${s.table ? "  (+table)" : ""}`);
  console.log(`   Q: ${q.prompt.replace(/\n+/g, " ")}`);
  q.options.forEach((o, i) => console.log(`   ${i === q.answer ? "✔" : " "} ${L[i]}. ${o}`));
  console.log(`   Why: ${q.explanation}`);
}

if (flag("show")) {
  const d = JSON.parse(readFileSync(join(REVIEW, basename(flag("show"))), "utf8"));
  d.questions.forEach((q) => print(q, d.stimuli));
} else if (flag("drop")) {
  unlinkSync(join(REVIEW, basename(flag("drop"))));
  console.log("Dropped.");
} else if (flag("approve")) {
  const which = flag("approve") === "all" ? files : [basename(flag("approve"))];
  let added = 0;
  for (const f of which) {
    const batch = JSON.parse(readFileSync(join(REVIEW, f), "utf8"));
    const target = join(ROOT, `data/questions/${batch.subtest.toLowerCase()}.json`);
    const bank = JSON.parse(readFileSync(target, "utf8"));
    Object.assign(bank.stimuli, batch.stimuli);
    for (const { _check, ...q } of batch.questions) { bank.questions.push(q); added++; }
    writeFileSync(target, JSON.stringify(bank, null, 2) + "\n");
    unlinkSync(join(REVIEW, f));
  }
  execSync("node scripts/validate.mjs", { cwd: ROOT, stdio: "inherit" });
  execSync(`git add data/questions && git commit -m "Add ${added} checked questions" && git push`, { cwd: ROOT, stdio: "inherit" });
  console.log(`\nPublished ${added} questions. Cloudflare will redeploy in about a minute.`);
} else {
  if (!files.length) { console.log("Nothing waiting for review. Run: npm run factory"); process.exit(0); }
  const all = [];
  for (const f of files) {
    const d = JSON.parse(readFileSync(join(REVIEW, f), "utf8"));
    console.log(`  ${f}: ${d.questions.length} questions (${d.subtest})`);
    d.questions.forEach((q) => all.push([q, d.stimuli]));
  }
  console.log(`\n${all.length} questions passed both agents. Here's a random sample of 5 to spot-check:`);
  all.sort(() => Math.random() - 0.5).slice(0, 5).forEach(([q, s]) => print(q, s));
  console.log(`\nIf they look right: npm run review -- --approve all`);
}
