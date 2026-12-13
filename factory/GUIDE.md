# Question writing guide

This guide is for the AI writer and checker agents, and for Ian when spot-checking.

## Who it's for
A capable Australian student starting Year 9 in 2027, who will sit UCAT ANZ around Year 12.
Use Australian spelling and contexts (A$, km, Sydney/Melbourne, school terms, Medicare, etc.).

## Levels
| Level | Name | Standard | Contexts |
|---|---|---|---|
| 1 | Foundation | Year 8 | school, family, sport, simple everyday maths |
| 2 | Building | Year 9 | school clubs, part-time jobs, science/nature articles |
| 3 | Developing | Year 10 | community issues, health, work, multi-step maths |
| 4 | Advanced | Year 11 | medicine, science, policy; denser passages and data |
| 5 | UCAT standard | Real exam | clinical/professional scenarios, heavy inference, multi-step data |

## Subtest formats (UCAT ANZ, current: no Abstract Reasoning)
- **VR – Verbal Reasoning.** An original passage of 150 words (L1) up to 350 words (L5) with **4 questions per passage**.
  Mix "True / False / Can't tell" items (options exactly `["True", "False", "Can't tell"]`) with 4-option
  "which is supported / NOT stated / best explains" items. Judge only from the passage. Real-world facts in
  passages must be accurate.
- **DM – Decision Making.** Standalone items, each with 4 options: deduction/syllogisms, logic puzzles (with a unique
  solution), Venn diagrams, probability, strongest argument, assumptions, weakening and strengthening. Put any
  setup text in the prompt (blank line before the question).
- **QR – Quantitative Reasoning.** One data set or scenario (table and/or text) with **4 questions**, each with **5
  options**. Make the wrong options common mistakes, such as forgetting to double for a return trip or
  using the wrong base for a percentage.
- **SJ – Situational Judgement.** One scenario with **4 responses or considerations** to rate. Appropriateness options
  are exactly `["Very appropriate", "Appropriate, but not ideal", "Inappropriate, but not awful", "Very inappropriate"]`.
  Importance options are exactly `["Very important", "Important", "Of minor importance", "Not important at all"]`.
  Use a spread of ratings. Keys must reflect clear professional consensus: safety, honesty, confidentiality,
  respect, and raising concerns promptly with the right person.

## Every question needs
- `explanation`: 1–3 short sentences showing *how* to get the answer (working shown for maths).
- `trap`: the most likely mistake, in one sentence.
- `skill`: one of true-false-cant-tell, inference, deduction, puzzle, venn, probability, arguments, assumptions,
  arithmetic, percentages, averages, rates, ratios, speed-distance-time, data-reading, appropriateness, importance.
- Exactly one defensible answer.
- Original content. Never copy from prep books or websites.
- Nothing upsetting for a 13-year-old (no graphic injury, self-harm, abuse or crime detail).

## JSON shape (same as data/questions/*.json)
```json
{
  "subtest": "QR",
  "stimuli": { "<stimulus-id>": { "title": "...", "text": "...", "table": { "headers": [], "rows": [[]] } } },
  "questions": [
    { "id": "<id>", "level": 3, "stimulus": "<stimulus-id or omit>", "skill": "rates",
      "prompt": "...", "options": ["..."], "answer": 0, "explanation": "...", "trap": "..." }
  ]
}
```
`answer` is the 0-based index of the correct option.

## Lessons from the checker agents (batches 1–2)
- **No medicine or drug dosing**, not even "fictional" or for animals; dose-per-kg templates mirror real children's medicines.
- **SJ:** judge every response on its own, never by comparison with the other responses. Ignoring an immediate safety risk is "Very inappropriate"; core integrity points (declaring a conflict of interest, gifts, honesty) are "Very important". If a response is marked down for leaving something out, the response text must say so.
- **VR:** explanations must keep the passage's hedges ("about", "some"). Avoid True/False/Can't tell items that clash hard with well-known real-world facts; if one is unavoidable, add a note to the explanation. Check every real-world fact.
- **QR:** when an explanation rounds, show the exact value first ("777.47… ≈ 777"). Totals in the text must match the table. Make sure no reasonable rounding path lands on another option, and vary the answer position across A–E.
- **DM:** check that every "Option X" mentioned in an explanation or trap matches the final option order, and that arithmetic in traps is correct.
