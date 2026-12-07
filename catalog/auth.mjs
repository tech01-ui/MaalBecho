// Accounts for the Digital Catalog: passwords (scrypt), sessions (random token, hashed in the DB), CSRF, signed form tokens,
// one-time email links. Same approach as server/auth.mjs, but its own cookie and tables so it never touches the blog admin.
import crypto from 'node:crypto';
import { sessions, accounts, tokens } from './db.mjs';
import { cleanPhone, cleanEmail } from './lib/sections.mjs';
import { COOKIE_SECURE, SESSION_SECRET, BASE, FORM_MIN_MS } from './config.mjs';

const COOKIE = 'mb_cat';
const SESSION_MS = 14 * 24 * 3600 * 1000;
export const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
export const hmac = s => crypto.createHmac('sha256', SESSION_SECRET).update(String(s)).digest('hex');
export const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// ---------- Passwords ----------
const SCRYPT = { N: 16384, r: 8, p: 1 };
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt$${salt}$${crypto.scryptSync(String(pw), salt, 64, SCRYPT).toString('hex')}`;
}
const DUMMY = hashPassword('not-a-real-password');
export function verifyPassword(pw, stored) {
  const [alg, salt, hash] = String(stored || DUMMY).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  return safeEq(crypto.scryptSync(String(pw), salt, 64, SCRYPT).toString('hex'), hash);
}
export const passwordProblem = pw => (String(pw || '').length < 10 ? 'Use at least 10 characters.' : String(pw).length > 200 ? 'Use at most 200 characters.' : '');

// ---------- Cookies / sessions ----------
export function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i < 0) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* bad cookie */ }
  }
  return out;
}
function setCookie(res, value, maxAgeSec) {
  res.append('Set-Cookie', `${COOKIE}=${value}; Path=${BASE}; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${COOKIE_SECURE ? '; Secure' : ''}`);
}
export function startSession(res, accountId) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.create(sha(token), accountId, Date.now() + SESSION_MS);
  setCookie(res, token, SESSION_MS / 1000);
}
export function endSession(req, res) {
  const t = parseCookies(req)[COOKIE];
  if (t) sessions.delete(sha(t));
  setCookie(res, '', 0);
}
export function loadSession(req, _res, next) {
  const t = parseCookies(req)[COOKIE];
  if (t) {
    const s = sessions.get(sha(t));
    if (s) {
      req.user = { id: s.id, email: s.email, name: s.name, role: s.role, verified: !!s.email_verified_at };
      req.csrf = hmac('csrf:' + s.token_hash);
      if (s.expires_at - Date.now() < SESSION_MS - 3600 * 1000) sessions.touch(s.token_hash, Date.now() + SESSION_MS);
    }
  }
  next();
}

// CSRF: every state-changing request from a signed-in user carries the session's token (header or form field).
export const csrfOk = req => !!req.user && safeEq(req.headers['x-csrf-token'] || req.body?._csrf || '', req.csrf);
export function csrfCheck(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || !req.user) return next();
  if (String(req.headers['content-type'] || '').startsWith('multipart/form-data')) return next(); // checked after the upload is parsed
  if (!csrfOk(req)) return res.status(403).type('text').send('Your session expired. Go back, refresh the page and try again.');
  next();
}

// Signed form token for the signed-out forms (sign up, log in, forgot, reset): proves the form came from us,
// expires after 2 hours, and must be at least FORM_MIN_MS old (bots fill forms instantly).
export const formToken = (purpose = 'form') => { const ts = String(Date.now()); return `${ts}.${hmac(`${purpose}:${ts}`)}`; };
export function formTokenProblem(t, purpose = 'form') {
  const [ts, sig] = String(t || '').split('.');
  if (!ts || !sig || !safeEq(sig, hmac(`${purpose}:${ts}`))) return 'The page expired. Please try again.';
  const age = Date.now() - Number(ts);
  if (age > 2 * 3600 * 1000) return 'The page expired. Please try again.';
  if (age < FORM_MIN_MS) return 'That was very fast. Please wait a moment and try again.';
  return '';
}

// ---------- One-time links ----------
export function makeToken(accountId, kind) {
  const raw = crypto.randomBytes(32).toString('base64url');
  tokens.create(sha(raw), accountId, kind, kind === 'verify' ? 48 * 3600 * 1000 : 3600 * 1000);
  return raw;
}
export const useToken = (raw, kind) => (/^[\w-]{20,100}$/.test(String(raw || '')) ? tokens.consume(sha(raw), kind) : null);
export const peekToken = (raw, kind) => (/^[\w-]{20,100}$/.test(String(raw || '')) ? tokens.peek(sha(raw), kind) : null);

// The log-in name is an email address or a mobile number (any spelling: 98765 43210, +91…, 0…).
export const loginKey = v => { const t = String(v || '').trim().toLowerCase(); return t.includes('@') ? cleanEmail(t) || t : cleanPhone(t) || t; };
export function login(who, password) {
  const k = loginKey(who);
  const a = k.includes('@') ? accounts.byEmail(k) : accounts.byPhone(k);
  const ok = verifyPassword(password, a?.password_hash); // always run scrypt: same timing for unknown emails
  return ok && a?.active ? a : null;
}

// Short signed values (e.g. brochure download links): "<payload>.<expiry>.<sig>".
export const signValue = (payload, ttlMs) => { const exp = Date.now() + ttlMs; return `${payload}.${exp}.${hmac(`sv:${payload}:${exp}`).slice(0, 32)}`; };
export function readSigned(v) {
  const m = /^([\w-]{1,80})\.(\d{10,16})\.([a-f0-9]{32})$/.exec(String(v || ''));
  if (!m || Number(m[2]) < Date.now() || !safeEq(m[3], hmac(`sv:${m[1]}:${m[2]}`).slice(0, 32))) return null;
  return m[1];
}
