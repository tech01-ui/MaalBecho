// SQLite storage for the blog: users, sessions, posts, slug redirects.
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { DATA_DIR } from './config.mjs';

fs.mkdirSync(DATA_DIR, { recursive: true });
export const db = new Database(path.join(DATA_DIR, 'blog.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

// Simple versioned migrations (PRAGMA user_version).
const MIGRATIONS = [
  `CREATE TABLE users (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     email TEXT NOT NULL UNIQUE COLLATE NOCASE,
     name TEXT NOT NULL,
     password_hash TEXT NOT NULL,
     role TEXT NOT NULL DEFAULT 'writer' CHECK (role IN ('admin','writer')),
     active INTEGER NOT NULL DEFAULT 1,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   );
   CREATE TABLE sessions (
     token_hash TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     expires_at INTEGER NOT NULL
   );
   CREATE TABLE posts (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     slug TEXT NOT NULL UNIQUE,
     title TEXT NOT NULL,
     excerpt TEXT NOT NULL DEFAULT '',
     body_html TEXT NOT NULL DEFAULT '',
     cover_path TEXT NOT NULL DEFAULT '',
     cover_alt TEXT NOT NULL DEFAULT '',
     tags TEXT NOT NULL DEFAULT '[]',
     author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
     author_name TEXT NOT NULL DEFAULT 'Maalbecho Team',
     status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
     published_at TEXT NOT NULL,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL DEFAULT (datetime('now')),
     seo_title TEXT NOT NULL DEFAULT '',
     seo_description TEXT NOT NULL DEFAULT ''
   );
   CREATE INDEX posts_status_date ON posts(status, published_at DESC);
   CREATE TABLE redirects (
     old_slug TEXT PRIMARY KEY,
     post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE
   );`,
  // 2: posts can be written in the visual editor ('visual') or as whole-article HTML code ('html')
  `ALTER TABLE posts ADD COLUMN body_mode TEXT NOT NULL DEFAULT 'visual' CHECK (body_mode IN ('visual','html'));`,
  // 3: page builder posts keep their section list as JSON (body_html stays the compiled, sanitised result)
  `ALTER TABLE posts ADD COLUMN body_json TEXT NOT NULL DEFAULT '';`,
  // 4: standard banner at the end of a post: 'auto' (hidden when the post has its own CTA section), 'show' or 'hide'
  `ALTER TABLE posts ADD COLUMN cta_mode TEXT NOT NULL DEFAULT 'auto' CHECK (cta_mode IN ('auto','show','hide'));`,
  // 5: optional picture behind the title (hero) of a post
  `ALTER TABLE posts ADD COLUMN hero_path TEXT NOT NULL DEFAULT '';`,
  // 6: show the summary line under the title on the post page (1) or hide it (0); the summary is still used for the blog list and SEO
  `ALTER TABLE posts ADD COLUMN show_lead INTEGER NOT NULL DEFAULT 1 CHECK (show_lead IN (0,1));`,
];
const current = db.pragma('user_version', { simple: true });
for (let v = current; v < MIGRATIONS.length; v++) {
  db.exec('BEGIN');
  try { db.exec(MIGRATIONS[v]); db.pragma(`user_version = ${v + 1}`); db.exec('COMMIT'); }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

// India date (YYYY-MM-DD): used to decide whether a post's publish date has arrived.
export const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

// ---------- Users ----------
export const users = {
  count: () => db.prepare('SELECT COUNT(*) n FROM users').get().n,
  byId: id => db.prepare('SELECT * FROM users WHERE id = ?').get(id),
  byEmail: email => db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim()),
  all: () => db.prepare('SELECT id, email, name, role, active, created_at FROM users ORDER BY created_at').all(),
  create: ({ email, name, passwordHash, role }) =>
    db.prepare('INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)').run(email.trim(), name.trim(), passwordHash, role).lastInsertRowid,
  setPassword: (id, hash) => { db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id); db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id); },
  setActive: (id, active) => { db.prepare('UPDATE users SET active = ? WHERE id = ?').run(active ? 1 : 0, id); if (!active) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id); },
  activeAdmins: () => db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'admin' AND active = 1").get().n,
};

// ---------- Sessions ----------
export const sessions = {
  create: (tokenHash, userId, expiresAt) => db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(tokenHash, userId, expiresAt),
  get: tokenHash => db.prepare(`SELECT s.token_hash, s.expires_at, u.* FROM sessions s JOIN users u ON u.id = s.user_id
                                WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`).get(tokenHash, Date.now()),
  touch: (tokenHash, expiresAt) => db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(expiresAt, tokenHash),
  delete: tokenHash => db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash),
  purge: () => db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now()),
};

// ---------- Posts ----------
const hydrate = r => r && { ...r, tags: JSON.parse(r.tags || '[]') };
const publishedWhere = "status = 'published' AND published_at <= ?";
export const posts = {
  byId: id => hydrate(db.prepare('SELECT * FROM posts WHERE id = ?').get(id)),
  bySlug: slug => hydrate(db.prepare('SELECT * FROM posts WHERE slug = ?').get(slug)),
  publishedBySlug: slug => hydrate(db.prepare(`SELECT * FROM posts WHERE slug = ? AND ${publishedWhere}`).get(slug, todayIST())),
  published: () => db.prepare(`SELECT * FROM posts WHERE ${publishedWhere} ORDER BY published_at DESC, id DESC`).all(todayIST()).map(hydrate),
  count: () => db.prepare('SELECT COUNT(*) n FROM posts').get().n,
  list: ({ q = '', status = '' } = {}) => {
    const w = [], a = [];
    if (q) { w.push('(title LIKE ? OR slug LIKE ?)'); a.push(`%${q}%`, `%${q}%`); }
    if (status === 'draft' || status === 'published') { w.push('status = ?'); a.push(status); }
    return db.prepare(`SELECT id, slug, title, status, published_at, updated_at, author_name FROM posts
                       ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY updated_at DESC, id DESC`).all(...a);
  },
  insert: p => db.prepare(`INSERT INTO posts (slug, title, excerpt, body_html, body_mode, body_json, cta_mode, hero_path, show_lead, cover_path, cover_alt, tags, author_id, author_name, status, published_at, seo_title, seo_description)
    VALUES (@slug, @title, @excerpt, @body_html, @body_mode, @body_json, @cta_mode, @hero_path, @show_lead, @cover_path, @cover_alt, @tags, @author_id, @author_name, @status, @published_at, @seo_title, @seo_description)`)
    .run({ body_mode: 'visual', body_json: '', cta_mode: 'auto', hero_path: '', show_lead: 1, ...p, tags: JSON.stringify(p.tags || []) }).lastInsertRowid,
  update: (id, p) => db.prepare(`UPDATE posts SET slug=@slug, title=@title, excerpt=@excerpt, body_html=@body_html, body_mode=@body_mode, body_json=@body_json, cta_mode=@cta_mode, hero_path=@hero_path, show_lead=@show_lead, cover_path=@cover_path, cover_alt=@cover_alt,
    tags=@tags, status=@status, published_at=@published_at, seo_title=@seo_title, seo_description=@seo_description, updated_at=datetime('now') WHERE id=@id`)
    .run({ body_mode: 'visual', body_json: '', cta_mode: 'auto', hero_path: '', show_lead: 1, ...p, id, tags: JSON.stringify(p.tags || []) }),
  delete: id => db.prepare('DELETE FROM posts WHERE id = ?').run(id),
  slugTaken: (slug, exceptId = 0) => !!db.prepare('SELECT 1 FROM posts WHERE slug = ? AND id != ?').get(slug, exceptId)
    || !!db.prepare('SELECT 1 FROM redirects WHERE old_slug = ? AND post_id != ?').get(slug, exceptId),
};
export const redirects = {
  add: (oldSlug, postId) => db.prepare('INSERT OR REPLACE INTO redirects VALUES (?, ?)').run(oldSlug, postId),
  remove: slug => db.prepare('DELETE FROM redirects WHERE old_slug = ?').run(slug),
  target: oldSlug => db.prepare(`SELECT p.slug FROM redirects r JOIN posts p ON p.id = r.post_id WHERE r.old_slug = ? AND p.${publishedWhere}`).get(oldSlug, todayIST())?.slug,
};

export async function backupTo(file) { await db.backup(file); }
