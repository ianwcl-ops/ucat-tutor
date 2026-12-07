// The question bank, bundled into the server at deploy time.
// Answers never leave the server until a question has been answered.
import vr from "../data/questions/vr.json";
import dm from "../data/questions/dm.json";
import qr from "../data/questions/qr.json";
import sj from "../data/questions/sj.json";

export const SUBTESTS = {
  VR: { name: "Verbal Reasoning", short: "Verbal" },
  DM: { name: "Decision Making", short: "Decisions" },
  QR: { name: "Quantitative Reasoning", short: "Numbers" },
  SJ: { name: "Situational Judgement", short: "Judgement" },
};

const files = [vr, dm, qr, sj];
export const QUESTIONS = new Map();
export const STIMULI = new Map();
export const BY_SUBTEST = { VR: [], DM: [], QR: [], SJ: [] };

for (const f of files) {
  for (const [id, s] of Object.entries(f.stimuli || {})) STIMULI.set(id, s);
  for (const q of f.questions) {
    const full = { ...q, subtest: f.subtest };
    QUESTIONS.set(q.id, full);
    BY_SUBTEST[f.subtest].push(full);
  }
}

// What the student sees before answering: no answer, explanation or trap.
export function publicQuestion(q) {
  return {
    id: q.id,
    subtest: q.subtest,
    level: q.level,
    stimulus: q.stimulus || null,
    prompt: q.prompt,
    options: q.options,
  };
}

export function stimuliFor(questions) {
  const out = {};
  for (const q of questions) if (q.stimulus && STIMULI.has(q.stimulus)) out[q.stimulus] = STIMULI.get(q.stimulus);
  return out;
}
