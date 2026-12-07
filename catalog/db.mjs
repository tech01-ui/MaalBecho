// SQLite storage for the Digital Catalog. Separate file from the blog (data/catalog.sqlite), same migration style.
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { DATA_DIR } from './config.mjs';

fs.mkdirSync(DATA_DIR, { recursive: true });
export const db = new Database(path.join(DATA_DIR, 'catalog.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

const MIGRATIONS = [
  `CREATE TABLE accounts (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     email TEXT NOT NULL UNIQUE COLLATE NOCASE,
     name TEXT NOT NULL,
     phone TEXT NOT NULL DEFAULT '',
     password_hash TEXT NOT NULL,
     role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','staff')),
     email_verified_at TEXT,
     active INTEGER NOT NULL DEFAULT 1,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   CREATE TABLE sessions (
     token_hash TEXT PRIMARY KEY,
     account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     expires_at INTEGER NOT NULL
   );
   CREATE TABLE tokens (
     hash TEXT PRIMARY KEY,
     account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     kind TEXT NOT NULL CHECK (kind IN ('verify','reset')),
     expires_at INTEGER NOT NULL,
     used_at INTEGER
   );
   CREATE TABLE companies (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     account_id INTEGER NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     slug TEXT NOT NULL UNIQUE,
     category TEXT NOT NULL DEFAULT 'other',
     city TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','live','stopped')),
     stop_reason TEXT NOT NULL DEFAULT '',
     flagged INTEGER NOT NULL DEFAULT 0,
     setup_done INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   CREATE TABLE pages (
     company_id INTEGER PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
     draft_json TEXT NOT NULL,
     draft_rev INTEGER NOT NULL DEFAULT 1,
     live_json TEXT,
     live_rev INTEGER NOT NULL DEFAULT 0,
     draft_saved_at TEXT NOT NULL DEFAULT (datetime('now')),
     deployed_at TEXT
   );
   CREATE TABLE slug_redirects (
     old_slug TEXT PRIMARY KEY,
     company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE
   );
   CREATE TABLE leads (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     phone TEXT NOT NULL DEFAULT '',
     email TEXT NOT NULL DEFAULT '',
     message TEXT NOT NULL DEFAULT '',
     product_id TEXT NOT NULL DEFAULT '',
     product_name TEXT NOT NULL DEFAULT '',
     kind TEXT NOT NULL DEFAULT 'form' CHECK (kind IN ('form','enquire','brochure')),
     src TEXT NOT NULL DEFAULT 'direct',
     utm_json TEXT NOT NULL DEFAULT '{}',
     status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','won','lost')),
     ip_hash TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   CREATE INDEX leads_company ON leads(company_id, created_at DESC);
   CREATE TABLE uploads (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     path_prefix TEXT NOT NULL,
     bytes INTEGER NOT NULL,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     UNIQUE (company_id, path_prefix)
   );
   CREATE TABLE stats_daily (
     company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     day TEXT NOT NULL,
     src TEXT NOT NULL,
     views INTEGER NOT NULL DEFAULT 0,
     wa_clicks INTEGER NOT NULL DEFAULT 0,
     call_clicks INTEGER NOT NULL DEFAULT 0,
     enquire_clicks INTEGER NOT NULL DEFAULT 0,
     leads INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (company_id, day, src)
   );
   CREATE TABLE reports (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     reason TEXT NOT NULL,
     message TEXT NOT NULL DEFAULT '',
     reporter_email TEXT NOT NULL DEFAULT '',
     ip_hash TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   CREATE TABLE outbox (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     to_addr TEXT NOT NULL,
     subject TEXT NOT NULL,
     text TEXT NOT NULL,
     html TEXT NOT NULL DEFAULT '',
     reply_to TEXT NOT NULL DEFAULT '',
     attempts INTEGER NOT NULL DEFAULT 0,
     next_try_at INTEGER NOT NULL DEFAULT 0,
     sent_at INTEGER,
     last_error TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   CREATE TABLE audit_log (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     actor_id INTEGER,
     action TEXT NOT NULL,
     company_id INTEGER,
     detail_json TEXT NOT NULL DEFAULT '{}',
     at TEXT NOT NULL DEFAULT (datetime('now'))
   );`,
];
const current = db.pragma('user_version', { simple: true });
for (let v = current; v < MIGRATIONS.length; v++) {
  db.exec('BEGIN');
  try { db.exec(MIGRATIONS[v]); db.pragma(`user_version = ${v + 1}`); db.exec('COMMIT'); }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

// India date (YYYY-MM-DD), for daily stats and limits.
export const todayIST = (offsetDays = 0) => new Date(Date.now() + 5.5 * 3600 * 1000 + offsetDays * 86400000).toISOString().slice(0, 10);
const tx = fn => db.transaction(fn);

// ---------- Accounts ----------
export const accounts = {
  byId: id => db.prepare('SELECT * FROM accounts WHERE id = ?').get(id),
  byEmail: email => db.prepare('SELECT * FROM accounts WHERE email = ?').get(String(email || '').trim()),
  byPhone: phone => (phone ? db.prepare('SELECT * FROM accounts WHERE phone = ?').get(String(phone).trim()) : undefined),
  // Sign-up does not send any code or link: an account is usable at once, so every account counts as confirmed.
  create: ({ email, name, phone = '', passwordHash, role = 'owner', verified = true }) =>
    Number(db.prepare(`INSERT INTO accounts (email, name, phone, password_hash, role, email_verified_at) VALUES (?, ?, ?, ?, ?, ${verified ? "datetime('now')" : 'NULL'})`)
      .run(email.trim().toLowerCase(), name.trim(), phone, passwordHash, role).lastInsertRowid),
  setPassword: (id, hash) => { db.prepare('UPDATE accounts SET password_hash = ? WHERE id = ?').run(hash, id); db.prepare('DELETE FROM sessions WHERE account_id = ?').run(id); },
  setName: (id, name) => db.prepare('UPDATE accounts SET name = ? WHERE id = ?').run(String(name).trim(), id),
  setVerified: id => db.prepare("UPDATE accounts SET email_verified_at = COALESCE(email_verified_at, datetime('now')) WHERE id = ?").run(id),
  setActive: (id, on) => { db.prepare('UPDATE accounts SET active = ? WHERE id = ?').run(on ? 1 : 0, id); if (!on) db.prepare('DELETE FROM sessions WHERE account_id = ?').run(id); },
  delete: id => db.prepare('DELETE FROM accounts WHERE id = ?').run(id),
  staff: () => db.prepare("SELECT id, email, name, active FROM accounts WHERE role = 'staff' ORDER BY id").all(),
};

// ---------- Sessions ----------
export const sessions = {
  create: (hash, accountId, exp) => db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(hash, accountId, exp),
  get: hash => db.prepare(`SELECT s.token_hash, s.expires_at, a.* FROM sessions s JOIN accounts a ON a.id = s.account_id
                           WHERE s.token_hash = ? AND s.expires_at > ? AND a.active = 1`).get(hash, Date.now()),
  touch: (hash, exp) => db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(exp, hash),
  delete: hash => db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash),
  purge: () => db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now()),
};

// ---------- One-time tokens (email check, password reset) ----------
export const tokens = {
  create: (hash, accountId, kind, ttlMs) => {
    db.prepare('DELETE FROM tokens WHERE account_id = ? AND kind = ? AND used_at IS NULL').run(accountId, kind); // only the newest link works
    db.prepare('INSERT INTO tokens (hash, account_id, kind, expires_at) VALUES (?, ?, ?, ?)').run(hash, accountId, kind, Date.now() + ttlMs);
  },
  // Returns the account id and marks the token used, or null if unknown, used or expired.
  consume: (hash, kind) => tx(() => {
    const t = db.prepare('SELECT * FROM tokens WHERE hash = ? AND kind = ?').get(hash, kind);
    if (!t || t.used_at || t.expires_at < Date.now()) return null;
    db.prepare('UPDATE tokens SET used_at = ? WHERE hash = ?').run(Date.now(), hash);
    return t.account_id;
  })(),
  peek: (hash, kind) => { const t = db.prepare('SELECT * FROM tokens WHERE hash = ? AND kind = ?').get(hash, kind); return t && !t.used_at && t.expires_at >= Date.now() ? t.account_id : null; },
  purge: () => db.prepare('DELETE FROM tokens WHERE expires_at < ?').run(Date.now() - 7 * 86400000),
};

// ---------- Companies + pages ----------
export const companies = {
  byId: id => db.prepare('SELECT * FROM companies WHERE id = ?').get(id),
  byAccount: accountId => db.prepare('SELECT * FROM companies WHERE account_id = ?').get(accountId),
  bySlug: slug => db.prepare('SELECT * FROM companies WHERE slug = ?').get(slug),
  slugTaken: (slug, exceptId = 0) => !!db.prepare('SELECT 1 FROM companies WHERE slug = ? AND id != ?').get(slug, exceptId)
    || !!db.prepare('SELECT 1 FROM slug_redirects WHERE old_slug = ? AND company_id != ?').get(slug, exceptId),
  create: ({ accountId, name, slug, category, city, flagged, pageJson }) => tx(() => {
    const id = Number(db.prepare('INSERT INTO companies (account_id, name, slug, category, city, flagged) VALUES (?, ?, ?, ?, ?, ?)')
      .run(accountId, name, slug, category, city, flagged ? 1 : 0).lastInsertRowid);
    db.prepare('INSERT INTO pages (company_id, draft_json) VALUES (?, ?)').run(id, pageJson(id));
    return id;
  })(),
  update: (id, f) => {
    const keys = Object.keys(f).filter(k => ['name', 'category', 'city', 'setup_done', 'flagged'].includes(k));
    if (!keys.length) return;
    db.prepare(`UPDATE companies SET ${keys.map(k => `${k} = @${k}`).join(', ')}, updated_at = datetime('now') WHERE id = @id`).run({ ...f, id });
  },
  setStatus: (id, status, reason = '') => db.prepare("UPDATE companies SET status = ?, stop_reason = ?, updated_at = datetime('now') WHERE id = ?").run(status, reason, id),
  // Rename: the old address keeps working (301) once the page has been live.
  setSlug: (id, slug, keepOld) => tx(() => {
    const old = db.prepare('SELECT slug FROM companies WHERE id = ?').get(id).slug;
    db.prepare('DELETE FROM slug_redirects WHERE old_slug = ?').run(slug);
    db.prepare("UPDATE companies SET slug = ?, updated_at = datetime('now') WHERE id = ?").run(slug, id);
    if (keepOld && old !== slug) db.prepare('INSERT OR REPLACE INTO slug_redirects VALUES (?, ?)').run(old, id);
    return old;
  })(),
  redirectTarget: oldSlug => db.prepare(`SELECT c.slug FROM slug_redirects r JOIN companies c ON c.id = r.company_id WHERE r.old_slug = ? AND c.status = 'live'`).get(oldSlug)?.slug,
  live: () => db.prepare(`SELECT c.slug, p.deployed_at FROM companies c JOIN pages p ON p.company_id = c.id WHERE c.status = 'live' ORDER BY p.deployed_at DESC`).all(),
  delete: id => db.prepare('DELETE FROM companies WHERE id = ?').run(id),
  adminList: ({ q = '', status = '', flagged = false, recent = false } = {}) => {
    const w = [], a = [];
    if (q) { w.push('(c.name LIKE ? OR c.slug LIKE ? OR a.email LIKE ?)'); a.push(`%${q}%`, `%${q}%`, `%${q}%`); }
    if (['draft', 'live', 'stopped'].includes(status)) { w.push('c.status = ?'); a.push(status); }
    if (flagged) w.push('c.flagged = 1');
    if (recent) w.push("c.created_at >= datetime('now', '-7 days')");
    return db.prepare(`SELECT c.*, a.email, a.name AS owner_name, a.active, a.email_verified_at,
        (SELECT COUNT(*) FROM leads l WHERE l.company_id = c.id) AS lead_count,
        (SELECT COUNT(*) FROM reports r WHERE r.company_id = c.id AND r.status = 'open') AS open_reports
      FROM companies c JOIN accounts a ON a.id = c.account_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY c.created_at DESC LIMIT 500`).all(...a);
  },
};

export const pages = {
  get: companyId => db.prepare('SELECT * FROM pages WHERE company_id = ?').get(companyId),
  // Optimistic save: only succeeds when the browser edited the newest draft. Returns the new rev, or null on conflict.
  saveDraft: (companyId, json, baseRev) => {
    const r = db.prepare("UPDATE pages SET draft_json = ?, draft_rev = draft_rev + 1, draft_saved_at = datetime('now') WHERE company_id = ? AND draft_rev = ?").run(json, companyId, baseRev);
    return r.changes ? baseRev + 1 : null;
  },
  forceDraft: (companyId, json) => db.prepare("UPDATE pages SET draft_json = ?, draft_rev = draft_rev + 1, draft_saved_at = datetime('now') WHERE company_id = ?").run(json, companyId),
  deploy: companyId => tx(() => {
    db.prepare("UPDATE pages SET live_json = draft_json, live_rev = live_rev + 1, deployed_at = datetime('now') WHERE company_id = ?").run(companyId);
    db.prepare("UPDATE companies SET status = 'live', updated_at = datetime('now') WHERE id = ? AND status != 'stopped'").run(companyId);
  })(),
  revertToLive: companyId => db.prepare("UPDATE pages SET draft_json = live_json, draft_rev = draft_rev + 1, draft_saved_at = datetime('now') WHERE company_id = ? AND live_json IS NOT NULL").run(companyId).changes > 0,
};

// ---------- Leads ----------
export const LEAD_STATUSES = ['new', 'contacted', 'won', 'lost'];
export const leads = {
  insert: l => Number(db.prepare(`INSERT INTO leads (company_id, name, phone, email, message, product_id, product_name, kind, src, utm_json, ip_hash)
    VALUES (@company_id, @name, @phone, @email, @message, @product_id, @product_name, @kind, @src, @utm_json, @ip_hash)`).run(l).lastInsertRowid),
  list: (companyId, status = '') => (LEAD_STATUSES.includes(status)
    ? db.prepare('SELECT * FROM leads WHERE company_id = ? AND status = ? ORDER BY created_at DESC, id DESC').all(companyId, status)
    : db.prepare('SELECT * FROM leads WHERE company_id = ? ORDER BY created_at DESC, id DESC').all(companyId)),
  recent: (companyId, n = 5) => db.prepare('SELECT * FROM leads WHERE company_id = ? ORDER BY created_at DESC, id DESC LIMIT ?').all(companyId, n),
  // company_id in the WHERE: a company can only ever change its own leads.
  setStatus: (companyId, id, status) => db.prepare('UPDATE leads SET status = ? WHERE id = ? AND company_id = ?').run(status, id, companyId).changes > 0,
  countToday: companyId => db.prepare("SELECT COUNT(*) n FROM leads WHERE company_id = ? AND created_at >= datetime('now', '-1 day')").get(companyId).n,
  counts: companyId => Object.fromEntries(db.prepare('SELECT status, COUNT(*) n FROM leads WHERE company_id = ? GROUP BY status').all(companyId).map(r => [r.status, r.n])),
};

// ---------- Uploads ----------
export const uploads = {
  usage: companyId => db.prepare('SELECT COUNT(*) files, COALESCE(SUM(bytes), 0) bytes FROM uploads WHERE company_id = ?').get(companyId),
  add: (companyId, prefix, bytes) => db.prepare('INSERT OR IGNORE INTO uploads (company_id, path_prefix, bytes) VALUES (?, ?, ?)').run(companyId, prefix, bytes),
};

// ---------- Stats ----------
const STAT_COLS = { view: 'views', wa: 'wa_clicks', call: 'call_clicks', enquire: 'enquire_clicks', lead: 'leads' };
export const stats = {
  bump: (companyId, kind, src) => {
    const col = STAT_COLS[kind]; if (!col) return;
    db.prepare(`INSERT INTO stats_daily (company_id, day, src, ${col}) VALUES (?, ?, ?, 1)
                ON CONFLICT (company_id, day, src) DO UPDATE SET ${col} = ${col} + 1`).run(companyId, todayIST(), src);
  },
  totals: (companyId, days) => db.prepare(`SELECT COALESCE(SUM(views),0) views, COALESCE(SUM(wa_clicks),0) wa, COALESCE(SUM(call_clicks),0) calls,
      COALESCE(SUM(enquire_clicks),0) enquire, COALESCE(SUM(leads),0) leads FROM stats_daily WHERE company_id = ? AND day > ?`).get(companyId, todayIST(-days)),
  bySource: (companyId, days) => db.prepare(`SELECT src, SUM(views) views, SUM(wa_clicks) wa, SUM(call_clicks) calls, SUM(enquire_clicks) enquire, SUM(leads) leads
      FROM stats_daily WHERE company_id = ? AND day > ? GROUP BY src ORDER BY views DESC`).all(companyId, todayIST(-days)),
  byDay: (companyId, days) => db.prepare(`SELECT day, SUM(views) views, SUM(wa_clicks + call_clicks + enquire_clicks) clicks, SUM(leads) leads
      FROM stats_daily WHERE company_id = ? AND day > ? GROUP BY day ORDER BY day DESC`).all(companyId, todayIST(-days)),
};

// ---------- Reports ----------
export const reports = {
  add: r => db.prepare('INSERT INTO reports (company_id, reason, message, reporter_email, ip_hash) VALUES (@company_id, @reason, @message, @reporter_email, @ip_hash)').run(r),
  open: () => db.prepare(`SELECT r.*, c.name company_name, c.slug FROM reports r JOIN companies c ON c.id = r.company_id WHERE r.status = 'open' ORDER BY r.created_at DESC`).all(),
  forCompany: id => db.prepare('SELECT * FROM reports WHERE company_id = ? ORDER BY created_at DESC').all(id),
  close: id => db.prepare("UPDATE reports SET status = 'closed' WHERE id = ?").run(id),
};

// ---------- Outbox ----------
export const outbox = {
  add: ({ to, subject, text, html = '', replyTo = '' }) => db.prepare('INSERT INTO outbox (to_addr, subject, text, html, reply_to) VALUES (?, ?, ?, ?, ?)').run(to, subject, text, html, replyTo),
  due: (n = 20) => db.prepare('SELECT * FROM outbox WHERE sent_at IS NULL AND attempts < 8 AND next_try_at <= ? ORDER BY id LIMIT ?').all(Date.now(), n),
  sent: id => db.prepare('UPDATE outbox SET sent_at = ?, attempts = attempts + 1 WHERE id = ?').run(Date.now(), id),
  failed: (id, err, attempts) => db.prepare('UPDATE outbox SET attempts = attempts + 1, last_error = ?, next_try_at = ? WHERE id = ?')
    .run(String(err).slice(0, 500), Date.now() + Math.min(6 * 3600, 60 * 2 ** attempts) * 1000, id),
  latestTo: to => db.prepare('SELECT * FROM outbox WHERE to_addr = ? ORDER BY id DESC LIMIT 1').get(to),
  failedCount: () => db.prepare('SELECT COUNT(*) n FROM outbox WHERE sent_at IS NULL AND attempts >= 8').get().n,
};

// ---------- Audit ----------
export const audit = {
  log: (actorId, action, companyId = null, detail = {}) => db.prepare('INSERT INTO audit_log (actor_id, action, company_id, detail_json) VALUES (?, ?, ?, ?)').run(actorId, action, companyId, JSON.stringify(detail)),
  recent: (n = 200) => db.prepare(`SELECT l.*, a.email actor_email, c.name company_name FROM audit_log l LEFT JOIN accounts a ON a.id = l.actor_id
    LEFT JOIN companies c ON c.id = l.company_id ORDER BY l.id DESC LIMIT ?`).all(n),
};

export async function backupTo(file) { await db.backup(file); }
