// Digital Catalog service: sign up, setup, editor, deploy, public company pages, leads, stats, share, staff admin.
// Runs behind nginx on its own port (see deploy/nginx-catalog.conf). The blog service is not involved.
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import { ROOT, PROD, TEST, UPLOAD_DIR, SITE_URL, BASE, PUBLIC_BASE, FORM_MIN_MS, GTM_ID, LEADS_COPY_TO, SESSION_SECRET } from './config.mjs';
import { accounts, companies, pages, leads, stats, reports, audit, outbox, sessions, tokens, LEAD_STATUSES } from './db.mjs';
import * as A from './auth.mjs';
import * as M from './mail.mjs';
import * as R from './render.mjs';
import * as V from './views.mjs';
import { saveUpload, MAX_BYTES, removeCompanyFiles } from './images.mjs';
import { ogImage } from './og.mjs';
import { normalizePage, checklist, section, products, cleanPhone, cleanEmail } from './lib/sections.mjs';
import { cleanText, cleanMulti } from '../build/lib/sections.mjs';
import { starterPage, CATEGORIES } from './lib/samples.mjs';
import { toSlug, slugProblem, suggestSlug, autoSlug, looksRisky } from './lib/slug.mjs';
import { limiter, ipOf, ipHash } from './lib/limits.mjs';

const L = n => (TEST ? 10000 : n); // limits are relaxed in tests
const LIMITS = {
  signup: limiter({ windowMs: 24 * 3600e3, max: L(5) }),
  loginIp: limiter({ windowMs: 15 * 60e3, max: L(20) }),
  loginEmail: limiter({ windowMs: 15 * 60e3, max: L(10) }),
  forgot: limiter({ windowMs: 3600e3, max: L(5) }),
  check: limiter({ windowMs: 10 * 60e3, max: L(40) }),
  lead: limiter({ windowMs: 10 * 60e3, max: L(5) }),
  report: limiter({ windowMs: 3600e3, max: L(5) }),
  deploy: limiter({ windowMs: 24 * 3600e3, max: L(30) }),
  preview: limiter({ windowMs: 60e3, max: L(150) }),
  view: limiter({ windowMs: 30 * 60e3, max: 1 }),
  click: limiter({ windowMs: 60e3, max: 10 }),
};
export const resetLimits = () => Object.values(LIMITS).forEach(l => l.reset());

const MOBILE = /^\+91[6-9]\d{9}$/; // a cleaned Indian mobile number
const SOURCES = new Set(['wa', 'li', 'fb', 'x', 'em', 'qr', 'ig', 'direct']);
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|curl|wget|python|headless|lighthouse/i;
const KINDS = new Set(['form', 'enquire']);
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const s = (v, n) => cleanText(v, n);

// ---------- Page draft helpers ----------
const draftOf = (company, row = pages.get(company.id)) => normalizePage(row.draft_json, company.id).page;
const liveOf = (company, row = pages.get(company.id)) => (row?.live_json ? normalizePage(row.live_json, company.id).page : null);
function editDraft(company, fn) {
  const page = draftOf(company);
  fn(page);
  pages.forceDraft(company.id, JSON.stringify(normalizePage(page, company.id).page));
}

// ---------- Public page cache (key includes the live revision and slug, so it is never stale) ----------
const pageCache = new Map();
function cachedPage(key, build) {
  if (pageCache.has(key)) return pageCache.get(key);
  const html = build(), v = { html, etag: 'W/"' + crypto.createHash('sha1').update(html).digest('base64url').slice(0, 20) + '"' };
  if (pageCache.size > 500) pageCache.delete(pageCache.keys().next().value);
  pageCache.set(key, v);
  return v;
}
export const clearPageCache = () => pageCache.clear();

// ---------- Security headers ----------
const FONTS = 'https://fonts.googleapis.com', FONT_FILES = 'https://fonts.gstatic.com';
const APP_CSP = `default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' ${FONTS}; font-src ${FONT_FILES}; script-src 'self'; connect-src 'self'; frame-src 'self'; form-action 'self' https://wa.me https://www.linkedin.com https://www.facebook.com https://twitter.com mailto:; frame-ancestors 'none'; base-uri 'self'`;
const GA = 'https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com';
const PUBLIC_CSP = `default-src 'self'; img-src 'self' data:${GTM_ID ? ' ' + GA : ''}; style-src 'self' 'unsafe-inline' ${FONTS}; font-src ${FONT_FILES}; script-src 'self'${GTM_ID ? ' https://www.googletagmanager.com' : ''}; connect-src 'self'${GTM_ID ? ' ' + GA : ''}; frame-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'`;
// The preview frame has no origin of its own (sandbox without allow-same-origin): it cannot read the login or the editor.
// It may run exactly one script, ours, identified by a one-time nonce.
const previewCsp = nonce => `sandbox allow-scripts; default-src 'none'; script-src 'nonce-${nonce}'; style-src 'self' 'unsafe-inline' ${FONTS}; font-src ${FONT_FILES}; img-src 'self' data:; frame-ancestors 'self'; base-uri 'none'`;
// Staff view of a company page: no scripts, shown in its own tab (not framed).
const STAFF_PREVIEW_CSP = previewCsp('x').replace('sandbox allow-scripts; ', '').replace("script-src 'nonce-x'; ", '').replace("frame-ancestors 'self'", "frame-ancestors 'none'");

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.set('strict routing', true); // /tools and /tools/ are different URLs (one redirects to the other)
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    if (req.path.startsWith(`${BASE}/app`) || req.path.startsWith(`${BASE}/admin`) || /^\/tools\/catalog\/(login|signup|forgot|reset|verify|logout)/.test(req.path)) {
      res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store', 'Content-Security-Policy': APP_CSP });
    }
    next();
  });

  // Static files of this service (page CSS/JS, editor).
  app.use(`${BASE}/assets`, express.static(path.join(ROOT, 'catalog/public'), { maxAge: PROD ? '30d' : 0, index: false, dotfiles: 'ignore' }));
  // Local development only: nginx serves these in production.
  if (!PROD) {
    app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '365d', index: false, dotfiles: 'ignore' }));
    for (const d of ['assets', 'lp']) app.use(`/${d}`, express.static(path.join(ROOT, d), { index: false, dotfiles: 'ignore' }));
  }

  // ---------------------------------------------------------------- Tools pages
  app.get('/tools', (req, res) => res.redirect(301, '/tools/'));
  app.get('/tools/', (req, res) => res.set('Cache-Control', 'public, max-age=300').send(V.toolsIndex()));
  app.get(BASE, (req, res) => res.redirect(301, `${BASE}/`));
  app.get(`${BASE}/`, (req, res) => res.set('Cache-Control', 'public, max-age=300').send(V.catalogLanding()));

  // ---------------------------------------------------------------- Accounts
  const acc = express.Router();
  acc.use(express.urlencoded({ extended: false, limit: '3mb' }));
  acc.use(express.json({ limit: '3mb' }));
  acc.use(A.loadSession);
  acc.use(A.csrfCheck);
  const ip = req => ipOf(req);

  acc.get('/signup', (req, res) => (req.user ? res.redirect(`${BASE}/app/`) : res.send(V.signup({ token: A.formToken('signup') }))));
  acc.post('/signup', (req, res) => {
    const b = req.body, v = { phone: s(b.phone, 20), email: s(b.email, 120) };
    const again = (errors, status = 422) => res.status(status).send(V.signup({ v, errors, token: A.formToken('signup') }));
    if (b.website) return again(['Please try again.'], 400); // honeypot
    const tp = A.formTokenProblem(b._ft, 'signup'); if (tp) return again([tp], 400);
    if (LIMITS.signup.blocked(ip(req)) || LIMITS.signup.blocked(`dup:${ip(req)}`)) return again(['Too many sign-ups from this network today. Please try again tomorrow.'], 429);
    const errors = [], phone = cleanPhone(v.phone), email = cleanEmail(v.email);
    if (!phone || !MOBILE.test(phone)) errors.push('Enter a valid 10-digit mobile number.');
    if (!email) errors.push('Enter a valid email address.');
    const pp = A.passwordProblem(b.password); if (pp) errors.push(`Password: ${pp}`);
    // Nothing is created when either one is already used. Both are named, so the person knows which to change.
    const taken = [];
    if (email && accounts.byEmail(email)) taken.push(email);
    if (phone && accounts.byPhone(phone)) taken.push(phone);
    if (email && accounts.byEmail(email)) errors.push('This email is already registered. Please log in, or use a different email.');
    if (phone && accounts.byPhone(phone)) errors.push('This mobile number is already registered. Please log in, or use a different number.');
    if (errors.length) { if (taken.length) LIMITS.signup.hit(`dup:${ip(req)}`); return again(errors, taken.length ? 409 : 422); }
    LIMITS.signup.hit(ip(req));
    // The company name, city and what you sell are asked in the first setup step.
    const rnd = crypto.randomBytes(3).toString('hex'), slug = `company-${rnd}`, placeholder = 'My company';
    const accountId = accounts.create({ email, name: email.split('@')[0].slice(0, 80), phone, passwordHash: A.hashPassword(b.password) });
    const companyId = companies.create({ accountId, name: placeholder, slug, category: 'other', city: '', flagged: false,
      pageJson: id => JSON.stringify(starterPage({ companyId: id, name: placeholder, category: 'other', city: '', phone, email })) });
    audit.log(accountId, 'signup', companyId, { slug });
    A.startSession(res, accountId);
    res.redirect(`${BASE}/app/setup/company`);
  });

  acc.get('/login', (req, res) => (req.user ? res.redirect(`${BASE}/app/`) : res.send(V.login({ token: A.formToken('login'), next: String(req.query.next || '') }))));
  acc.post('/login', (req, res) => {
    const shown = s(req.body.login ?? req.body.email, 120), email = A.loginKey(shown); // an email address or a mobile number
    const fail = (msg, status = 401) => res.status(status).send(V.login({ error: msg, token: A.formToken('login'), email: shown }));
    const tp = A.formTokenProblem(req.body._ft, 'login'); if (tp) return fail(tp, 400);
    if (LIMITS.loginIp.blocked(ip(req)) || LIMITS.loginEmail.blocked(email)) return fail('Too many attempts. Try again in 15 minutes.', 429);
    const u = A.login(email, req.body.password);
    if (!u) { LIMITS.loginIp.hit(ip(req)); LIMITS.loginEmail.hit(email); return fail('Wrong email, mobile number or password.'); }
    LIMITS.loginEmail.clear(email);
    A.startSession(res, u.id);
    const next = String(req.body.next || '');
    res.redirect(/^\/tools\/catalog\/(app|admin)(\/[\w\-/?=&.]*)?$/.test(next) ? next : u.role === 'staff' && !companies.byAccount(u.id) ? `${BASE}/admin/` : `${BASE}/app/`);
  });
  acc.post('/logout', (req, res) => { A.endSession(req, res); res.redirect(`${BASE}/login`); });

  // Live check while typing on the sign-up form: is this email / number already used?
  acc.get('/check', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (LIMITS.check.hit(ip(req))) return res.status(429).json({ error: 'Too many checks. Please wait a few minutes.' });
    const out = {};
    if (req.query.email) { const em = cleanEmail(req.query.email); out.email = em ? (accounts.byEmail(em) ? 'taken' : 'free') : 'invalid'; }
    if (req.query.phone) { const ph = cleanPhone(req.query.phone); out.phone = ph && MOBILE.test(ph) ? (accounts.byPhone(ph) ? 'taken' : 'free') : 'invalid'; }
    res.json(out);
  });
  acc.get('/forgot', (req, res) => res.send(V.forgot({ token: A.formToken('forgot') })));
  acc.post('/forgot', (req, res) => {
    const tp = A.formTokenProblem(req.body._ft, 'forgot');
    if (tp) return res.status(400).send(V.forgot({ error: tp, token: A.formToken('forgot') }));
    if (!req.body.website && !LIMITS.forgot.hit(ip(req))) {
      const a = accounts.byEmail(cleanEmail(req.body.email));
      if (a && a.active) M.sendReset(a.email, a.name, A.makeToken(a.id, 'reset'));
    }
    res.send(V.forgot({ sent: true })); // same answer whether or not the email exists
  });
  acc.get('/reset', (req, res) => (A.peekToken(req.query.t, 'reset')
    ? res.send(V.reset({ t: req.query.t, token: A.formToken('reset') }))
    : res.status(400).send(V.message('This link does not work', 'The link is older than 1 hour or was already used. Ask for a new one.', [`${BASE}/forgot`, 'Send a new link']))));
  acc.post('/reset', (req, res) => {
    const again = err => res.status(422).send(V.reset({ t: req.body.t, error: err, token: A.formToken('reset') }));
    const tp = A.formTokenProblem(req.body._ft, 'reset'); if (tp) return again(tp);
    const pp = A.passwordProblem(req.body.password); if (pp) return again(pp);
    const id = A.useToken(req.body.t, 'reset');
    if (!id) return res.status(400).send(V.message('This link does not work', 'The link is older than 1 hour or was already used. Ask for a new one.', [`${BASE}/forgot`, 'Send a new link']));
    accounts.setPassword(id, A.hashPassword(req.body.password)); // also logs out every session
    accounts.setVerified(id); // they proved they own the email
    audit.log(id, 'password_reset');
    res.send(V.message('Password changed', 'Log in with your new password.', [`${BASE}/login`, 'Log in']));
  });

  // ---------------------------------------------------------------- Company app (signed in)
  const appR = express.Router();
  appR.use((req, res, next) => {
    if (!req.user) return res.redirect(`${BASE}/login?next=${encodeURIComponent(req.originalUrl.slice(0, 200))}`);
    req.company = companies.byAccount(req.user.id); // the company ALWAYS comes from the session, never from the URL
    if (!req.company) return req.user.role === 'staff' ? res.redirect(`${BASE}/admin/`) : res.status(404).send(V.message('No page found', 'Your account has no company page. Contact Maalbecho.', ['/', 'Home'], req.user));
    next();
  });
  const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 7, fields: 60 } });
  const uploadsMw = (req, res, next) => up.any()(req, res, err => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'The picture must be under 10 MB.' : 'Upload failed. Try again.' });
    if (!A.csrfOk(req)) return res.status(403).json({ error: 'Your session expired. Refresh the page and try again.' });
    next();
  });
  const fileOf = (req, field) => (req.files || []).find(f => f.fieldname === field);
  const MSG = { saved: 'Saved.', reverted: 'Back to the live version. Your draft now matches the live page.', unpublished: 'Your page is no longer public. Press Deploy to bring it back.',
    verify: 'We sent a new link. Check your inbox (and spam folder).', password: 'Password changed.', slug: 'Page address saved.', conflict: 'Your latest changes were still saving. Please press Deploy again.' };
  const flashOf = req => (MSG[req.query.m] ? { text: MSG[req.query.m] } : null);

  appR.get('/', (req, res) => {
    const c = req.company;
    if (!c.setup_done) return res.redirect(`${BASE}/app/setup/company`);
    const row = pages.get(c.id);
    res.send(V.dashboard({ company: c, pageRow: row, check: checklist(draftOf(c, row), req.user), totals: stats.totals(c.id, 7), recent: leads.recent(c.id), user: req.user, csrf: req.csrf, msg: flashOf(req) }));
  });

  // ----- Setup wizard -----
  const STEPS = V.SETUP_STEPS;
  const nextStep = step => STEPS[STEPS.indexOf(step) + 1];
  const finishStep = (req, res, step) => {
    const n = nextStep(step);
    if (n) return res.redirect(`${BASE}/app/setup/${n}`);
    companies.update(req.company.id, { setup_done: 1 });
    res.redirect(`${BASE}/app/edit`);
  };
  appR.get('/setup/:step', (req, res) => {
    if (!STEPS.includes(req.params.step)) return res.redirect(`${BASE}/app/setup/company`);
    res.send(V.setup({ step: req.params.step, company: req.company, page: draftOf(req.company), user: req.user, csrf: req.csrf }));
  });
  appR.get('/setup/:step/skip', (req, res) => (STEPS.includes(req.params.step) ? finishStep(req, res, req.params.step) : res.redirect(`${BASE}/app/`)));
  appR.post('/setup/:step', (req, res, next) => (['logo', 'products'].includes(req.params.step) ? uploadsMw(req, res, next) : next()), wrap(async (req, res) => {
    const step = req.params.step, c = req.company, b = req.body;
    if (!STEPS.includes(step)) return res.redirect(`${BASE}/app/`);
    const fail = errors => res.status(422).send(V.setup({ step, company: companies.byId(c.id), page: draftOf(c), user: req.user, csrf: req.csrf, errors }));
    try {
      if (step === 'company') {
        const name = s(b.name, 80);
        if (name.length < 2) return fail(['Enter your company name.']);
        const city = s(b.city, 60), category = CATEGORIES.some(x => x[0] === b.category) ? b.category : c.category;
        const ownerName = s(b.owner, 80); if (ownerName.length >= 2) accounts.setName(req.user.id, ownerName);
        const row = pages.get(c.id);
        // While the page is still the untouched starter, build it again from the new answers (name, city, what you sell),
        // so the sample text and products fit the business. After that, only the name, headline and city are updated.
        if (!c.setup_done && !row.deployed_at && row.draft_rev <= 1) {
          const cur = draftOf(c, row);
          const fresh = starterPage({ companyId: c.id, name, category, city, phone: cur.contact.phone, email: cur.contact.email });
          pages.forceDraft(c.id, JSON.stringify(normalizePage(fresh, c.id).page));
        } else {
          editDraft(c, p => { const h = section(p, 'hero').data; if (!h.headline || h.headline === c.name) h.headline = name; p.contact.city = city; if (!p.contact.address || p.contact.address === c.city) p.contact.address = city; });
        }
        // Before the first deploy the web address follows the company name (it can be changed in Settings).
        let slug = c.slug;
        if (!row.deployed_at && !c.setup_done) { slug = autoSlug(name, city, x => companies.slugTaken(x, c.id)) || c.slug; if (slug !== c.slug) companies.setSlug(c.id, slug, false); }
        companies.update(c.id, { name, city, category, flagged: c.flagged || (looksRisky(name, slug) ? 1 : 0) });
      }
      if (step === 'logo') {
        const f = fileOf(req, 'logo');
        if (f) { const { src } = await saveUpload(f.buffer, c.id); editDraft(c, p => { p.brand.logo = src; p.brand.logoAlt = `${c.name} logo`; }); }
      }
      if (step === 'line') editDraft(c, p => { const h = section(p, 'hero').data; h.headline = s(b.headline, 90) || c.name; h.text = cleanMulti(b.text, 240); });
      if (step === 'products') {
        const pics = {};
        for (let i = 0; i < 6; i++) { const f = fileOf(req, `pimage${i}`); if (f) pics[i] = (await saveUpload(f.buffer, c.id)).src; }
        editDraft(c, p => {
          const list = section(p, 'products').data.items, byId = new Map(list.map(x => [x.id, x])), used = new Set(), out = [];
          for (let i = 0; i < 6; i++) {
            const old = byId.get(String(b[`pid${i}`] || '')), name = s(b[`pname${i}`], 80);
            if (old) used.add(old.id);
            if (!name) continue; // an emptied row removes that product
            out.push({ ...(old || {}), name, details: cleanMulti(b[`pdetails${i}`], 300), image: pics[i] || old?.image || '', imageAlt: name });
          }
          section(p, 'products').data.items = out.concat(list.filter(x => !used.has(x.id) && list.indexOf(x) >= 6));
          section(p, 'products').on = true;
        });
      }
      if (step === 'contact') editDraft(c, p => {
        Object.assign(p.contact, { phone: cleanPhone(b.phone), whatsapp: cleanPhone(b.whatsapp), email: cleanEmail(b.email), address: cleanMulti(b.address, 300) });
      });
      if (step === 'look') editDraft(c, p => { p.look = { theme: b.theme, accent: b.accent, custom: b.custom, lang: b.lang }; });
    } catch (e) { return fail([e.message || 'Something went wrong. Try again.']); }
    finishStep(req, res, step);
  }));

  // ----- Editor -----
  appR.get('/edit', (req, res) => {
    const c = req.company, row = pages.get(c.id), page = draftOf(c, row);
    res.send(V.editor({ company: c, pageRow: row, page, check: checklist(page, req.user), user: req.user, csrf: req.csrf, msg: flashOf(req) }));
  });
  // Autosave. The browser sends the revision it edited; if another tab saved since, nothing is overwritten.
  appR.put('/page', (req, res) => {
    const c = req.company, rev = Number(req.body?.rev);
    const { page, errors } = normalizePage(req.body?.page, c.id);
    const json = JSON.stringify(page);
    if (json.length > 1.5 * 1024 * 1024) return res.status(413).json({ error: 'The page is too big to save.' });
    const next = Number.isInteger(rev) ? pages.saveDraft(c.id, json, rev) : null;
    if (next === null) return res.status(409).json({ error: 'conflict', rev: pages.get(c.id).draft_rev });
    res.json({ ok: true, rev: next, errors, check: checklist(page, req.user) });
  });
  appR.post('/preview', (req, res) => {
    const nonce = crypto.randomBytes(16).toString('base64');
    res.set({ 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': previewCsp(nonce) });
    if (LIMITS.preview.hit(String(req.user.id))) return res.status(429).type('html').send('<p style="font:14px Arial;padding:20px">Too many previews. Wait a minute.</p>');
    const raw = req.body.page, input = typeof raw === 'string' ? raw.slice(0, 2 * 1024 * 1024) : raw;
    const { page } = normalizePage(input, req.company.id);
    res.type('html').send(R.renderPage({ company: req.company, page, preview: true, nonce }));
  });
  appR.post('/upload', uploadsMw, wrap(async (req, res) => {
    const f = fileOf(req, 'image');
    if (!f) return res.status(400).json({ error: 'Choose a picture first.' });
    try { res.json(await saveUpload(f.buffer, req.company.id)); } catch (e) { res.status(400).json({ error: e.message }); }
  }));

  // ----- Deploy / unpublish / revert -----
  appR.post('/deploy', (req, res) => {
    const c = req.company, row = pages.get(c.id), page = draftOf(c, row);
    const back = (msg) => res.status(422).send(V.editor({ company: c, pageRow: row, page, check: checklist(page, req.user), user: req.user, csrf: req.csrf, errors: [msg] }));
    if (c.status === 'stopped') return back('Maalbecho has switched off your page. Contact support to bring it back.');
    if (req.body.rev && Number(req.body.rev) !== row.draft_rev) return res.redirect(`${BASE}/app/edit?m=conflict`);
    const check = checklist(page, req.user);
    if (!check.ready) return back(`Almost there. Still to do: ${check.items.filter(i => !i.ok).map(i => i.label.toLowerCase()).join(', ')}.`);
    if (LIMITS.deploy.hit(String(c.id))) return back('You have deployed many times today. Please try again tomorrow.');
    pages.forceDraft(c.id, JSON.stringify(page)); // the live copy is always a cleaned page
    pages.deploy(c.id);
    const after = pages.get(c.id);
    audit.log(req.user.id, c.status === 'live' ? 'deploy_update' : 'deploy', c.id, { rev: after.live_rev });
    ogImage({ companyId: c.id, rev: after.live_rev, name: c.name, line: section(page, 'hero').data.text, city: page.contact.city, logo: page.brand.logo, accent: page.look }).catch(e => console.error('og', e.message));
    res.redirect(`${BASE}/app/share?live=1`);
  });
  appR.post('/unpublish', (req, res) => {
    if (req.company.status === 'live') { companies.setStatus(req.company.id, 'draft'); audit.log(req.user.id, 'unpublish', req.company.id); }
    res.redirect(`${BASE}/app/edit?m=unpublished`);
  });
  appR.post('/revert', (req, res) => {
    if (pages.revertToLive(req.company.id)) audit.log(req.user.id, 'revert_to_live', req.company.id);
    res.redirect(`${BASE}/app/edit?m=reverted`);
  });

  // ----- Leads -----
  appR.get('/leads', (req, res) => {
    const status = LEAD_STATUSES.includes(req.query.status) ? req.query.status : '';
    res.send(V.leadsPage({ rows: leads.list(req.company.id, status), counts: leads.counts(req.company.id), status, user: req.user, csrf: req.csrf, msg: flashOf(req) }));
  });
  appR.post('/leads/:id/status', (req, res) => {
    const ok = LEAD_STATUSES.includes(req.body.status) && leads.setStatus(req.company.id, Number(req.params.id), req.body.status);
    if (req.get('accept')?.includes('json')) return res.status(ok ? 200 : 404).json({ ok });
    if (!ok) return res.status(404).send(V.message('Not found', 'That lead does not exist.', [`${BASE}/app/leads`, 'Back to leads'], req.user));
    res.redirect(req.get('referer')?.includes('/app/') ? new URL(req.get('referer')).pathname + (new URL(req.get('referer')).search || '') : `${BASE}/app/leads`);
  });
  appR.get('/leads.csv', (req, res) => {
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${req.company.slug}-leads.csv"` });
    res.send(leadsCsv(leads.list(req.company.id)));
  });

  // ----- Stats -----
  appR.get('/stats', (req, res) => {
    const id = req.company.id;
    res.send(V.statsPage({ t7: stats.totals(id, 7), t30: stats.totals(id, 30), bySrc: stats.bySource(id, 30), byDay: stats.byDay(id, 30), user: req.user, csrf: req.csrf }));
  });

  // ----- Share + QR -----
  const liveUrl = c => SITE_URL + R.pageUrl(c.slug);
  const shareScreen = async (req, res, extra = {}) => {
    const c = companies.byId(req.company.id);
    const qrSvg = await QRCode.toString(`${liveUrl(c)}?s=qr`, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    res.status(extra.errors?.length ? 422 : 200).send(V.sharePage({ company: c, url: liveUrl(c), qrSvg, user: req.user, csrf: req.csrf, justDeployed: req.query.live === '1' && c.status === 'live', msg: flashOf(req), ...extra }));
  };
  appR.get('/share', wrap((req, res) => shareScreen(req, res)));
  appR.get('/qr.svg', wrap(async (req, res) => {
    res.type('image/svg+xml').send(await QRCode.toString(`${liveUrl(req.company)}?s=qr`, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' }));
  }));
  appR.get('/qr.png', wrap(async (req, res) => {
    res.type('png').send(await QRCode.toBuffer(`${liveUrl(req.company)}?s=qr`, { width: 1024, margin: 2, errorCorrectionLevel: 'M' }));
  }));

  // ----- Settings -----
  const settings = (req, res, extra = {}) => res.status(extra.errors?.length ? 422 : 200).send(V.settingsPage({ company: companies.byId(req.company.id), user: req.user, csrf: req.csrf, ...extra }));
  appR.get('/settings', (req, res) => settings(req, res, { msg: flashOf(req) }));
  appR.post('/settings/slug', (req, res) => {
    const c = req.company, slug = toSlug(req.body.slug);
    const prob = slugProblem(slug) || (companies.slugTaken(slug, c.id) ? `“${slug}” is already used. Try ${suggestSlug(slug, x => companies.slugTaken(x, c.id))}.` : '');
    const fromShare = req.body.back === 'share';
    if (prob) return fromShare ? shareScreen(req, res, { errors: [prob], slugValue: req.body.slug }) : settings(req, res, { errors: [prob], slugValue: req.body.slug });
    if (slug !== c.slug) {
      const old = companies.setSlug(c.id, slug, !!pages.get(c.id).live_json);
      companies.update(c.id, { flagged: c.flagged || (looksRisky(slug) ? 1 : 0) });
      audit.log(req.user.id, 'slug_change', c.id, { from: old, to: slug });
    }
    res.redirect(fromShare ? `${BASE}/app/share?m=slug` : `${BASE}/app/settings?m=slug`);
  });
  // Live check while typing an address (share and settings screens).
  appR.get('/slug-check', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const c = req.company, slug = toSlug(req.query.slug);
    if (slug === c.slug) return res.json({ slug, state: 'same' });
    const bad = slugProblem(slug);
    if (bad) return res.json({ slug, state: 'bad', msg: bad });
    if (companies.slugTaken(slug, c.id)) return res.json({ slug, state: 'taken', msg: `“${slug}” is already used. Try ${suggestSlug(slug, x => companies.slugTaken(x, c.id))}.` });
    res.json({ slug, state: 'free' });
  });
  appR.post('/settings/company', (req, res) => {
    const c = req.company, name = s(req.body.name, 80);
    if (name.length < 2) return settings(req, res, { errors: ['Enter your company name.'] });
    companies.update(c.id, { name, city: s(req.body.city, 60), category: CATEGORIES.some(x => x[0] === req.body.category) ? req.body.category : c.category, flagged: c.flagged || (looksRisky(name) ? 1 : 0) });
    res.redirect(`${BASE}/app/settings?m=saved`);
  });
  appR.post('/settings/password', (req, res) => {
    const a = accounts.byId(req.user.id), errors = [];
    if (!A.verifyPassword(req.body.current, a.password_hash)) errors.push('Your current password is wrong.');
    const pp = A.passwordProblem(req.body.next); if (pp) errors.push(`New password: ${pp}`);
    if (errors.length) return settings(req, res, { errors });
    accounts.setPassword(a.id, A.hashPassword(req.body.next));
    A.startSession(res, a.id);
    res.redirect(`${BASE}/app/settings?m=password`);
  });

  // ---------------------------------------------------------------- Staff admin
  const adm = express.Router();
  adm.use((req, res, next) => {
    if (!req.user) return res.redirect(`${BASE}/login?next=${encodeURIComponent(req.originalUrl.slice(0, 200))}`);
    if (req.user.role !== 'staff') return res.status(403).send(V.message('Not allowed', 'This part is for the Maalbecho team only.', [`${BASE}/app/`, 'Back to my page'], req.user));
    next();
  });
  const companyOr404 = (req, res) => { const c = companies.byId(Number(req.params.id)); if (!c) res.status(404).send(V.message('Not found', 'No such company.', [`${BASE}/admin/`, 'All companies'], req.user)); return c; };
  adm.get('/', (req, res) => {
    const q = s(req.query.q, 80), status = String(req.query.status || ''), flagged = req.query.flagged === '1', recent = req.query.recent === '1';
    res.send(V.adminList({ rows: companies.adminList({ q, status, flagged, recent }), q, status, flagged, recent, user: req.user, csrf: req.csrf, failedMail: outbox.failedCount(), msg: req.query.m === 'deleted' ? { text: 'Deleted.' } : null }));
  });
  adm.get('/companies/:id', (req, res) => {
    const c = companyOr404(req, res); if (!c) return;
    res.send(V.adminCompany({ c, owner: accounts.byId(c.account_id), pageRow: pages.get(c.id), reportsList: reports.forCompany(c.id), leadCount: leads.list(c.id).length, user: req.user, csrf: req.csrf,
      msg: req.query.m ? { text: 'Done.' } : null }));
  });
  adm.get('/companies/:id/preview', (req, res) => {
    const c = companyOr404(req, res); if (!c) return;
    res.set({ 'Content-Security-Policy': STAFF_PREVIEW_CSP });
    res.type('html').send(R.renderPage({ company: c, page: draftOf(c), preview: true }));
  });
  adm.post('/companies/:id/stop', (req, res) => {
    const c = companyOr404(req, res); if (!c) return;
    const reason = s(req.body.reason, 300) || 'Breaks the Maalbecho rules.';
    companies.setStatus(c.id, 'stopped', reason);
    audit.log(req.user.id, 'stop', c.id, { reason });
    M.sendStopped(accounts.byId(c.account_id).email, c, reason);
    res.redirect(`${BASE}/admin/companies/${c.id}?m=1`);
  });
  adm.post('/companies/:id/unstop', (req, res) => {
    const c = companyOr404(req, res); if (!c) return;
    if (c.status === 'stopped') { companies.setStatus(c.id, 'draft'); audit.log(req.user.id, 'unstop', c.id); }
    res.redirect(`${BASE}/admin/companies/${c.id}?m=1`);
  });
  adm.post('/companies/:id/flag', (req, res) => {
    const c = companyOr404(req, res); if (!c) return;
    companies.update(c.id, { flagged: req.body.on === '1' ? 1 : 0 });
    audit.log(req.user.id, req.body.on === '1' ? 'flag' : 'unflag', c.id);
    res.redirect(`${BASE}/admin/companies/${c.id}?m=1`);
  });
  adm.post('/companies/:id/toggle-account', (req, res) => {
    const c = companyOr404(req, res); if (!c) return;
    const owner = accounts.byId(c.account_id);
    if (owner.id !== req.user.id) { accounts.setActive(owner.id, !owner.active); audit.log(req.user.id, owner.active ? 'disable_account' : 'enable_account', c.id); }
    res.redirect(`${BASE}/admin/companies/${c.id}?m=1`);
  });
  adm.post('/companies/:id/delete', (req, res) => {
    const c = companyOr404(req, res); if (!c) return;
    const owner = accounts.byId(c.account_id);
    if (owner.role === 'staff') companies.delete(c.id); else accounts.delete(owner.id); // cascades to company, page, leads, stats, reports
    removeCompanyFiles(c.id);
    audit.log(req.user.id, 'delete', null, { company: c.name, slug: c.slug, email: owner.email });
    res.redirect(`${BASE}/admin/?m=deleted`);
  });
  adm.get('/reports', (req, res) => res.send(V.adminReports({ rows: reports.open(), user: req.user, csrf: req.csrf })));
  adm.post('/reports/:id/close', (req, res) => { reports.close(Number(req.params.id)); res.redirect(req.get('referer') && new URL(req.get('referer')).pathname.startsWith(`${BASE}/admin`) ? new URL(req.get('referer')).pathname : `${BASE}/admin/reports`); });
  adm.get('/audit', (req, res) => res.send(V.adminAudit({ rows: audit.recent(), user: req.user, csrf: req.csrf })));

  acc.use('/app', appR);
  acc.use('/admin', adm);
  app.use(BASE, acc);

  // ---------------------------------------------------------------- Public company pages
  const pub = express.Router({ strict: true });
  pub.use(express.urlencoded({ extended: false, limit: '20kb' }));
  pub.use(express.json({ limit: '20kb' }));
  pub.use(express.text({ limit: '2kb', type: 'text/plain' }));
  const notFound = res => res.status(404).set('Cache-Control', 'no-store').type('html').send(R.notFoundPage());
  const sendHtml = (req, res, v) => {
    res.set({ ETag: v.etag, 'Cache-Control': 'public, max-age=60', 'Content-Security-Policy': PUBLIC_CSP });
    if (req.headers['if-none-match'] === v.etag) return res.status(304).end();
    res.type('html').send(v.html);
  };
  // Resolve a slug to a live company (or answer 301 / 404 / 410 for the page itself).
  const liveCompany = (req, res, { pageRequest = false } = {}) => {
    const slug = String(req.params.slug || '');
    const c = /^[a-z0-9-]{3,60}$/.test(slug) ? companies.bySlug(slug) : null;
    if (!c) {
      const to = /^[a-z0-9-]{3,60}$/.test(slug) && companies.redirectTarget(slug);
      if (to && pageRequest) { res.redirect(301, `${R.pageUrl(to)}${req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`); return null; }
      notFound(res); return null;
    }
    if (c.status === 'stopped') { res.status(410).set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }).type('html').send(R.stoppedPage()); return null; }
    const row = pages.get(c.id);
    if (c.status !== 'live' || !row.live_json) { notFound(res); return null; }
    return { c, row };
  };

  pub.get('/', (req, res) => notFound(res));
  pub.get('/:slug', (req, res) => res.redirect(301, `${PUBLIC_BASE}/${encodeURIComponent(req.params.slug)}/`));
  pub.get('/:slug/', (req, res) => {
    const x = liveCompany(req, res, { pageRequest: true }); if (!x) return;
    const { c, row } = x;
    const v = cachedPage(`${c.id}:${row.live_rev}:${c.slug}:${c.name}`, () => R.renderPage({ company: c, page: liveOf(c, row), ogUrl: `${SITE_URL}${R.pageUrl(c.slug)}og.png?v=${row.live_rev}` }));
    sendHtml(req, res, v);
  });
  pub.get('/:slug/og.png', wrap(async (req, res) => {
    const x = liveCompany(req, res); if (!x) return;
    const { c, row } = x, page = liveOf(c, row);
    const file = await ogImage({ companyId: c.id, rev: row.live_rev, name: c.name, line: section(page, 'hero').data.text, city: page.contact.city, logo: page.brand.logo, accent: page.look.accent });
    res.set('Cache-Control', 'public, max-age=86400').sendFile(file);
  }));

  // Lead form + product Enquire.
  const leadInput = (req, c, page) => {
    const b = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
    const ts = Number(b._ts), errors = [];
    if (b.website) return { spam: true };
    if (!Number.isFinite(ts) || Date.now() - ts < FORM_MIN_MS || Date.now() - ts > 86400e3) errors.push('Please reload the page and try again.');
    const name = s(b.name, 80), phone = cleanPhone(b.phone), email = b.email ? cleanEmail(b.email) : '';
    if (name.length < 2) errors.push('Please enter your name.');
    if (!phone) errors.push('Please enter a valid mobile number.');
    if (b.email && !email) errors.push('Please check the email address.');
    const prod = page ? products(page).find(p => p.id === String(b.product_id || '')) : null;
    return { errors, lead: { company_id: c.id, name, phone, email, message: cleanMulti(b.message, 1000), product_id: prod?.id || '', product_name: prod?.name || '',
      kind: KINDS.has(b.kind) ? (b.kind === 'enquire' && !prod ? 'form' : b.kind) : 'form', src: SOURCES.has(b.src) ? b.src : 'direct', utm_json: '{}', ip_hash: ipHash(req, SESSION_SECRET) } };
  };
  const saveLead = (c, page, lead) => {
    leads.insert(lead);
    stats.bump(c.id, 'lead', lead.src);
    const owner = accounts.byId(c.account_id);
    M.sendLead(page.contact.email || owner.email, c, lead, LEADS_COPY_TO);
  };
  const tooManyLeads = (req, c) => LIMITS.lead.hit(`${ipOf(req)}:${c.id}`) || leads.countToday(c.id) >= L(200);

  pub.post('/:slug/enquiry', (req, res) => {
    const x = liveCompany(req, res); if (!x) return;
    const { c, row } = x, page = liveOf(c, row);
    const r = leadInput(req, c, page);
    if (r.spam) return res.json({ ok: true });
    if (r.errors.length) return res.status(422).json({ ok: false, error: r.errors[0] });
    if (tooManyLeads(req, c)) return res.status(429).json({ ok: false, error: 'Too many enquiries. Please call or WhatsApp instead.' });
    saveLead(c, page, r.lead);
    res.json({ ok: true });
  });
  pub.post('/:slug/brochure', (req, res) => {
    const x = liveCompany(req, res); if (!x) return;
    const { c, row } = x, page = liveOf(c, row);
    const r = leadInput(req, c, page);
    if (r.spam) return res.json({ ok: true, url: R.pageUrl(c.slug) });
    if (r.errors.length) return res.status(422).json({ ok: false, error: r.errors[0] });
    if (tooManyLeads(req, c)) return res.status(429).json({ ok: false, error: 'Too many requests. Please try again later.' });
    saveLead(c, page, { ...r.lead, kind: 'brochure', message: r.lead.message || 'Downloaded the brochure' });
    res.json({ ok: true, url: `${R.pageUrl(c.slug)}brochure?k=${A.signValue(String(c.id), 30 * 60e3)}` });
  });
  pub.get('/:slug/brochure', (req, res) => {
    const x = liveCompany(req, res); if (!x) return;
    const { c, row } = x;
    if (A.readSigned(req.query.k) !== String(c.id)) return res.redirect(`${R.pageUrl(c.slug)}#products`);
    res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': PUBLIC_CSP }).type('html').send(R.renderBrochure({ company: c, page: liveOf(c, row) }));
  });

  // Visit / click counter (navigator.sendBeacon).
  pub.post('/:slug/e', (req, res) => {
    res.status(204).end();
    if (BOT.test(req.get('user-agent') || '')) return;
    const slug = String(req.params.slug);
    const c = /^[a-z0-9-]{3,60}$/.test(slug) ? companies.bySlug(slug) : null;
    if (!c || c.status !== 'live') return;
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
    const t = ['view', 'wa', 'call', 'enquire'].includes(b?.t) ? b.t : null, src = SOURCES.has(b?.s) ? b.s : 'direct';
    if (!t) return;
    const key = `${ipOf(req)}:${c.id}:${t}`;
    if ((t === 'view' ? LIMITS.view : LIMITS.click).hit(key)) return;
    stats.bump(c.id, t, src);
  });

  // Report this page.
  pub.get('/:slug/report', (req, res) => {
    const c = companies.bySlug(String(req.params.slug));
    if (!c) return notFound(res);
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': PUBLIC_CSP }).type('html').send(R.reportPage({ company: c, token: A.formToken('report') }));
  });
  pub.post('/:slug/report', (req, res) => {
    const c = companies.bySlug(String(req.params.slug));
    if (!c) return notFound(res);
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': PUBLIC_CSP }).type('html');
    const b = req.body || {}, reason = s(b.reason, 80);
    const again = error => res.status(422).send(R.reportPage({ company: c, error, token: A.formToken('report') }));
    if (b.website) return res.send(R.reportPage({ company: c, sent: true }));
    const tp = A.formTokenProblem(b._ft, 'report'); if (tp) return again(tp);
    if (!reason) return again('Please choose what is wrong.');
    if (LIMITS.report.hit(ipOf(req))) return again('Too many reports. Please try again later.');
    const r = { company_id: c.id, reason, message: cleanMulti(b.message, 1500), reporter_email: cleanEmail(b.email), ip_hash: ipHash(req, SESSION_SECRET) };
    reports.add(r);
    M.sendReport(c, r);
    res.send(R.reportPage({ company: c, sent: true }));
  });

  app.use(PUBLIC_BASE, pub);
  app.get(PUBLIC_BASE, (req, res) => res.redirect(301, `${PUBLIC_BASE}/`));
  app.get('/sitemap-manufacturers.xml', (req, res) => res.set('Cache-Control', 'public, max-age=600').type('application/xml').send(R.sitemapXml(companies.live())));

  // ---------------------------------------------------------------- Errors
  app.use((req, res) => res.status(404).type('html').send(R.notFoundPage()));
  app.use((err, req, res, _next) => {
    if (err.type === 'entity.too.large') return res.status(413).type('text').send('Too much data.');
    if (err.type === 'entity.parse.failed') return res.status(400).type('text').send('Bad request.');
    console.error(err);
    res.status(500).type('text').send('Something went wrong. Please try again.');
  });
  return app;
}

// ---------- CSV (Excel-safe: cells that start with = + - @ are prefixed so they are never run as formulas) ----------
export function csvCell(v) {
  let t = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}
export function leadsCsv(rows) {
  const head = ['Date (IST)', 'Name', 'Phone', 'Email', 'Product', 'Message', 'Type', 'Source', 'Status'];
  const ist = d => new Date(new Date(d.replace(' ', 'T') + 'Z').getTime() + 5.5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const lines = rows.map(l => [ist(l.created_at), l.name, l.phone, l.email, l.product_name, l.message, l.kind, V.srcLabel(l.src), l.status].map(csvCell).join(','));
  return '﻿' + [head.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n';
}

export function startBackground() {
  M.startWorker();
  setInterval(() => { sessions.purge(); tokens.purge(); }, 3600e3).unref();
}
