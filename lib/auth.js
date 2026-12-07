// Student sign-in: a 6-digit PIN exchanged for a signed token.
// Parent sign-in: Cloudflare Access (emailed one-time code); verified here as well.
import { HttpError } from "./db.js";

const enc = new TextEncoder();
const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

async function hmacKey(secret) {
  if (!secret || secret.length < 16) throw new HttpError(500, "SESSION_SECRET is not set (needs 16+ characters).");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function makeToken(env, days = 180) {
  const payload = b64url(enc.encode(JSON.stringify({ sub: "student", exp: Date.now() + days * 864e5 })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(env.SESSION_SECRET), enc.encode(payload));
  return `${payload}.${b64url(sig)}`;
}

export async function requireStudent(request, env) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [payload, sig] = token.split(".");
  if (!payload || !sig) throw new HttpError(401, "Please sign in");
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(env.SESSION_SECRET), fromB64url(sig), enc.encode(payload));
  if (!ok) throw new HttpError(401, "Please sign in");
  const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
  if (data.sub !== "student" || data.exp < Date.now()) throw new HttpError(401, "Please sign in again");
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

export async function requireParent(request, env) {
  if (env.DEV_PARENT_BYPASS === "1") return "dev@localhost";
  const team = (env.ACCESS_TEAM_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!team || !env.ACCESS_AUD) throw new HttpError(503, "Parent access isn't set up yet (Cloudflare Access).");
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
