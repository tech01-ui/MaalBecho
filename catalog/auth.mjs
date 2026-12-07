// Accounts, sessions and email links (MySQL). Passwords and tokens are never stored in plain form.
import { q, one, tx, audit } from './db.mjs';
import { COOKIE_SECURE } from './config.mjs';
import { sha, randomToken, parseCookies, csrfFor, safeEq, verifyPassword } from './security.mjs';
import { freeSlug } from './slug.mjs';
import { normalizeEmail, normalizePhone, isPhone } from './validate.mjs';

const COOKIE = 'mb_tools';
const SESSION_MS = 7 * 24 * 3600 * 1000;
const TOKEN_MS = { verify: 3 * 24 * 3600 * 1000, reset: 3600 * 1000 };

// ---------- Accounts ----------
export const accountByEmail = email => one('SELECT * FROM accounts WHERE email = ?', [email]);
export const accountsByPhone = phone => q('SELECT * FROM accounts WHERE phone = ?', [phone]);
export const accountById = id => one('SELECT * FROM accounts WHERE id = ?', [id]);

/** One transaction: account + company + empty page. The company gets a free address made from its name. */
export async function createAccountWithCompany({ name, email, phone, passwordHash, company, city, state, category }) {
  return tx(async run => {
    const slug = await freeSlug(company, async s =>
      !!(await run('SELECT 1 x FROM companies WHERE slug = ?', [s]))[0] || !!(await run('SELECT 1 x FROM slug_redirects WHERE old_slug = ?', [s]))[0],
      [[city, category && category !== 'Other' ? category.split(/,| and /)[0] : ''].filter(Boolean).join(' '), city]);
    const acc = await run('INSERT INTO accounts (name, email, phone, password_hash) VALUES (?, ?, ?, ?)', [name, email, phone, passwordHash]);
    const co = await run('INSERT INTO companies (account_id, name, slug, category, city, state) VALUES (?, ?, ?, ?, ?, ?)', [acc.insertId, company, slug, category, city, state]);
    await run('INSERT INTO pages (company_id, theme_json, sections_json) VALUES (?, ?, ?)', [co.insertId, '{}', '[]']);
    return { accountId: acc.insertId, companyId: co.insertId, slug };
  });
}

export const updateProfile = (id, { name, phone }) => q('UPDATE accounts SET name = ?, phone = ? WHERE id = ?', [name, phone, id]);
/** A new email address has to be confirmed again. */
export async function changeEmail(id, email) {
  await q('UPDATE accounts SET email = ?, email_verified_at = NULL WHERE id = ?', [email, id]);
  await q('DELETE FROM email_tokens WHERE account_id = ? AND used_at IS NULL', [id]); // a link sent to the old address must not confirm the new one
}

export const markVerified = id => q('UPDATE accounts SET email_verified_at = UTC_TIMESTAMP() WHERE id = ? AND email_verified_at IS NULL', [id]);

export async function setPassword(id, hash) {
  await q('UPDATE accounts SET password_hash = ? WHERE id = ?', [hash, id]);
  await q('DELETE FROM sessions WHERE account_id = ?', [id]); // log out everywhere
}

/** Returns the account when email and password are right and the account is active, otherwise null. Same work for unknown emails (no timing leak). */
/** login = an email address or a mobile number. A mobile number works only when exactly one account has it. */
export async function checkLogin(login, password) {
  const s = String(login || '').trim();
  let a = null;
  if (s.includes('@')) a = await accountByEmail(normalizeEmail(s));
  else { const phone = normalizePhone(s); if (isPhone(phone)) { const rows = await accountsByPhone(phone); a = rows.length === 1 ? rows[0] : null; } }
  const ok = await verifyPassword(password, a?.password_hash);
  return ok && a?.status === 'active' ? a : null;
}

// ---------- Sessions ----------
function setCookie(res, value, maxAgeSec) {
  res.append('Set-Cookie', `${COOKIE}=${value}; Path=/tools; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${COOKIE_SECURE ? '; Secure' : ''}`);
}
export async function startSession(res, accountId) {
  const token = randomToken();
  await q('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)', [sha(token), accountId, Date.now() + SESSION_MS]);
  setCookie(res, token, SESSION_MS / 1000);
}
export async function endSession(req, res) {
  const t = parseCookies(req)[COOKIE];
  if (t) await q('DELETE FROM sessions WHERE token_hash = ?', [sha(t)]);
  setCookie(res, '', 0);
}
export const purgeSessions = () => q('DELETE FROM sessions WHERE expires_at <= ?', [Date.now()]);
export const purgeTokens = () => q('DELETE FROM email_tokens WHERE expires_at <= ?', [Date.now()]);

// Express middleware: attaches req.user and req.csrf when a valid session cookie is present.
export async function loadSession(req, _res, next) {
  try {
    const t = parseCookies(req)[COOKIE];
    if (t) {
      const h = sha(t);
      const a = await one(`SELECT a.id, a.name, a.email, a.phone, a.role, a.email_verified_at, s.expires_at FROM sessions s JOIN accounts a ON a.id = s.account_id
                           WHERE s.token_hash = ? AND s.expires_at > ? AND a.status = 'active'`, [h, Date.now()]);
      if (a) {
        req.user = { id: a.id, name: a.name, email: a.email, phone: a.phone, role: a.role, verified: !!a.email_verified_at };
        req.csrf = csrfFor(h);
        if (a.expires_at - Date.now() < SESSION_MS - 3600 * 1000) await q('UPDATE sessions SET expires_at = ? WHERE token_hash = ?', [Date.now() + SESSION_MS, h]);
      }
    }
    next();
  } catch (e) { next(e); }
}
export const requireAuth = (req, res, next) => (req.user ? next() : res.redirect('/tools/login'));
export const requireAdmin = (req, res, next) => (req.user?.role === 'admin' ? next() : res.status(403).send('Admins only.'));

// Every state-changing request from a logged-in user must carry the session's CSRF token.
const OWN_TOKEN = new Set(['/signup', '/login', '/forgot', '/reset']); // these forms carry their own signed form token (_ft)
export function csrfCheck(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || !req.user || OWN_TOKEN.has(req.path)) return next();
  const sent = req.headers['x-csrf-token'] || req.body?._csrf || '';
  if (!safeEq(sent, req.csrf)) return res.status(403).send('Your session expired. Go back, refresh the page and try again.');
  next();
}

// ---------- Email links (verify / reset) ----------
export async function createEmailToken(accountId, purpose) {
  const token = randomToken();
  await q('INSERT INTO email_tokens (token_hash, account_id, purpose, expires_at) VALUES (?, ?, ?, ?)', [sha(token), accountId, purpose, Date.now() + TOKEN_MS[purpose]]);
  return token;
}
/** Looks at a token without using it up. Returns the account id or null. */
export async function peekEmailToken(token, purpose) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ''))) return null;
  const r = await one('SELECT account_id FROM email_tokens WHERE token_hash = ? AND purpose = ? AND expires_at > ? AND used_at IS NULL', [sha(token), purpose, Date.now()]);
  return r ? r.account_id : null;
}
/** Uses a token up (reset links work once). Safe against two clicks at the same time. */
export async function useEmailToken(token, purpose) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ''))) return null;
  const h = sha(token);
  const r = await q('UPDATE email_tokens SET used_at = UTC_TIMESTAMP() WHERE token_hash = ? AND purpose = ? AND expires_at > ? AND used_at IS NULL', [h, purpose, Date.now()]);
  if (!r.affectedRows) return null;
  return (await one('SELECT account_id FROM email_tokens WHERE token_hash = ?', [h]))?.account_id ?? null;
}

export { audit };
