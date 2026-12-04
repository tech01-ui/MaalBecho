// Passwords (scrypt), sessions (random token, hashed in DB), CSRF tokens, login rate limit.
import crypto from 'node:crypto';
import { sessions, users } from './db.mjs';
import { COOKIE_SECURE, SESSION_SECRET } from './config.mjs';

const COOKIE = 'mb_sid';
const SESSION_MS = 7 * 24 * 3600 * 1000;
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const hmac = s => crypto.createHmac('sha256', SESSION_SECRET).update(s).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// ---------- Passwords ----------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${hash}`;
}
const DUMMY = hashPassword('not-a-real-password');
export function verifyPassword(pw, stored) {
  const [alg, salt, hash] = String(stored || DUMMY).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const test = crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return safeEq(test, hash);
}
export const passwordProblem = pw =>
  String(pw || '').length < 10 ? 'Use at least 10 characters.' : '';

// ---------- Cookies / sessions ----------
export function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function setCookie(res, value, maxAgeSec) {
  res.append('Set-Cookie', `${COOKIE}=${value}; Path=/admin; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${COOKIE_SECURE ? '; Secure' : ''}`);
}
export function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.create(sha(token), userId, Date.now() + SESSION_MS);
  setCookie(res, token, SESSION_MS / 1000);
}
export function endSession(req, res) {
  const t = parseCookies(req)[COOKIE];
  if (t) sessions.delete(sha(t));
  setCookie(res, '', 0);
}

// Attach req.user and req.csrf when a valid session cookie is present.
export function loadSession(req, _res, next) {
  const t = parseCookies(req)[COOKIE];
  if (t) {
    const s = sessions.get(sha(t));
    if (s) {
      req.user = { id: s.id, email: s.email, name: s.name, role: s.role };
      req.csrf = hmac('csrf:' + s.token_hash);
      if (s.expires_at - Date.now() < SESSION_MS - 3600 * 1000) sessions.touch(s.token_hash, Date.now() + SESSION_MS);
    }
  }
  next();
}
export const requireAuth = (req, res, next) => (req.user ? next() : res.redirect('/admin/login'));
export const requireAdmin = (req, res, next) => (req.user?.role === 'admin' ? next() : res.status(403).send('Admins only.'));

// CSRF: every state-changing request from a logged-in user must carry the session's token.
export function csrfCheck(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  if (!req.user) return next(); // login form has its own token
  const sent = req.headers['x-csrf-token'] || req.body?._csrf || '';
  if (!safeEq(sent, req.csrf)) return res.status(403).send('Your session expired. Go back, refresh the page and try again.');
  next();
}

// Login form token: signed timestamp, valid for 2 hours.
export const loginToken = () => { const ts = String(Date.now()); return `${ts}.${hmac('login:' + ts)}`; };
export function loginTokenOk(t) {
  const [ts, sig] = String(t || '').split('.');
  return !!ts && !!sig && safeEq(sig, hmac('login:' + ts)) && Date.now() - Number(ts) < 2 * 3600 * 1000;
}

// ---------- Login rate limit: 10 failures / 15 min / IP ----------
const fails = new Map();
const WINDOW = 15 * 60 * 1000, MAX = 10;
export const tooManyLogins = ip => { const f = (fails.get(ip) || []).filter(t => Date.now() - t < WINDOW); fails.set(ip, f); return f.length >= MAX; };
export const noteLoginFail = ip => { const f = fails.get(ip) || []; f.push(Date.now()); fails.set(ip, f); };
export const clearLoginFails = ip => fails.delete(ip);
setInterval(() => { for (const [ip, f] of fails) if (!f.some(t => Date.now() - t < WINDOW)) fails.delete(ip); }, WINDOW).unref();

export function login(email, password) {
  const u = users.byEmail(email);
  const ok = verifyPassword(password, u?.password_hash); // always run scrypt: same timing for unknown emails
  return ok && u?.active ? u : null;
}
