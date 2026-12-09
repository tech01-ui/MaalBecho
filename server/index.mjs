// Maalbecho blog server: public blog pages (from SQLite) + admin panel. Run behind nginx.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import { ROOT, PORT, HOST, UPLOAD_DIR, DATA_DIR } from './config.mjs';
import { db, posts, users, redirects, sessions, backupTo, todayIST } from './db.mjs';
import * as A from './auth.mjs';
import * as R from './render.mjs';
import * as V from './views.mjs';
import { saveUpload, MAX_BYTES } from './images.mjs';
import { slugify, plainText } from '../build/lib/content.mjs';
import { sanitizeBody, sanitizeBlock, sanitizeRich, wrapBlock, wrapFull, BlockError } from '../build/lib/htmlblock.mjs';
import { normalizeSections, compileSections, compileStored, emptyNotes } from '../build/lib/sections.mjs';
import { marked } from 'marked';
import * as T from '../build/templates.mjs';
const { esc } = T;
import { seedIfEmpty } from './seed.mjs';

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  if (req.path.startsWith('/admin')) {
    res.set({
      'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'",
    });
  }
  next();
});

// ---------- Static: uploads (nginx normally serves these directly) ----------
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '365d', immutable: true, index: false, dotfiles: 'ignore' }));

// Local development only: nginx serves /assets/ in production, so the draft preview and HTML-block preview get the site CSS.
if (process.env.NODE_ENV !== 'production') app.use('/assets', express.static(path.join(ROOT, 'assets'), { index: false, dotfiles: 'ignore' }));

// ---------- Public blog ----------
function send(req, res, body, type = 'text/html; charset=utf-8', status = 200) {
  if (status === 200) {
    const tag = R.etag(body);
    res.set({ ETag: tag, 'Cache-Control': 'public, max-age=300' });
    if (req.headers['if-none-match'] === tag) return res.status(304).end();
  } else res.set('Cache-Control', 'no-store');
  res.status(status).type(type).send(body);
}
const notFound = async (req, res) => send(req, res, await R.renderNotFound(), 'text/html; charset=utf-8', 404);

app.use('/blog', (req, res, next) => {
  // Canonical URLs end with a slash (feed.xml excepted).
  const p = req.originalUrl.split('?')[0];
  if (!p.endsWith('/') && !p.endsWith('.xml')) return res.redirect(301, p + '/' + (req.originalUrl.includes('?') ? '?' + req.originalUrl.split('?')[1] : ''));
  next();
});
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get('/blog/', wrap(async (req, res) => send(req, res, await R.renderIndex(1))));
app.get('/blog/page/:n/', wrap(async (req, res) => {
  const n = parseInt(req.params.n, 10);
  if (n === 1) return res.redirect(301, '/blog/');
  const html = Number.isInteger(n) ? await R.renderIndex(n) : null;
  return html ? send(req, res, html) : notFound(req, res);
}));
app.get('/blog/tag/:slug/', wrap(async (req, res) => { const h = await R.renderTag(req.params.slug); return h ? send(req, res, h) : notFound(req, res); }));
app.get('/blog/feed.xml', wrap(async (req, res) => send(req, res, await R.renderFeed(), 'application/rss+xml; charset=utf-8')));
app.get('/sitemap.xml', wrap(async (req, res) => send(req, res, await R.renderSitemap(), 'application/xml; charset=utf-8')));
app.get('/blog/:slug/', wrap(async (req, res) => {
  const slug = req.params.slug;
  const html = await R.renderPost(slug);
  if (html) return send(req, res, html);
  const to = redirects.target(slug);
  return to ? res.redirect(301, `/blog/${to}/`) : notFound(req, res);
}));

// ---------- Admin ----------
const admin = express.Router();
admin.use('/assets/quill', express.static(path.join(ROOT, 'node_modules/quill/dist'), { maxAge: '7d' }));
admin.use('/assets', express.static(path.join(ROOT, 'server/public'), { maxAge: '1h' }));
admin.use(express.urlencoded({ extended: false, limit: '3mb' }));
admin.use(A.loadSession);
admin.use(A.csrfCheck);

const ip = req => req.ip || req.socket.remoteAddress || 'unknown';

admin.get('/login', (req, res) => (req.user ? res.redirect('/admin/') : res.send(V.login({ token: A.loginToken() }))));
admin.post('/login', (req, res) => {
  const fail = msg => res.status(401).send(V.login({ error: msg, token: A.loginToken() }));
  if (!A.loginTokenOk(req.body._lt)) return fail('The page expired. Please try again.');
  if (A.tooManyLogins(ip(req))) return res.status(429).send(V.login({ error: 'Too many attempts. Try again in 15 minutes.', token: A.loginToken() }));
  const u = A.login(req.body.email, req.body.password);
  if (!u) { A.noteLoginFail(ip(req)); return fail('Wrong email or password.'); }
  A.clearLoginFails(ip(req));
  A.startSession(res, u.id);
  res.redirect('/admin/');
});
admin.post('/logout', A.requireAuth, (req, res) => { A.endSession(req, res); res.redirect('/admin/login'); });

admin.use(A.requireAuth);

const MSG = { saved: 'Saved.', published: 'Published. It is live on the blog.', created: 'Draft saved.', deleted: 'Post deleted.' };
const flashOf = req => (MSG[req.query.m] ? { text: MSG[req.query.m] } : null);

admin.get('/', (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80), status = String(req.query.status || '');
  res.send(V.postsList({ rows: posts.list({ q, status }), q, status, user: req.user, csrf: req.csrf, msg: flashOf(req) }));
});

// ----- Post form parsing / validation -----
const RESERVED = new Set(['page', 'tag', 'feed', 'feed-xml', 'admin']);
const COVER_RE = /^\/uploads\/\d{4}\/[a-f0-9]{12}-\d+\.webp$/;
function parsePost(b, id = 0) {
  const s = (v, n) => String(v ?? '').trim().slice(0, n);
  const title = s(b.title, 120);
  const tags = [...new Set(s(b.tags, 300).split(',').map(t => t.trim().slice(0, 30)).filter(Boolean))].slice(0, 5);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.published_at || '') && !isNaN(new Date(b.published_at)) ? b.published_at : todayIST();
  const cover = COVER_RE.test(b.cover_path || '') ? b.cover_path : '';
  const hero_path = COVER_RE.test(b.hero_path || '') ? b.hero_path : '';
  const show_lead = [].concat(b.show_lead ?? '1').includes('1') ? 1 : 0; // checkbox sends 0 (hidden field) and 1 (when ticked)
  // Quill turns every space into &nbsp; which stops lines wrapping, so they become normal spaces.
  // HTML blocks (<!--hb-->…<!--/hb-->) are sanitised one by one; if a limit is hit the post is not saved and the writer sees why.
  // HTML code mode: the whole article is HTML with inline CSS. It is sanitised in one go and stored wrapped in .html-full.
  // Page builder ('sections'): the section list is saved as JSON and compiled to HTML here, so the stored article always matches the form values.
  const builder = b.body_mode === 'sections';
  const body_mode = b.body_mode === 'html' || builder ? 'html' : 'visual';
  const cta_mode = ['auto', 'show', 'hide'].includes(b.cta_mode) ? b.cta_mode : 'auto';
  let body_json = '', sectionErrors = [];
  let rawBody = String(b.body_html ?? '');
  if (builder) {
    const n = normalizeSections(String(b.body_json ?? '').slice(0, 2 * 1024 * 1024));
    sectionErrors = n.errors; body_json = n.sections.length ? JSON.stringify(n.sections) : '';
    rawBody = compileSections(n.sections);
  }
  let body_html, blockError = '';
  const clean = lenient => (body_mode === 'html'
    ? wrapFull(sanitizeRich(rawBody, { lenient }).html)
    : sanitizeBody(rawBody.replace(/&nbsp;/g, ' '), { lenient }));
  try { body_html = clean(false); } catch (e) {
    if (!(e instanceof BlockError)) throw e;
    blockError = e.message;
    body_html = clean(true); // keep what was written so the editor can show it again
  }
  const post = {
    title, slug: slugify(s(b.slug, 80)) || slugify(title), excerpt: s(b.excerpt, 200), body_html, body_mode, body_json, cta_mode, hero_path, show_lead,
    cover_path: cover, cover_alt: s(b.cover_alt, 140), tags, published_at: date,
    status: b.action === 'publish' ? 'published' : 'draft', seo_title: s(b.seo_title, 70), seo_description: s(b.seo_description, 200),
  };
  const errors = [];
  if (blockError) errors.push(blockError);
  errors.push(...sectionErrors);
  if (!title) errors.push('Add a title.');
  if (post.slug.length < 3) errors.push('The URL ending needs at least 3 letters or numbers.');
  else if (RESERVED.has(post.slug)) errors.push(`“${post.slug}” is reserved. Choose a different URL ending.`);
  else if (posts.slugTaken(post.slug, id)) errors.push(`The URL ending “${post.slug}” is already used by another post.`);
  if (post.status === 'published') {
    if (!post.excerpt) errors.push('Add a short summary before publishing.');
    if (plainText(post.body_html).length < 50) errors.push('The article is too short to publish.');
    if (post.cover_path && !post.cover_alt) errors.push('Describe the cover image (needed for SEO and accessibility).');
  }
  return { post, errors };
}
const blank = () => ({ title: '', slug: '', excerpt: '', body_html: '', body_mode: 'visual', body_json: '', cta_mode: 'auto', hero_path: '', show_lead: 1, cover_path: '', cover_alt: '', tags: [], published_at: todayIST(), status: 'draft', seo_title: '', seo_description: '' });

admin.get('/posts/new', (req, res) => res.send(V.editor({ post: blank(), errors: [], user: req.user, csrf: req.csrf, isNew: true })));
admin.post('/posts', (req, res) => {
  const { post, errors } = parsePost(req.body);
  if (errors.length) return res.status(422).send(V.editor({ post: { ...post, status: 'draft' }, errors, user: req.user, csrf: req.csrf, isNew: true }));
  const id = posts.insert({ ...post, author_id: req.user.id, author_name: req.user.name });
  redirects.remove(post.slug);
  R.clearCache();
  res.redirect(`/admin/posts/${id}/edit?m=${post.status === 'published' ? 'published' : 'created'}`);
});
admin.get('/posts/:id/edit', (req, res) => {
  const p = posts.byId(+req.params.id);
  if (!p) return res.status(404).send(V.message('Not found', 'That post does not exist.'));
  res.send(V.editor({ post: p, errors: [], user: req.user, csrf: req.csrf, isNew: false, msg: flashOf(req) }));
});
admin.post('/posts/:id', (req, res) => {
  const id = +req.params.id, old = posts.byId(id);
  if (!old) return res.status(404).send(V.message('Not found', 'That post does not exist.'));
  const { post, errors } = parsePost(req.body, id);
  if (errors.length) return res.status(422).send(V.editor({ post: { ...post, id, status: old.status }, errors, user: req.user, csrf: req.csrf, isNew: false }));
  if (old.status === 'published' && old.slug !== post.slug) redirects.add(old.slug, id); // keep the old link working
  redirects.remove(post.slug);
  posts.update(id, post);
  R.clearCache();
  res.redirect(`/admin/posts/${id}/edit?m=${post.status === 'published' ? 'published' : 'saved'}`);
});
admin.post('/posts/:id/delete', (req, res) => {
  posts.delete(+req.params.id);
  R.clearCache();
  res.redirect('/admin/?m=deleted');
});
admin.get('/preview/:id', wrap(async (req, res) => {
  const p = posts.byId(+req.params.id);
  if (!p) return res.status(404).send(V.message('Not found', 'That post does not exist.'));
  // The preview is the public template (Google Fonts, inline scripts), so it gets a looser policy than the admin screens.
  res.set('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'");
  res.send(await R.renderPreview(p));
}));

// ----- Image upload (cover + inside the article) -----
const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } }).single('image');
admin.post('/upload', (req, res) => {
  up(req, res, async err => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'The image must be under 10 MB.' : 'Upload failed.' });
    try { res.json(await saveUpload(req.file?.buffer)); }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
});

// ----- HTML blocks: check + side-by-side preview -----
const hbHits = new Map(); // user id -> recent request times (simple per-user rate limit)
function hbLimited(req) {
  const now = Date.now(), list = (hbHits.get(req.user.id) || []).filter(t => now - t < 60000);
  list.push(now); hbHits.set(req.user.id, list);
  return list.length > 60;
}
const hbInput = req => String(req.body?.html ?? '').slice(0, 200 * 1024); // hard cap before any parsing; the real limit (20 KB) is enforced by sanitizeBlock

// JSON: the cleaned HTML that would be saved + what was removed. The editor stores the cleaned HTML in the block.
admin.post('/html-check', (req, res) => {
  if (hbLimited(req)) return res.status(429).json({ ok: false, error: 'Too many previews. Wait a minute and try again.' });
  try {
    const { html, removed } = (req.body.mode === 'full' ? sanitizeRich : sanitizeBlock)(hbInput(req));
    if (!html) return res.json({ ok: false, error: 'Nothing to show yet. Type some HTML first.' });
    res.json({ ok: true, html, removed });
  } catch (e) {
    if (e instanceof BlockError) return res.json({ ok: false, error: e.message });
    console.error(e);
    res.json({ ok: false, error: 'Could not check this HTML. Try again.' });
  }
});

// The rendered preview: loaded in a sandboxed iframe (no scripts, no cookies). Same site CSS and article wrapper as the live page.
const cssVersion = () => crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, 'assets/css/site.css'))).digest('hex').slice(0, 8);
const frameMsg = text => `<p style="font:14px Arial,sans-serif;color:#8a3d0a;background:#fff3e8;border:1px solid #f3c9a4;border-radius:8px;padding:12px">${esc(text)}</p>`;
admin.post('/html-frame', (req, res) => {
  res.set({
    'X-Frame-Options': 'SAMEORIGIN',
    'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https: data:; frame-ancestors 'self'; base-uri 'none'",
  });
  let inner;
  if (hbLimited(req)) inner = frameMsg('Too many previews. Wait a minute and try again.');
  else {
    try {
      const full = req.body.mode === 'full';
      const { html } = (full ? sanitizeRich : sanitizeBlock)(hbInput(req));
      inner = html ? (full ? wrapFull(html) : wrapBlock(html)) : frameMsg('Nothing to show yet. Type some HTML first.');
    } catch (e) { inner = frameMsg(e instanceof BlockError ? e.message : 'Could not render this HTML.'); }
  }
  res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,900&display=swap"><link rel="stylesheet" href="/assets/css/site.css?v=${cssVersion()}">
<base target="_blank"></head><body style="padding:20px 18px"><div class="prose">${inner}</div></body></html>`);
});


// ----- Page builder: live preview of the whole post page (unsaved), and a compile check -----
// The editor posts its current form; the post is rendered with the real public template and shown in a sandboxed iframe.
admin.post('/live-preview', wrap(async (req, res) => {
  res.set({
    'X-Frame-Options': 'SAMEORIGIN', 'Cache-Control': 'no-store',
    'Content-Security-Policy': "sandbox allow-popups allow-popups-to-escape-sandbox; default-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com; frame-ancestors 'self'; base-uri 'none'",
  });
  if (hbLimited(req)) return res.type('html').send(frameMsg('Too many previews. Wait a minute and try again.'));
  try {
    const { post } = parsePost({ ...req.body, action: 'draft' });
    const d = todayIST();
    const row = { ...post, id: 0, author_name: req.user.name, updated_at: d, published_at: post.published_at || d, status: 'draft' };
    if (!row.title) row.title = 'Untitled post';
    if (!row.slug || row.slug.length < 3) row.slug = 'preview';
    let html = await R.renderPreview(row, { bar: false }); // the dialog's own toolbar already says this is unsaved
    html = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<a(\s[^>]*?)href="(\/[^"]*|#[^"]*)"/g, '<a$1href="#" data-x="$2"');
    res.type('html').send(html);
  } catch (e) { console.error(e); res.type('html').send(frameMsg('Could not build the preview. Check the article and try again.')); }
}));
admin.post('/sections-check', (req, res) => {
  const n = normalizeSections(String(req.body?.body_json ?? '').slice(0, 2 * 1024 * 1024));
  let html = '';
  try { html = sanitizeRich(compileSections(n.sections)).html; } catch { /* limits are reported on save */ }
  res.json({ ok: !n.errors.length, errors: n.errors, notes: emptyNotes(n.sections), html });
});

// ----- AI writing guide (plain text for pasting into an AI, and a readable page) -----
const GUIDE_FILE = path.join(ROOT, 'server/docs/BLOG-AI-GUIDE.md');
const readGuide = () => { try { return fs.readFileSync(GUIDE_FILE, 'utf8'); } catch { return null; } };
admin.get('/guide.md', (req, res) => {
  const md = readGuide();
  if (md === null) return res.status(404).type('text').send('Guide not found.');
  res.type('text/plain; charset=utf-8').send(md);
});
admin.get('/guide', (req, res) => {
  const md = readGuide();
  res.send(V.guidePage({ html: md === null ? '<p>The guide file is missing on the server.</p>' : marked.parse(md), user: req.user, csrf: req.csrf }));
});

// ----- Users (admin) + account -----
const tempPassword = () => crypto.randomBytes(12).toString('base64url');
admin.get('/users', A.requireAdmin, (req, res) => res.send(V.usersPage({ list: users.all(), user: req.user, csrf: req.csrf })));
admin.post('/users', A.requireAdmin, (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 80), email = String(req.body.email || '').trim().toLowerCase().slice(0, 120);
  const role = req.body.role === 'admin' ? 'admin' : 'writer';
  const page = msg => V.usersPage({ list: users.all(), user: req.user, csrf: req.csrf, msg });
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(422).send(page({ type: 'err', text: 'Enter a name and a valid email.' }));
  if (users.byEmail(email)) return res.status(422).send(page({ type: 'err', text: 'A user with that email already exists.' }));
  const pw = tempPassword();
  users.create({ email, name, role, passwordHash: A.hashPassword(pw) });
  res.send(page({ text: `User created. Temporary password for ${email}: ${pw}  (shown once, share it privately)` }));
});
admin.post('/users/:id/reset', A.requireAdmin, (req, res) => {
  const u = users.byId(+req.params.id);
  if (!u) return res.status(404).send(V.message('Not found', 'No such user.'));
  const pw = tempPassword();
  users.setPassword(u.id, A.hashPassword(pw));
  res.send(V.usersPage({ list: users.all(), user: req.user, csrf: req.csrf, msg: { text: `New temporary password for ${u.email}: ${pw}  (shown once)` } }));
});
admin.post('/users/:id/toggle', A.requireAdmin, (req, res) => {
  const u = users.byId(+req.params.id);
  if (u && u.id !== req.user.id) users.setActive(u.id, !u.active);
  res.redirect('/admin/users');
});
admin.get('/account', (req, res) => res.send(V.accountPage({ user: req.user, csrf: req.csrf })));
admin.post('/account/password', (req, res) => {
  const u = users.byId(req.user.id);
  const errors = [];
  if (!A.verifyPassword(req.body.current, u.password_hash)) errors.push('Your current password is wrong.');
  const prob = A.passwordProblem(req.body.next); if (prob) errors.push(`New password: ${prob}`);
  if (errors.length) return res.status(422).send(V.accountPage({ user: req.user, csrf: req.csrf, errors }));
  users.setPassword(u.id, A.hashPassword(req.body.next));
  A.endSession(req, res);
  res.redirect('/admin/login');
});
admin.get('/backup', A.requireAdmin, wrap(async (req, res) => {
  const file = path.join(DATA_DIR, `tmp-backup-${Date.now()}.sqlite`); // same disk as the database, not /tmp
  await backupTo(file);
  res.download(file, `maalbecho-blog-${todayIST()}.sqlite`, err => {
    fs.rm(file, { force: true }, () => {});
    if (err && !res.headersSent) res.status(500).send(V.message('Backup failed', 'Could not create the backup file. Check free disk space on the server.'));
  });
}));

app.use('/admin', admin);
app.get('/admin', (req, res) => res.redirect('/admin/'));

// ---------- Errors ----------
// Unknown addresses and errors: the site's error page for people, plain text for programs.
const wantsPage = req => req.method === 'GET' && req.accepts(['html', 'json', 'text']) === 'html';
app.use((req, res) => (wantsPage(req) ? notFound(req, res) : res.status(404).type('text').send('Not found')));
app.use((err, req, res, _next) => {
  console.error(err);
  if (res.headersSent) return;
  if (wantsPage(req)) return res.status(500).type('html').send(T.errorPage(500));
  res.status(500).type('text').send('Something went wrong.');
});

seedIfEmpty();

// Page-builder posts keep their sections as JSON; re-create the stored HTML from it so design fixes reach existing posts too (idempotent).
try {
  const stale = db.prepare("SELECT id, body_json, body_html FROM posts WHERE body_json <> ''").all()
    .map(r => ({ id: r.id, html: compileStored(r.body_json), old: r.body_html })).filter(r => r.html && r.html !== r.old);
  const upd = db.prepare('UPDATE posts SET body_html = ? WHERE id = ?');
  for (const r of stale) upd.run(r.html, r.id);
  if (stale.length) { R.clearCache(); console.log(`Rebuilt ${stale.length} page-builder post(s) with the latest section design.`); }
} catch (e) { console.error('Could not rebuild page-builder posts:', e.message); }
setInterval(() => sessions.purge(), 3600 * 1000).unref();
app.listen(PORT, HOST, () => console.log(`Blog server on http://${HOST}:${PORT}  (data: ${DATA_DIR})`));
