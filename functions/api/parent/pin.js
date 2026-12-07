import { db, handler, json, readJson } from "../../../lib/db.js";
import { requireParent, setPin, pinIsSet } from "../../../lib/auth.js";

// GET -> { pinSet }   POST { pin } -> sets Chloe's 6-digit PIN (signs her out on all devices).
export const onRequestGet = handler(async ({ request, env }) => {
  await requireParent(request, env);
  return json({ pinSet: await pinIsSet(await db(env), env), fromEnv: !!env.STUDENT_PIN });
});

export const onRequestPost = handler(async ({ request, env }) => {
  await requireParent(request, env);
  const { pin } = await readJson(request);
  await setPin(await db(env), pin);
  return json({ ok: true });
});
