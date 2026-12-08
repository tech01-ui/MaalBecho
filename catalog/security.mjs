// Pure security helpers (no database): passwords, tokens, signed form tokens, CSRF, rate limits.
// Same ideas as server/auth.mjs (blog admin), but async so slow password hashing never blocks other visitors.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { SESSION_SECRET } from './config.mjs';

const scrypt = promisify(crypto.scrypt);
export const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
export const hmac = s => crypto.createHmac('sha256', SESSION_SECRET).update(String(s)).digest('hex');
export const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export const etag = body => 'W/"' + crypto.createHash('sha1').update(body).digest('base64url').slice(0, 20) + '"';
export const randomToken = () => crypto.randomBytes(32).toString('hex');
export const ipHash = ip => sha('ip:' + ip).slice(0, 16); // we keep a short hash, never the raw address

// ---------- Passwords ----------
const OPTS = { N: 16384, r: 8, p: 1 };
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt$${salt}$${(await scrypt(String(pw), salt, 64, OPTS)).toString('hex')}`;
}
let dummy;
export async function verifyPassword(pw, stored) {
  dummy ??= await hashPassword('not-a-real-password');
  const [alg, salt, hash] = String(stored || dummy).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  return safeEq((await scrypt(String(pw), salt, 64, OPTS)).toString('hex'), hash);
}
export const passwordProblem = pw => (String(pw || '').length < 8 ? 'Use at least 8 letters, numbers or signs.' : String(pw).length > 200 ? 'That password is too long.' : '');

// ---------- Cookies ----------
export function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i < 0) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignore a broken cookie */ }
  }
  return out;
}

// ---------- Signed form tokens (public forms: sign up, log in, reset, lead form) ----------
// "<time>.<signature>", tied to a purpose, valid for 2 hours. Stops simple cross-site form posts.
export const formToken = (purpose, now = Date.now()) => `${now}.${hmac(`form:${purpose}:${now}`)}`;
export function formTokenOk(t, purpose, now = Date.now(), maxAgeMs = 2 * 3600 * 1000) {
  const [ts, sig] = String(t || '').split('.');
  const age = now - Number(ts);
  return !!ts && !!sig && safeEq(sig, hmac(`form:${purpose}:${ts}`)) && age >= 0 && age < maxAgeMs;
}

// ---------- CSRF for logged-in users ----------
export const csrfFor = tokenHash => hmac('csrf:' + tokenHash);

// ---------- Rate limit (in memory: fine for one server) ----------
export function limiter({ max, windowMs }) {
  const hits = new Map();
  const timer = setInterval(() => { const now = Date.now(); for (const [k, l] of hits) if (!l.some(t => now - t < windowMs)) hits.delete(k); }, windowMs);
  timer.unref();
  return {
    /** Counts this try. Returns false when the key has used up its tries. */
    take(key) { const now = Date.now(), l = (hits.get(key) || []).filter(t => now - t < windowMs); if (l.length >= max) { hits.set(key, l); return false; } l.push(now); hits.set(key, l); return true; },
    /** Only checks, does not count (for "too many failed logins"). */
    blocked(key) { const now = Date.now(); return (hits.get(key) || []).filter(t => now - t < windowMs).length >= max; },
    fail(key) { const l = hits.get(key) || []; l.push(Date.now()); hits.set(key, l); },
    clear(key) { hits.delete(key); },
  };
}
