// Student sign-in: a 6-digit PIN (set by a parent on the dashboard) exchanged for a signed token.
// Parent sign-in: Cloudflare Access (emailed one-time code), verified here as well.
// No secrets need to be typed into Cloudflare: the signing key is generated on first use
// and kept in the database.
import { HttpError, getSetting, setSetting } from "./db.js";
import { STUDENTS, pinKey, pinVersionKey } from "./students.js";

const enc = new TextEncoder();
const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const randomB64 = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));

async function signingKey(DB, env) {
  let secret = env.SESSION_SECRET;
  if (!secret) {
    secret = await getSetting(DB, "signing_key");
    if (!secret) {
      secret = randomB64(32);
      await setSetting(DB, "signing_key", secret);
    }
  }
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

// ---- PIN storage (PBKDF2 hash, never stored in plain text) ----
async function hashPin(pin, salt) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, base, 256);
  return b64url(bits);
}

export async function setPin(DB, pin, student = "chloe") {
  if (!STUDENTS.includes(student)) throw new HttpError(400, "Unknown student");
  if (!/^\d{6}$/.test(String(pin))) throw new HttpError(400, "The PIN must be exactly 6 digits");
  // Each student's PIN must be different, because the PIN decides who is signing in.
  for (const other of STUDENTS.filter((s) => s !== student)) {
    if (await pinMatches(DB, other, String(pin))) throw new HttpError(409, "That PIN is already used by another profile. Choose a different one.");
  }
  const salt = randomB64(16);
  await setSetting(DB, pinKey(student), `${salt}.${await hashPin(String(pin), salt)}`);
  const v = +((await getSetting(DB, pinVersionKey(student))) || 0) + 1;
  await setSetting(DB, pinVersionKey(student), v); // signs that student out everywhere
}

async function pinMatches(DB, student, pin) {
  const stored = await getSetting(DB, pinKey(student));
  if (!stored) return false;
  const [salt, hash] = stored.split(".");
  return safeEqual(await hashPin(pin, salt), hash);
}

export async function pinIsSet(DB, env, student = "chloe") {
  return !!((student === "chloe" && env.STUDENT_PIN) || (await getSetting(DB, pinKey(student))));
}

// Returns the student whose PIN this is, or null.
export async function checkPin(DB, env, pin) {
  pin = String(pin).trim();
  if (env.STUDENT_PIN && safeEqual(pin, String(env.STUDENT_PIN).trim())) return "chloe";
  let anySet = !!env.STUDENT_PIN;
  for (const s of STUDENTS) {
    if (await getSetting(DB, pinKey(s))) anySet = true;
    if (await pinMatches(DB, s, pin)) return s;
  }
  if (!anySet) throw new HttpError(403, "No PIN yet. Ask a parent to set one on the parent page.");
  return null;
}

export async function makeToken(DB, env, student = "chloe", days = 180) {
  const pv = (await getSetting(DB, pinVersionKey(student))) || "0";
  const payload = b64url(enc.encode(JSON.stringify({ sub: "student", stu: student, pv, exp: Date.now() + days * 864e5 })));
  const sig = await crypto.subtle.sign("HMAC", await signingKey(DB, env), enc.encode(payload));
  return `${payload}.${b64url(sig)}`;
}

// Returns the signed-in student's id ("chloe" or "dad").
export async function requireStudent(request, env, DB) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [payload, sig] = token.split(".");
  if (!payload || !sig) throw new HttpError(401, "Please sign in");
  let ok = false, data = {};
  try {
    ok = await crypto.subtle.verify("HMAC", await signingKey(DB, env), fromB64url(sig), enc.encode(payload));
    data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
  } catch { ok = false; }
  if (!ok || data.sub !== "student" || data.exp < Date.now()) throw new HttpError(401, "Please sign in");
  const student = STUDENTS.includes(data.stu) ? data.stu : "chloe"; // older tokens were always Chloe's
  const pv = (await getSetting(DB, pinVersionKey(student))) || "0";
  if (String(data.pv) !== String(pv)) throw new HttpError(401, "Your PIN was changed. Please sign in again.");
  return student;
}

// Constant-time comparison so the PIN can't be guessed by timing.
export function safeEqual(a, b) {
  const x = enc.encode(String(a)), y = enc.encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

// ---- Cloudflare Access (parents) ----
let certCache = { at: 0, keys: [] };

async function accessKeys(team) {
  if (Date.now() - certCache.at < 3600e3 && certCache.keys.length) return certCache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new HttpError(503, "Could not reach Cloudflare Access");
  const { keys } = await res.json();
  certCache = { at: Date.now(), keys };
  return keys;
}

// ---- Parent password (used unless Cloudflare Access is configured) ----
export async function parentPasswordSet(DB) {
  return !!(await getSetting(DB, "parent_hash"));
}

export async function setParentPassword(DB, password) {
  if (typeof password !== "string" || password.length < 8) throw new HttpError(400, "Use at least 8 characters");
  const salt = randomB64(16);
  await setSetting(DB, "parent_hash", `${salt}.${await hashPin(password, salt)}`);
  const v = +((await getSetting(DB, "parent_version")) || 0) + 1;
  await setSetting(DB, "parent_version", v); // signs parents out everywhere
}

export async function checkParentPassword(DB, password) {
  const stored = await getSetting(DB, "parent_hash");
  if (!stored) return false;
  const [salt, hash] = stored.split(".");
  return safeEqual(await hashPin(String(password), salt), hash);
}

export async function makeParentToken(DB, env, days = 90) {
  const pv = (await getSetting(DB, "parent_version")) || "0";
  const payload = b64url(enc.encode(JSON.stringify({ sub: "parent", pv, exp: Date.now() + days * 864e5 })));
  const sig = await crypto.subtle.sign("HMAC", await signingKey(DB, env), enc.encode(payload));
  return `${payload}.${b64url(sig)}`;
}

export async function requireParent(request, env, DB) {
  if (env.DEV_PARENT_BYPASS === "1") return "dev@localhost";
  const team = (env.ACCESS_TEAM_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!team || !env.ACCESS_AUD) {
    // Password mode: a signed parent token from /api/parent/login.
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const [payload, sig] = token.split(".");
    let ok = false, data = {};
    try {
      ok = await crypto.subtle.verify("HMAC", await signingKey(DB, env), fromB64url(sig), enc.encode(payload));
      data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    } catch { ok = false; }
    const pv = (await getSetting(DB, "parent_version")) || "0";
    if (!ok || data.sub !== "parent" || data.exp < Date.now() || String(data.pv) !== String(pv))
      throw new HttpError(401, "Parent sign-in required");
    return "Parent";
  }
  const jwt = request.headers.get("cf-access-jwt-assertion");
  if (!jwt) throw new HttpError(401, "Parent sign-in required");
  const [h, p, s] = jwt.split(".");
  const header = JSON.parse(new TextDecoder().decode(fromB64url(h)));
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(p)));
  const jwk = (await accessKeys(team)).find((k) => k.kid === header.kid);
  if (!jwk) throw new HttpError(401, "Parent sign-in required");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64url(s), enc.encode(`${h}.${p}`));
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!valid || !aud.includes(env.ACCESS_AUD) || claims.exp * 1000 < Date.now() || claims.iss !== `https://${team}`)
    throw new HttpError(401, "Parent sign-in required");
  const allowed = (env.PARENT_EMAILS || "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean);
  if (allowed.length && !allowed.includes(String(claims.email).toLowerCase())) throw new HttpError(403, "Not on the parent list");
  return claims.email;
}
