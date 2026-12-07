import { db, handler, json, readJson } from "../../../lib/db.js";
import { requireParent, setParentPassword, makeParentToken } from "../../../lib/auth.js";

// POST { password } -> changes the parent password (signs other parent devices out) and returns a fresh token.
export const onRequestPost = handler(async ({ request, env }) => {
  const DB = await db(env);
  await requireParent(request, env, DB);
  const { password } = await readJson(request);
  await setParentPassword(DB, password);
  return json({ token: await makeParentToken(DB, env) });
});
