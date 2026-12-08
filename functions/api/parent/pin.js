import { db, handler, json, readJson } from "../../../lib/db.js";
import { requireParent, setPin, pinIsSet } from "../../../lib/auth.js";

// GET  -> { pinSet, dadPinSet, fromEnv }
// POST { pin, student? } -> sets a 6-digit PIN for "chloe" (default) or "dad" (signs that profile out everywhere).
export const onRequestGet = handler(async ({ request, env }) => {
  const DB = await db(env);
  await requireParent(request, env, DB);
  return json({ pinSet: await pinIsSet(DB, env, "chloe"), dadPinSet: await pinIsSet(DB, env, "dad"), fromEnv: !!env.STUDENT_PIN });
});

export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  await requireParent(request, env, DB);
  const { pin, student } = await readJson(request);
  await setPin(DB, pin, student === "dad" ? "dad" : "chloe");
  return json({ ok: true });
});
