import { db, handler, json, readJson } from "../../../lib/db.js";
import { requireParent, setPin, pinIsSet } from "../../../lib/auth.js";

// GET -> { pinSet }   POST { pin } -> sets Chloe's 6-digit PIN (signs her out on all devices).
export const onRequestGet = handler(async ({ request, env }) => {
  const DB = await db(env);
  await requireParent(request, env, DB);
  return json({ pinSet: await pinIsSet(DB, env), fromEnv: !!env.STUDENT_PIN });
});

export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  await requireParent(request, env, DB);
  const { pin } = await readJson(request);
  await setPin(DB, pin);
  return json({ ok: true });
});
