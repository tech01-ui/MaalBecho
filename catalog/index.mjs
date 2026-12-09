// Digital Catalog service: sign up, log in and the company page tool at /tools/. Public pages come at /company/ (next step).
// Run behind nginx on its own port (see deploy/SETUP-CATALOG.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { ROOT, PORT, HOST, UPLOAD_DIR, PRODUCTION, DATA_DIR, SITE_URL, LEADS_BCC, SUPPORT_EMAIL } from './config.mjs';
import { connect, migrate, one, q, audit } from './db.mjs';
import * as A from './auth.mjs';
import * as S from './security.mjs';
import { slugFromName, slugProblem, freeSlug } from './slug.mjs';
import * as V from './views.mjs';
import * as M from './mail.mjs';
import { validateSignup, normalizeEmail, isEmail, normalizePhone, isPhone, CATEGORIES } from './validate.mjs';
import { cleanText } from '../build/lib/sections.mjs';
import * as P from './pages.mjs';
import { normalizeDoc, buildDoc, checklist } from './sections.mjs';
import { renderPage } from './render.mjs';
import { renderPublic, sitemapXml, pageCache, thanksPage, reportPage } from './publicpage.mjs';
import * as AD from './admin.mjs';
import * as L from './leads.mjs';
import QRCode from 'qrcode';
import { etag } from './security.mjs';
import { saveUpload, MAX_BYTES } from './images.mjs';

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  if (req.path.startsWith('/tools')) {
    res.set({
      'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'",
    });
  }
  next();
});

// Local development only: nginx serves /assets/ and /lp/ in production.
if (!PRODUCTION) { app.use('/assets', express.static(path.join(ROOT, 'assets'), { index: false })); app.use('/lp', express.static(path.join(ROOT, 'lp'), { index: false })); }
app.use('/uploads/tools', express.static(UPLOAD_DIR, { maxAge: '365d', immutable: true, index: false, dotfiles: 'ignore' }));

const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ip = req => req.ip || req.socket.remoteAddress || 'unknown';
const t = express.Router();

t.use('/assets', express.static(path.join(ROOT, 'catalog/public'), { maxAge: PRODUCTION ? '1h' : 0 }));
t.use(express.urlencoded({ extended: false, limit: '200kb' }));
t.use(A.loadSession);
t.use(A.csrfCheck);
// The left menu shows how many enquiries are new (and, for the team, how many reports are open).
t.use(wrap(async (req, res, next) => {
  if (req.user && req.method === 'GET') {
    req.user.newLeads = await L.newCountForAccount(req.user.id);
    if (req.user.role === 'admin') req.user.openReports = await AD.openReportCount();
  }
  next();
}));

// ---------- Limits ----------
const signupLimit = S.limiter({ max: 5, windowMs: 3600 * 1000 });      // 5 new accounts per hour per address
const loginFails = S.limiter({ max: 10, windowMs: 15 * 60 * 1000 });  // 10 wrong passwords per 15 minutes
const mailLimit = S.limiter({ max: 5, windowMs: 3600 * 1000 });        // 5 emails per hour per address (reset / resend)

const sendSafely = (to, mail) => M.sendMail({ to, ...mail }).catch(e => console.error('Email failed:', e.message));

// ---------- Public ----------
t.get('/', (req, res) => res.send(V.hub({ user: req.user, csrf: req.csrf })));
t.get('/digital-catalog', (req, res) => (req.originalUrl.split('?')[0].endsWith('/') ? res.send(V.catalogHome({ user: req.user, csrf: req.csrf })) : res.redirect(301, '/tools/digital-catalog/')));
t.get('/terms', (req, res) => res.send(V.terms({ user: req.user, csrf: req.csrf })));
t.get('/help', (req, res) => res.send(V.help({ user: req.user, csrf: req.csrf }))); // public: it also helps people who have not signed up yet

t.get('/signup', (req, res) => (req.user ? res.redirect('/tools/app') : res.send(V.signup({ token: S.formToken('signup') }))));
t.post('/signup', wrap(async (req, res) => {
  const page = (status, errors, values, fields = {}) => res.status(status).send(V.signup({ values: { ...values, terms: req.body.terms }, errors, fields, token: S.formToken('signup') }));
  if (!S.formTokenOk(req.body._ft, 'signup')) return page(400, ['The page expired. Please try again.'], req.body);
  if (req.body.website) return res.redirect('/tools/login'); // a bot filled the hidden field: pretend all is fine
  if (!signupLimit.take(ip(req))) return page(429, ['Too many sign-ups from this connection. Please try again in an hour.'], req.body);
  const { values, errors, fields } = validateSignup(req.body);
  const exists = () => page(422, ['An account with this email already exists.'], values, { email: 'exists' });
  if (!errors.length && await A.accountByEmail(values.email)) return exists();
  if (!errors.length && (await A.accountsByPhone(values.phone)).length) return page(422, ['An account with this mobile number already exists.'], values, { phone: 'exists' });
  if (errors.length) return page(422, errors, values, fields);
  let made; const hash = await S.hashPassword(req.body.password);
  for (let tries = 0; !made; tries++) {
    try { made = await A.createAccountWithCompany({ ...values, passwordHash: hash }); }
    catch (e) {
      // two sign-ups took the same page address at the same moment: simply try again (a new free address is found)
      if (e.code === 'ER_DUP_ENTRY' && /slug/.test(e.sqlMessage || '') && tries < 3) continue;
      if (e.code === 'ER_DUP_ENTRY') return exists();
      if (/address|company name/i.test(e.message)) return page(422, [e.message], values); // shown at the top: the form has no company field any more
      throw e;
    }
  }
  const token = await A.createEmailToken(made.accountId, 'verify');
  sendSafely(values.email, M.verifyEmail({ name: values.name, token }));
  audit(made.accountId, 'signup', made.slug);
  await A.startSession(res, made.accountId);
  res.redirect('/tools/setup'); // straight to the quick setup: the page is made there
}));

const AFTER_LOGIN = { editor: '/tools/editor', setup: '/tools/setup' }; // where a login may send you back to (never a free address: no open redirect)
t.get('/login', (req, res) => (req.user ? res.redirect(AFTER_LOGIN[req.query.next] || '/tools/app') : res.send(V.login({ token: S.formToken('login'), next: AFTER_LOGIN[req.query.next] ? req.query.next : '', notice: req.query.m === 'reset' ? 'Your password was changed. Please log in.' : req.query.next === 'editor' ? 'Please log in again. Your unsaved changes are waiting in the editor.' : '' }))));
t.post('/login', wrap(async (req, res) => {
  const login = String(req.body.email || '').trim().slice(0, 190), key = ip(req); // the box takes an email or a mobile number
  const next = AFTER_LOGIN[req.body.next] ? req.body.next : '';
  const fail = (status, error) => res.status(status).send(V.login({ error, token: S.formToken('login'), email: login, next }));
  if (!S.formTokenOk(req.body._ft, 'login')) return fail(400, 'The page expired. Please try again.');
  if (loginFails.blocked(key)) return fail(429, 'Too many tries. Please try again in 15 minutes.');
  const a = await A.checkLogin(login, req.body.password);
  if (!a) { loginFails.fail(key); return fail(401, 'Wrong email, mobile number or password.'); }
  loginFails.clear(key);
  await A.startSession(res, a.id);
  res.redirect(AFTER_LOGIN[next] || '/tools/app');
}));
t.post('/logout', A.requireAuth, wrap(async (req, res) => { await A.endSession(req, res); res.redirect('/tools/'); }));

// Email confirmation: the link can be opened more than once (mail apps often "pre-open" links), it just confirms.
t.get('/verify', wrap(async (req, res) => {
  const id = await A.peekEmailToken(req.query.token, 'verify');
  if (!id) return res.status(400).send(V.message('This link does not work', 'The link is old or not correct. Log in and ask for a new one.', { user: req.user, csrf: req.csrf, link: ['/tools/app', 'Go to my page'] }));
  await A.markVerified(id);
  audit(id, 'email_verified');
  res.send(V.message('Email confirmed', 'Thank you. Your page can now go live.', { user: req.user, csrf: req.csrf, link: ['/tools/app', 'Go to my page'] }));
}));
t.post('/resend', A.requireAuth, wrap(async (req, res) => {
  const json = /json/.test(req.get('accept') || ''); // the editor asks with fetch and shows the answer in place
  if (req.user.verified) return json ? res.json({ ok: true, text: 'Your email is already confirmed.' }) : res.redirect('/tools/app');
  if (!mailLimit.take('resend:' + req.user.id)) return json ? res.status(429).json({ error: 'We sent it a moment ago. Please wait a few minutes.' }) : res.redirect('/tools/app?m=slow');
  sendSafely(req.user.email, M.verifyEmail({ name: req.user.name, token: await A.createEmailToken(req.user.id, 'verify') }));
  if (json) return res.json({ ok: true, text: `Sent to ${req.user.email}. Open it and press the button. Check Spam and Promotions too.` });
  res.redirect('/tools/app?m=sent');
}));

// Password reset: the form only ever says "if that email has an account..." so nobody can test which emails exist.
t.get('/forgot', (req, res) => res.send(V.forgot({ token: S.formToken('forgot') })));
t.post('/forgot', wrap(async (req, res) => {
  if (!S.formTokenOk(req.body._ft, 'forgot')) return res.status(400).send(V.forgot({ token: S.formToken('forgot'), error: 'The page expired. Please try again.' }));
  const email = normalizeEmail(req.body.email);
  if (!req.body.website && isEmail(email) && mailLimit.take('forgot:' + ip(req))) {
    const a = await A.accountByEmail(email);
    if (a && a.status === 'active') sendSafely(a.email, M.resetEmail({ name: a.name, token: await A.createEmailToken(a.id, 'reset') }));
  }
  res.send(V.forgot({ sent: true }));
}));
t.get('/reset', wrap(async (req, res) => {
  if (!(await A.peekEmailToken(req.query.token, 'reset'))) return res.status(400).send(V.message('This link does not work', 'The link is old or was already used. Ask for a new one.', { link: ['/tools/forgot', 'Get a new link'] }));
  res.send(V.reset({ token: String(req.query.token), formToken: S.formToken('reset') }));
}));
t.post('/reset', wrap(async (req, res) => {
  const token = String(req.body.token || '');
  const back = errors => res.status(422).send(V.reset({ token, formToken: S.formToken('reset'), errors }));
  if (!S.formTokenOk(req.body._ft, 'reset')) return back(['The page expired. Please try again.']);
  const prob = S.passwordProblem(req.body.password);
  if (prob) return back([`Password: ${prob}`]);
  if (req.body.password !== req.body.password2) return back(['The two passwords are not the same.']);
  const id = await A.useEmailToken(token, 'reset');
  if (!id) return res.status(400).send(V.message('This link does not work', 'The link is old or was already used. Ask for a new one.', { link: ['/tools/forgot', 'Get a new link'] }));
  await A.setPassword(id, await S.hashPassword(req.body.password));
  audit(id, 'password_reset');
  res.redirect('/tools/login?m=reset');
}));

// ---------- Logged in ----------
const MSG = { welcome: { text: 'Welcome! Your account is ready.' }, sent: { text: 'We sent the link again. Please check your email.' }, slow: { type: 'err', text: 'Please wait a little before asking again.' },
  unpublished: { text: 'Your page is offline now. Your draft is saved. You can put it online again any time.' }, reverted: { text: 'Your changes were thrown away. The draft is the same as your live page again.' } };
// Who is asking and which company is theirs: always taken from the session, never from the request.
const mine = wrap(async (req, res, next) => { req.company = await P.companyOf(req.user.id); next(); });
const draftOf = async req => (await P.getDraft(req.company))?.doc || null;
const checkOf = (doc, req) => checklist(doc, { verified: req.user.verified });
const pageUrl = company => `${SITE_URL}/company/${company.slug}/`;
/** What the Deploy button needs to know. */
async function deployState(req, doc) {
  return { status: req.company.status, changed: await P.hasChanges(req.company, doc), canDeploy: checkOf(doc, req).canDeploy, url: pageUrl(req.company) };
}

t.get('/app', A.requireAuth, mine, wrap(async (req, res) => {
  const doc = await draftOf(req);
  res.send(V.dashboard({ user: req.user, csrf: req.csrf, company: req.company, msg: MSG[req.query.m], hasDraft: !!doc, check: doc && checkOf(doc, req), deploy: doc && await deployState(req, doc),
    stats: req.company.status === 'live' ? await L.stats(req.company.id) : null, newLeads: await L.newCount(req.company.id) }));
}));

// ----- Profile: name and phone, email (confirmed again), password -----
const profileLimit = S.limiter({ max: 8, windowMs: 15 * 60 * 1000 }); // wrong "current password" tries
const PMSG = { saved: { text: 'Your details are saved.' }, email: { text: 'We sent a link to your new email address. Please open it to confirm.' } };
const showProfile = (req, res, extra = {}, status = 200) => res.status(status).send(V.profile({ user: req.user, csrf: req.csrf, company: req.company, ...extra }));
const currentPasswordOk = async req => {
  if (!profileLimit.take('u' + req.user.id)) return 'Too many tries. Please wait a few minutes.';
  return (await S.verifyPassword(req.body.current, (await A.accountById(req.user.id))?.password_hash)) ? '' : 'Your current password is wrong.';
};
t.get('/profile', A.requireAuth, mine, wrap(async (req, res) => showProfile(req, res, { msg: PMSG[req.query.m] })));
t.post('/profile', A.requireAuth, mine, wrap(async (req, res) => {
  const name = cleanText(req.body.name, 80), phone = normalizePhone(req.body.phone), errors = [];
  if (name.length < 2) errors.push('Enter your name.');
  if (!isPhone(phone)) errors.push('Enter a valid mobile number, for example 98765 43210.');
  if (!errors.length && (await A.accountsByPhone(phone)).some(a => a.id !== req.user.id)) errors.push('Another account already uses this mobile number.');
  if (errors.length) return showProfile(req, res, { errors, section: 'details', values: { name: req.body.name, phone: req.body.phone } }, 422);
  await A.updateProfile(req.user.id, { name, phone });
  audit(req.user.id, 'profile_updated');
  res.redirect('/tools/profile?m=saved');
}));
t.post('/profile/email', A.requireAuth, mine, wrap(async (req, res) => {
  const email = normalizeEmail(req.body.email), fail = (errors, status = 422) => showProfile(req, res, { errors, section: 'email', values: { newEmail: req.body.email } }, status);
  if (!isEmail(email)) return fail(['Enter a valid email address.']);
  const bad = await currentPasswordOk(req); if (bad) return fail([bad], 403);
  if (email === req.user.email) return fail(['That is already your email address.']);
  if (await A.accountByEmail(email)) return fail(['Another account already uses that email address.']);
  try { await A.changeEmail(req.user.id, email); } catch (e) { if (e.code === 'ER_DUP_ENTRY') return fail(['Another account already uses that email address.']); throw e; }
  sendSafely(email, M.verifyEmail({ name: req.user.name, token: await A.createEmailToken(req.user.id, 'verify') }));
  audit(req.user.id, 'email_changed', email);
  res.redirect('/tools/profile?m=email');
}));
t.post('/profile/password', A.requireAuth, mine, wrap(async (req, res) => {
  const fail = (errors, status = 422) => showProfile(req, res, { errors, section: 'password' }, status);
  const bad = await currentPasswordOk(req); if (bad) return fail([bad], 403);
  const prob = S.passwordProblem(req.body.next); if (prob) return fail([`New password: ${prob}`]);
  if (req.body.next !== req.body.next2) return fail(['The two new passwords are not the same.']);
  await A.setPassword(req.user.id, await S.hashPassword(req.body.next)); // every session ends, this one too
  await A.endSession(req, res);
  audit(req.user.id, 'password_changed');
  res.redirect('/tools/login?m=reset');
}));

// Quick setup (done once), then the editor.
t.get('/setup', A.requireAuth, mine, wrap(async (req, res) => {
  if (await draftOf(req)) return res.redirect('/tools/editor');
  res.send(V.setup({ user: req.user, csrf: req.csrf, company: req.company, account: req.user }));
}));
const jsonBody = express.json({ limit: '600kb' });
const apiLimit = S.limiter({ max: 300, windowMs: 60 * 1000 });   // saves and previews per minute
const uploadLimit = S.limiter({ max: 60, windowMs: 10 * 60 * 1000 });
const api = (req, res, next) => (req.user ? (apiLimit.take('u' + req.user.id) ? next() : res.status(429).json({ error: 'Too many requests. Please wait a minute.' })) : res.status(401).json({ error: 'Please log in again.' }));

t.post('/api/setup', api, mine, jsonBody, wrap(async (req, res) => {
  if (await draftOf(req)) return res.status(409).json({ error: 'Your page is already set up. Use the editor.' });
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (!String(b.tagline || '').trim()) return res.status(422).json({ error: 'Please write one line about what you make or sell.' });
  const doc = buildDoc(b, { companyId: req.company.id, defaults: { name: req.company.name, city: req.company.city, state: req.company.state, email: req.user.email } });
  if (!doc.profile.name) return res.status(422).json({ error: 'Please enter your company name.' });
  if (!doc.profile.phone && !doc.profile.whatsapp) return res.status(422).json({ error: 'Please enter a phone or WhatsApp number.' });
  await P.saveDraft(req.company, doc);
  const cat = CATEGORIES.includes(b.category) ? b.category : req.company.category;
  await q('UPDATE companies SET city = ?, state = ?, category = ? WHERE id = ?', [doc.profile.city, doc.profile.state, cat, req.company.id]);
  // Sign-up does not ask for the company name, so the page starts with a neutral address (company-1a2b). Now that we know the name, use it.
  if (/^company-[a-f0-9]{4}(-\d+)?$/.test(req.company.slug) && !(await one('SELECT published_at FROM companies WHERE id = ?', [req.company.id]))?.published_at) {
    const slug = await freeSlug(doc.profile.name, s => P.slugUsed(s, req.company.id), [[doc.profile.city, cat && cat !== 'Other' ? cat.split(/,| and /)[0] : ''].filter(Boolean).join(' '), doc.profile.city]).catch(() => '');
    if (slug && !/^company-/.test(slug)) await P.changeSlug(req.company, slug);
  }
  audit(req.user.id, 'setup_done', req.company.slug);
  res.json({ ok: true });
}));

t.get('/editor', A.requireAuth, mine, wrap(async (req, res) => {
  const draft = await P.getDraft(req.company), doc = draft?.doc;
  if (!doc) return res.redirect('/tools/setup');
  res.send(V.editor({ user: req.user, csrf: req.csrf, company: req.company, doc, savedAt: draft.updatedAt, check: checkOf(doc, req), deploy: await deployState(req, doc), html: renderPage(doc, req.company, { preview: true }) }));
}));

// Autosave: the browser sends the whole page; it is cleaned, saved as the DRAFT, and the new preview comes back.
t.post('/api/draft', api, mine, jsonBody, wrap(async (req, res) => {
  const cur = await P.getDraft(req.company);
  if (!cur) return res.status(409).json({ error: 'Finish the quick setup first.' });
  // The editor sends the time of the copy it started from. If the page was saved since (another tab, Discard changes), stop: never overwrite newer work.
  const base = req.body?.base ? new Date(req.body.base).getTime() : NaN;
  if (Number.isFinite(base) && new Date(cur.updatedAt).getTime() > base) return res.status(409).json({ error: 'Your page was changed in another tab or window. Reload this page to see the newest version.', conflict: true });
  const { doc, notes } = normalizeDoc(req.body?.doc, { companyId: req.company.id });
  if (doc.profile.name.length < 2) doc.profile.name = req.company.name; // the name can never be empty
  const savedAt = await P.saveDraft(req.company, doc);
  res.json({ ok: true, savedAt, notes, checklist: checkOf(doc, req), deploy: await deployState(req, doc), html: renderPage(doc, req.company, { preview: true }) });
}));

// Deploy: the draft becomes the live page. Unpublish takes it offline. Discard changes makes the draft the same as the live page again.
t.post('/api/deploy', api, mine, wrap(async (req, res) => {
  const doc = await draftOf(req);
  if (!doc) return res.status(409).json({ error: 'Finish the quick setup first.' });
  if (req.company.status === 'stopped') return res.status(403).json({ error: 'This page was stopped by Maalbecho. Please contact us to turn it on again.' });
  const check = checkOf(doc, req);
  if (!check.canDeploy) return res.status(422).json({ error: 'Your page is not ready yet. Finish the items marked Needed.', checklist: check });
  if (!(await P.publish(req.company, doc))) return res.status(403).json({ error: 'This page cannot go live right now.' });
  pageCache.clear(req.company.slug);
  audit(req.user.id, 'deploy', req.company.slug);
  req.company.status = 'live';
  res.json({ ok: true, url: pageUrl(req.company), deploy: await deployState(req, doc) });
}));
t.post('/unpublish', A.requireAuth, mine, wrap(async (req, res) => {
  await P.unpublish(req.company); pageCache.clear(req.company.slug); audit(req.user.id, 'unpublish', req.company.slug);
  res.redirect('/tools/app?m=unpublished');
}));
t.post('/revert', A.requireAuth, mine, wrap(async (req, res) => {
  await P.revertDraft(req.company); audit(req.user.id, 'revert', req.company.slug);
  res.redirect('/tools/editor?m=reverted');
}));

// ---------- Admin (Maalbecho team) ----------
const adm = express.Router();
t.use('/admin', A.requireAuth, A.requireAdmin, adm);
const AMSG = { stopped: { text: 'The page is offline. The owner was emailed the reason.' }, restored: { text: 'The page is turned on again. The owner was emailed.' }, blocked: { text: 'The account is blocked and its page is offline.' },
  unblocked: { text: 'The account is unblocked. The page stays stopped until you turn it on.' }, closed: { text: 'Report marked as done.' } };

adm.get('/', wrap(async (req, res) => {
  const status = String(req.query.status || ''), search = String(req.query.q || '').slice(0, 60);
  res.send(V.adminHome({ user: req.user, csrf: req.csrf, ov: await AD.overview(), data: await AD.listCompanies({ search, status, page: req.query.page }), status, search, audits: await AD.recentAudit(), msg: AMSG[req.query.m] }));
}));
const detail = async (req, res, status = 200, msg) => {
  const c = await AD.companyDetail(req.params.id);
  if (!c) return res.status(404).send(V.message('Not found', 'No such company.', { user: req.user, csrf: req.csrf, link: ['/tools/admin', 'Back to the admin panel'] }));
  res.status(status).send(V.adminCompany({ user: req.user, csrf: req.csrf, c, url: pageUrl(c), msg: msg || AMSG[req.query.m] }));
};
adm.get('/companies/:id', wrap((req, res) => detail(req, res)));
adm.post('/companies/:id/stop', wrap(async (req, res) => {
  const r = await AD.stopCompany(req.user.id, req.params.id, req.body.reason);
  if (r.error) return detail(req, res, 422, { type: 'err', text: r.error });
  pageCache.clear(r.company.slug);
  sendSafely(r.company.email, M.stoppedEmail({ name: r.company.owner, company: r.company.name, reason: r.reason }));
  res.redirect(`/tools/admin/companies/${r.company.id}?m=stopped`);
}));
adm.post('/companies/:id/restore', wrap(async (req, res) => {
  const r = await AD.restoreCompany(req.user.id, req.params.id);
  if (r.error) return detail(req, res, 404);
  pageCache.clear(r.company.slug);
  sendSafely(r.company.email, M.restoredEmail({ name: r.company.owner, company: r.company.name, live: r.status === 'live' }));
  res.redirect(`/tools/admin/companies/${r.company.id}?m=restored`);
}));
for (const [action, status, m] of [['block', 'blocked', 'blocked'], ['unblock', 'active', 'unblocked']]) {
  adm.post(`/companies/:id/${action}`, wrap(async (req, res) => {
    const c = await AD.companyDetail(req.params.id);
    if (!c) return detail(req, res, 404);
    const r = await AD.setAccountStatus(req.user.id, c.account_id, status);
    if (r.error) return detail(req, res, 422, { type: 'err', text: r.error });
    pageCache.clear(c.slug);
    res.redirect(`/tools/admin/companies/${c.id}?m=${m}`);
  }));
}
adm.get('/leads', wrap(async (req, res) => {
  const status = String(req.query.status || ''), search = String(req.query.q || '').slice(0, 60);
  res.send(V.adminLeads({ user: req.user, csrf: req.csrf, status: ['new', 'contacted', 'won'].includes(status) ? status : '', search, data: await AD.listAllLeads({ search, status, page: req.query.page }) }));
}));
adm.get('/reports', wrap(async (req, res) => res.send(V.adminReports({ user: req.user, csrf: req.csrf, data: await AD.listReports({ status: req.query.status, page: req.query.page }), msg: AMSG[req.query.m] }))));
adm.post('/reports/:id/close', wrap(async (req, res) => { await AD.closeReport(req.user.id, req.params.id); res.redirect('/tools/admin/reports?m=closed'); }));

// Enquiries: list, change status, delete, download as CSV.
const leadFilters = req => ({ status: L.STATUSES.some(x => x[0] === String(req.query.status || '')) ? String(req.query.status) : '', search: String(req.query.q || '').slice(0, 60),
  source: String(req.query.source || '').slice(0, 40), range: L.RANGES.some(r => r[0] && r[0] === String(req.query.range || '')) ? String(req.query.range) : '' });
t.get('/leads', A.requireAuth, mine, wrap(async (req, res) => {
  const f = leadFilters(req);
  res.send(V.leads({ user: req.user, csrf: req.csrf, company: req.company, ...f, STATUSES: L.STATUSES, ranges: L.RANGES, sources: await L.sourcesOf(req.company.id),
    summary: await L.summary(req.company.id), data: await L.listLeads(req.company.id, { ...f, page: req.query.page }) }));
}));
const backTo = req => (/^\/tools\/leads(\?[\w=&%+.-]*)?$/.test(String(req.body.back || '')) ? req.body.back : '/tools/leads');
t.post('/leads/:id/status', A.requireAuth, mine, wrap(async (req, res) => { await L.setStatus(req.company.id, req.params.id, req.body.status); res.redirect(backTo(req)); }));
t.post('/leads/:id/note', A.requireAuth, mine, wrap(async (req, res) => { await L.setNote(req.company.id, req.params.id, req.body.note); res.redirect(backTo(req)); }));
t.post('/leads/:id/delete', A.requireAuth, mine, wrap(async (req, res) => { await L.deleteLead(req.company.id, req.params.id); res.redirect(backTo(req)); }));
t.get('/leads.csv', A.requireAuth, mine, wrap(async (req, res) => { // the same filters as the page
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="enquiries-${req.company.slug}-${new Date().toISOString().slice(0, 10)}.csv"` });
  res.send(L.leadsCsv(await L.allLeads(req.company.id, leadFilters(req))));
}));

// Share: buttons for each network (each adds ?utm_source=... so the statistics show what worked), QR code.
const enc = encodeURIComponent;
function shareChannels(url, name) {
  const text = `Have a look at ${name}: our products and contact details.`, tag = s => `${url}?utm_source=${s}&utm_medium=share`;
  return { text, channels: [
    { label: 'WhatsApp', hint: 'Send to a buyer or a group', href: `https://wa.me/?text=${enc(`${text} ${tag('whatsapp')}`)}` },
    { label: 'LinkedIn', hint: 'Share on your profile or page', href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(tag('linkedin'))}` },
    { label: 'Facebook', hint: 'Post on your page or timeline', href: `https://www.facebook.com/sharer/sharer.php?u=${enc(tag('facebook'))}` },
    { label: 'X (Twitter)', hint: 'Post a short message', href: `https://twitter.com/intent/tweet?url=${enc(tag('x'))}&text=${enc(text)}` },
    { label: 'Email', hint: 'Open your email app', href: `mailto:?subject=${enc(name)}&body=${enc(`${text} ${tag('email')}`)}` }] };
}
const liveOnly = (req, res, next) => (req.company.status === 'live' ? next() : res.status(404).send(V.statePage({ user: req.user, csrf: req.csrf, code: '404', icon: 'info', title: 'Your page is not online yet', text: 'Press Deploy in the editor first. Then your link, QR code and statistics are ready.', actions: [['/tools/app', 'Go to my page', false], ['/tools/editor', 'Open the editor', true]] })));
const showShare = async (req, res, extra = {}, status = 200) => {
  const url = pageUrl(req.company), live = req.company.status === 'live' ? await P.getPublished(req.company) : null;
  res.status(status).send(V.share({ user: req.user, csrf: req.csrf, company: req.company, url, ...shareChannels(url, req.company.name),
    msg: req.query.m === 'address' ? 'Your page address is changed. The old link still works.' : '', ...extra }));
};
t.get('/share', A.requireAuth, mine, wrap((req, res) => showShare(req, res)));
// Change the page address (maalbecho.com/company/<address>/). The old address keeps working once the page has been online.
const slugLimit = S.limiter({ max: 5, windowMs: 24 * 3600 * 1000 });
t.post('/share/address', A.requireAuth, mine, wrap(async (req, res) => {
  const slug = slugFromName(String(req.body.slug || '')).slice(0, 70).replace(/-+$/, '');
  const fail = err => showShare(req, res, { addressError: err, slugValue: req.body.slug }, 422);
  if (slug === req.company.slug) return res.redirect('/tools/share');
  const bad = slugProblem(slug); if (bad) return fail(bad);
  if (await P.slugUsed(slug, req.company.id)) {
    const free = await freeSlug(slug, s => P.slugUsed(s, req.company.id)).catch(() => '');
    return fail(`"${slug}" is already used by another company.${free ? ` Try "${free}".` : ''}`);
  }
  if (!slugLimit.take(String(req.user.id))) return fail('You changed the address many times today. Please try again tomorrow.');
  const r = await P.changeSlug(req.company, slug);
  if (r.taken) return fail(`"${slug}" is already used by another company.`);
  pageCache.clear(r.old); pageCache.clear(slug);
  audit(req.user.id, 'slug_change', `${r.old} -> ${slug}`);
  res.redirect('/tools/share?m=address');
}));
t.get('/qr.svg', A.requireAuth, mine, liveOnly, wrap(async (req, res) => {
  res.type('image/svg+xml').send(await QRCode.toString(`${pageUrl(req.company)}?utm_source=qr&utm_medium=print`, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' }));
}));
t.get('/qr.png', A.requireAuth, mine, liveOnly, wrap(async (req, res) => {
  res.set('Content-Disposition', `attachment; filename="${req.company.slug}-qr.png"`).type('image/png').send(await QRCode.toBuffer(`${pageUrl(req.company)}?utm_source=qr&utm_medium=print`, { width: 1000, margin: 2, errorCorrectionLevel: 'M' }));
}));

// Photos
const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } }).single('image');
t.post('/api/upload', api, mine, (req, res) => {
  if (!uploadLimit.take('u' + req.user.id)) return res.status(429).json({ error: 'Too many photos at once. Please wait a few minutes.' });
  up(req, res, async err => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'The photo must be under 10 MB.' : 'Upload failed.' });
    try { res.json(await saveUpload(req.file?.buffer, req.company.id)); } catch (e) { res.status(400).json({ error: e.message }); }
  });
});

// Full-page preview of the draft (opens in a new tab). Only the owner can see it.
t.get('/preview', A.requireAuth, mine, wrap(async (req, res) => {
  const doc = await draftOf(req);
  if (!doc) return res.redirect('/tools/setup');
  res.send(renderPage(doc, req.company, { preview: true, banner: '<div class="pg-previewbar">PREVIEW of your draft. Only you can see this page. <a href="/tools/editor">Back to the editor</a></div>' }));
}));

app.use('/company/assets', express.static(path.join(ROOT, 'catalog/public'), { maxAge: PRODUCTION ? '1h' : 0, index: false, dotfiles: 'ignore', setHeaders: res => res.set('Cache-Control', PRODUCTION ? 'public, max-age=3600' : 'no-cache') }));
// ---------- Public company pages ----------
const pub = express.Router();
pub.use((req, res, next) => {
  res.set({ 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'" });
  next();
});
// ----- Buyer's enquiry form and the page's small visit counter -----
pub.use(express.urlencoded({ extended: false, limit: '20kb' }));
const leadIp = S.limiter({ max: 8, windowMs: 10 * 60 * 1000 });     // per buyer connection and company
const leadCompany = S.limiter({ max: 200, windowMs: 3600 * 1000 }); // per company: stops a flood of fake enquiries
const eventIp = S.limiter({ max: 300, windowMs: 3600 * 1000 });
const wantsJson = req => /json/.test(req.headers.accept || '');
const LEAD_FORM_MAX_AGE = 24 * 3600 * 1000;
const SLUG = /^[a-z0-9-]{3,80}$/;

/** The company gets an email for each new enquiry (and Maalbecho a blind copy when LEADS_BCC is set). Never blocks the buyer. */
async function notifyLead(row, v) {
  try {
    const to = row.doc.profile.email || (await one('SELECT a.email FROM accounts a JOIN companies c ON c.account_id = a.id WHERE c.id = ?', [row.company.id]))?.email;
    if (to) await M.sendMail({ to, bcc: LEADS_BCC, ...M.leadEmail({ company: row.company.name, lead: v, dashboardUrl: `${SITE_URL}/tools/leads`, pageUrl: pageUrl(row.company) }) });
  } catch (e) { console.error('Enquiry email failed:', e.message); }
}

async function takeLead(req, res) {
  const slug = req.params.slug;
  const row = SLUG.test(slug) ? await P.liveBySlug(slug) : null;
  if (!row) return res.status(404).type('text').send('Not found');
  const co = row.company, b = req.body || {};
  const page = (status, heading, text, name = '') => res.status(status).set('Cache-Control', 'no-store').type('html').send(thanksPage({ company: co, name, heading, text }));
  const fail = (status, error) => (wantsJson(req) ? res.status(status).json({ error }) : page(status, 'Sorry', error));
  const thanks = (name, text) => (wantsJson(req) ? res.json({ ok: true, message: text }) : page(200, null, text, name));
  if (!S.formTokenOk(b._ft, 'lead:' + slug, Date.now(), LEAD_FORM_MAX_AGE)) return fail(400, 'This page was open for a long time. Please refresh it and try again.');
  if (b.website) return thanks('', 'Thank you.'); // a robot filled the hidden field: say thanks and save nothing
  if (!leadIp.take(ip(req) + slug) || !leadCompany.take(slug)) return fail(429, 'Too many requests. Please try again in a few minutes.');
  const { values, errors } = L.validateLead(b);
  if (errors.length) return fail(422, errors[0]);
  const lead = await L.addLead(co.id, values, S.ipHash(ip(req)));
  if (!lead.duplicate) notifyLead(row, values);
  thanks(values.name, `${co.name} has your enquiry and will call you soon.`);
}
pub.post('/:slug/enquire', wrap((req, res) => takeLead(req, res)));

// ----- "Report this page" -----
const reportIp = S.limiter({ max: 5, windowMs: 3600 * 1000 });
const liveCo = async slug => (SLUG.test(slug) ? one("SELECT id, name, slug FROM companies WHERE slug = ? AND status = 'live'", [slug]) : null);
pub.get('/:slug/report', wrap(async (req, res) => {
  const co = await liveCo(req.params.slug);
  if (!co) return res.status(404).send(V.pageNotFound());
  res.set('Cache-Control', 'no-store').type('html').send(reportPage({ company: co, token: S.formToken('report:' + co.slug) }));
}));
pub.post('/:slug/report', wrap(async (req, res) => {
  const co = await liveCo(req.params.slug);
  if (!co) return res.status(404).type('text').send('Not found');
  const b = req.body || {}, show = (status, extra) => res.status(status).set('Cache-Control', 'no-store').type('html').send(reportPage({ company: co, token: S.formToken('report:' + co.slug), ...extra }));
  if (!S.formTokenOk(b._ft, 'report:' + co.slug, Date.now(), LEAD_FORM_MAX_AGE)) return show(400, { errors: ['This page was open for a long time. Please try again.'], values: b });
  if (b.website) return show(200, { sent: true }); // a robot filled the hidden field
  if (!reportIp.take(ip(req))) return show(429, { errors: ['Too many reports from this connection. Please try again later.'], values: b });
  const { values, errors } = AD.validateReport(b);
  if (errors.length) return show(422, { errors, values: b });
  await AD.addReport(co.id, values, S.ipHash(ip(req)));
  if (SUPPORT_EMAIL) sendSafely(SUPPORT_EMAIL, M.reportEmail({ company: co.name, slug: co.slug, report: values }));
  show(200, { sent: true });
}));

// Visit and click counter (sent by page.js). Robots and the owner's preview are not counted.
pub.post('/:slug/event', wrap(async (req, res) => {
  const slug = req.params.slug;
  if (!SLUG.test(slug) || L.isBot(req.headers['user-agent']) || !L.EVENT_TYPES.includes(req.body?.type) || !eventIp.take(ip(req) + slug)) return res.status(204).end();
  if (req.body.type === 'view' && !L.firstVisitToday(`${S.ipHash(ip(req))}|${slug}`)) return res.status(204).end(); // the same visitor again today
  const co = await one("SELECT id FROM companies WHERE slug = ? AND status = 'live'", [slug]);
  if (co) await L.recordEvent(co.id, req.body.type, req.body.source);
  res.status(204).end();
}));

pub.get('/', (req, res) => res.redirect('/tools/')); // the list of all companies comes later
pub.get('/sitemap.xml', wrap(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=900').type('application/xml; charset=utf-8').send(sitemapXml(await P.liveList()));
}));
pub.get('/:slug', wrap(async (req, res) => {
  const [pathOnly, query] = req.originalUrl.split('?');
  if (!pathOnly.endsWith('/')) return res.redirect(301, pathOnly + '/' + (query ? '?' + query : '')); // one address per page
  const slug = req.params.slug;
  const notFound = () => res.status(404).set('Cache-Control', 'no-store').type('html').send(V.pageNotFound());
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return notFound();
  let hit = pageCache.get(slug);
  if (!hit) {
    const row = await P.liveBySlug(slug);
    if (!row) { const to = await P.redirectTarget(slug); return to ? res.redirect(301, `/company/${to}/`) : notFound(); }
    const html = await renderPublic(row);
    pageCache.set(slug, html, etag(html)); hit = pageCache.get(slug);
  }
  res.set({ ETag: hit.etag, 'Cache-Control': 'no-cache' }); // browsers ask again every time (a cheap 304 when nothing changed), so a stopped page goes away at once
  if (req.headers['if-none-match'] === hit.etag) return res.status(304).end();
  res.type('html').send(hit.html);
}));
app.use('/company', pub);
// Company pages used to live at /manufacturers/<name>/. Old links (shared on WhatsApp, saved by Google) go to the new address.
app.use('/manufacturers', (req, res) => res.redirect(req.method === 'GET' || req.method === 'HEAD' ? 301 : 308, '/company' + req.url));
app.use('/tools', t);
app.get('/tools', (req, res) => res.redirect('/tools/'));

// ---------- Errors ----------
// Any other address: a proper page for people, plain text for programs.
app.use((req, res) => (req.method === 'GET' && req.accepts(['html', 'json', 'text']) === 'html'
  ? res.status(404).send(V.statePage({ code: '404', icon: 'search', title: 'Page not found', text: 'We could not find this page. The link may be old or typed wrong.', actions: [['/', 'Go to Maalbecho', false], ['/tools/', 'See our free tools', true]], robots: 'noindex,nofollow' }))
  : res.status(404).type('text').send('Not found')));
app.use((err, req, res, _next) => {
  const status = err.status >= 400 && err.status < 500 ? err.status : 500; // for example a broken or too large request body
  if (status === 500) console.error(err);
  if (req.path.startsWith('/tools/api/')) return res.status(status).json({ error: status === 413 ? 'That is too large.' : 'Something went wrong.' });
  if (req.method === 'GET' && req.accepts(['html', 'text']) === 'html') // a person in a browser: a proper page
    return res.status(status).send(V.statePage({ code: String(status), icon: 'tools', title: status === 500 ? 'Something went wrong' : 'This request did not work', text: status === 500 ? 'Sorry, this page could not load right now. Please try again in a minute.' : 'Please go back and try again.', actions: [['/', 'Go to Maalbecho', false], ['/tools/', 'Back to the tools', true]], robots: 'noindex,nofollow' }));
  res.status(status).type('text').send(status === 500 ? 'Something went wrong.' : 'Bad request.');
});

export { app };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await connect(); await migrate();
  setInterval(() => { A.purgeSessions().catch(() => {}); A.purgeTokens().catch(() => {}); AD.purgeOldEvents(); }, 3600 * 1000).unref();
  app.listen(PORT, HOST, () => console.log(`Catalog service on http://${HOST}:${PORT}/tools/  (data: ${DATA_DIR})`));
}
