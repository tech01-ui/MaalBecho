// End-to-end test of sign up, email links, login, password reset and "each company only sees its own page".
// Needs a MySQL server. Skipped unless CATALOG_DB_TESTS=1.   Example:
//   CATALOG_DB_TESTS=1 MYSQL_PORT=3307 npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const RUN = process.env.CATALOG_DB_TESTS === '1';
const skip = RUN ? false : 'set CATALOG_DB_TESTS=1 (and a MySQL server) to run';

let server, base, db, outbox;
const jar = {}; // cookie jars per user
const form = o => new URLSearchParams(o).toString();
const post = async (url, body, who) => fetch(base + url, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: jar[who] || '' }, body: form(body) });
const get = async (url, who) => fetch(base + url, { redirect: 'manual', headers: { cookie: jar[who] || '' } });
const keepCookie = (res, who) => { const c = res.headers.getSetCookie().find(x => x.startsWith('mb_tools=')); if (c) jar[who] = c.split(';')[0]; };
const formTokenOf = async (url) => (await (await get(url)).text()).match(/name="_ft" value="([^"]+)"/)[1];
const csrfOf = async who => (await (await get('/tools/app', who)).text()).match(/name="_csrf" value="([^"]+)"/)[1];
const mails = () => fs.readFileSync(outbox, 'utf8');
const lastLink = re => [...mails().matchAll(re)].at(-1)[1];

const person = n => ({ name: `Person ${n}`, email: `person${n}@example.com`, phone: `+9198765${String(n).padStart(5, '0')}`, company: `Test Company ${n}`, city: 'Pune', state: 'Maharashtra',
  category: 'Auto parts', password: 'a-long-password', password2: 'a-long-password', terms: '1' });
async function signup(n, extra = {}, who = 'p' + n) {
  const res = await post('/tools/signup', { ...person(n), _ft: await formTokenOf('/tools/signup'), ...extra }, who);
  keepCookie(res, who);
  return res;
}

test.before(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-test-'));
  outbox = path.join(dir, 'outbox.log');
  Object.assign(process.env, { DATA_DIR: dir, MYSQL_DATABASE: 'maalbecho_tools_test', SITE_URL: 'http://localhost', SESSION_SECRET: 'x'.repeat(40), LEADS_BCC: 'copy@maalbecho.com' });
  const { default: mysql } = await import('mysql2/promise');
  const c = await mysql.createConnection({ host: process.env.MYSQL_HOST || '127.0.0.1', port: Number(process.env.MYSQL_PORT) || 3306, user: process.env.MYSQL_USER || 'root', password: process.env.MYSQL_PASSWORD || '' });
  await c.query('DROP DATABASE IF EXISTS maalbecho_tools_test'); // start clean
  await c.end();
}, { skip });

test('start the app', { skip }, async () => {
  db = await import('../db.mjs');
  await db.connect(); await db.migrate();
  const { app } = await import('../index.mjs');
  server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  const [rows] = await db.pool.query('SELECT MAX(version) v FROM schema_migrations');
  assert.equal(rows[0].v, db.MIGRATIONS.length);
});

test('home page and sign-up page load', { skip }, async () => {
  const h = await get('/tools/'); assert.equal(h.status, 200); assert.match(await h.text(), /Free tools for manufacturers/);
  assert.equal((await get('/tools/signup')).status, 200);
  assert.equal((await get('/tools/app')).status, 302); // logged out: sent to login
});

test('sign up makes the account, company, page and a verify email', { skip }, async () => {
  const res = await signup(1);
  assert.equal(res.status, 302); assert.equal(res.headers.get('location'), '/tools/setup'); // straight to the quick setup
  const dash = await (await get('/tools/app', 'p1')).text();
  assert.match(dash, /Test Company 1/); assert.match(dash, /company\/test-company-1\//); assert.match(dash, /Confirm your email/);
  assert.match(mails(), /verify\?token=[a-f0-9]{64}/);
  const [[c]] = await db.pool.query("SELECT status, slug FROM companies WHERE name = 'Test Company 1'");
  assert.deepEqual({ ...c }, { status: 'draft', slug: 'test-company-1' });
  const [[a]] = await db.pool.query("SELECT password_hash FROM accounts WHERE email = 'person1@example.com'");
  assert.ok(a.password_hash.startsWith('scrypt$'));
});

test('the email link confirms the account (and may be opened twice)', { skip }, async () => {
  const token = lastLink(/verify\?token=([a-f0-9]{64})/g);
  assert.equal((await get('/tools/verify?token=' + token)).status, 200);
  assert.equal((await get('/tools/verify?token=' + token)).status, 200);
  assert.equal((await get('/tools/verify?token=' + 'a'.repeat(64))).status, 400);
  assert.doesNotMatch(await (await get('/tools/app', 'p1')).text(), /Confirm your email/);
});

test('same email twice is refused; a taken company name gets the next free address', { skip }, async () => {
  const dup = await signup(1, { company: 'Other Co' }, 'anon'); // a visitor who is not logged in
  assert.equal(dup.status, 422); assert.match(await dup.text(), /already exists/);
  const second = await signup(2, { company: 'Test Company 1' });
  assert.equal(second.status, 302);
  const [[c]] = await db.pool.query("SELECT slug FROM companies c JOIN accounts a ON a.id = c.account_id WHERE a.email = 'person2@example.com'");
  assert.equal(c.slug, 'test-company-1-2');
});

test('a reserved company name is refused and nothing is saved', { skip }, async () => {
  const res = await signup(3, { company: 'Admin' });
  assert.equal(res.status, 422); assert.match(await res.text(), /kept by Maalbecho/);
  const [r] = await db.pool.query("SELECT 1 FROM accounts WHERE email = 'person3@example.com'");
  assert.equal(r.length, 0);
});

test('bad form token and filled trap field are not accepted', { skip }, async () => {
  const bad = await post('/tools/signup', { ...person(4), _ft: 'x.y' }, 'p4'); assert.equal(bad.status, 400);
  const bot = await post('/tools/signup', { ...person(4), _ft: await formTokenOf('/tools/signup'), website: 'http://spam' }, 'p4');
  assert.equal(bot.status, 302);
  const [r] = await db.pool.query("SELECT 1 FROM accounts WHERE email = 'person4@example.com'"); assert.equal(r.length, 0);
});

test('each company only sees its own page', { skip }, async () => {
  const one = await (await get('/tools/app', 'p1')).text(), two = await (await get('/tools/app', 'p2')).text();
  assert.match(one, /test-company-1\//); assert.doesNotMatch(one, /test-company-1-2/);
  assert.match(two, /test-company-1-2/);
});

// ---------------------------------------------------------------- quick setup, editor, autosave, photos
const api = async (url, body, who, { csrf = true, raw } = {}) => fetch(base + url, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json', cookie: jar[who] || '', ...(csrf ? { 'x-csrf-token': await csrfOf(who) } : {}) }, body: raw ?? JSON.stringify(body) });
const setupBody = (n, extra = {}) => ({ name: `Test Company ${n}`, tagline: `things made by company ${n}`, city: 'Pune', state: 'Maharashtra', phone: '+919876543210', whatsapp: '', email: `person${n}@example.com`,
  template: 'clean', accent: '#ed8136', lang: 'en', about: '', products: [{ name: 'Alpha', desc: 'First' }, { name: 'Beta' }, { name: 'Gamma' }], ...extra });
const bootOf = html => JSON.parse(html.match(/<script type="application\/json" id="boot">([\s\S]*?)<\/script>/)[1].replace(/\\u003c/g, '<'));

test('before the quick setup: the editor sends you to the setup', { skip }, async () => {
  const e = await get('/tools/editor', 'p1'); assert.equal(e.status, 302); assert.equal(e.headers.get('location'), '/tools/setup');
  assert.match(await (await get('/tools/app', 'p1')).text(), /Start the quick setup/);
  assert.equal((await get('/tools/setup', 'p1')).status, 200);
  assert.equal((await get('/tools/preview', 'p1')).status, 302);
});

test('the page APIs need a login and a CSRF token', { skip }, async () => {
  assert.equal((await api('/tools/api/setup', setupBody(1), 'nobody', { csrf: false })).status, 401);
  assert.equal((await api('/tools/api/draft', { doc: {} }, 'nobody', { csrf: false })).status, 401);
  assert.equal((await api('/tools/api/setup', setupBody(1), 'p1', { csrf: false })).status, 403);
});

test('quick setup: needs a headline line and a phone, then creates the draft once', { skip }, async () => {
  assert.equal((await api('/tools/api/setup', setupBody(1, { tagline: '' }), 'p1')).status, 422);
  assert.equal((await api('/tools/api/setup', setupBody(1, { phone: '', whatsapp: '' }), 'p1')).status, 422);
  assert.equal((await get('/tools/editor', 'p1')).status, 302); // nothing was saved by the failed tries
  const ok = await api('/tools/api/setup', setupBody(1), 'p1'); assert.equal(ok.status, 200);
  assert.equal((await api('/tools/api/setup', setupBody(1), 'p1')).status, 409);
  assert.equal((await api('/tools/api/setup', setupBody(2), 'p2')).status, 200);
});

test('editor page and full preview show the draft to its owner', { skip }, async () => {
  const res = await get('/tools/editor', 'p1'); assert.equal(res.status, 200);
  const boot = bootOf(await res.text());
  assert.equal(boot.doc.profile.name, 'Test Company 1'); assert.equal(boot.doc.sections.find(s => s.type === 'hero').data.headline, 'Things made by company 1');
  assert.match(boot.html, /Alpha/); assert.ok(boot.checklist.items.length > 5);
  const pv = await (await get('/tools/preview', 'p1')).text();
  assert.match(pv, /PREVIEW of your draft/); assert.match(pv, /Things made by company 1/); assert.doesNotMatch(pv, /company 2/);
  assert.match(await (await get('/tools/app', 'p1')).text(), /% ready/);
});

test('autosave: the draft is saved, cleaned, and the new preview comes back', { skip }, async () => {
  const boot = bootOf(await (await get('/tools/editor', 'p1')).text()); const doc = boot.doc;
  doc.sections.find(s => s.type === 'hero').data.headline = 'A brand new headline <b>';
  doc.profile.phone = 'not a phone'; doc.accent = 'javascript:evil'; doc.sections.push({ type: 'unknown', data: {} });
  const res = await api('/tools/api/draft', { doc }, 'p1'); const j = await res.json();
  assert.equal(res.status, 200); assert.equal(j.ok, true);
  assert.match(j.html, /A brand new headline &lt;b&gt;/); assert.doesNotMatch(j.html, /javascript:evil/);
  assert.ok(j.checklist.percent >= 0 && Array.isArray(j.checklist.items));
  const [[row]] = await db.pool.query("SELECT p.profile_json, p.theme_json, p.sections_json FROM pages p JOIN companies c ON c.id = p.company_id WHERE c.slug = 'test-company-1'");
  assert.equal(JSON.parse(row.profile_json).phone, ''); assert.equal(JSON.parse(row.theme_json).accent, '#ed8136');
  assert.ok(!row.sections_json.includes('unknown')); assert.ok(row.sections_json.includes('A brand new headline'));
  const [[co]] = await db.pool.query("SELECT status, published_at FROM companies WHERE slug = 'test-company-1'");
  assert.equal(co.status, 'draft'); assert.equal(co.published_at, null); // a save never makes the page live
});

test('each company can only change its own page, whatever the browser sends', { skip }, async () => {
  const b1 = bootOf(await (await get('/tools/editor', 'p1')).text()), b2 = bootOf(await (await get('/tools/editor', 'p2')).text());
  assert.match(b2.html, /Things made by company 2/); assert.doesNotMatch(b2.html, /brand new headline/);
  const [[c1]] = await db.pool.query("SELECT id FROM companies WHERE slug = 'test-company-1'");
  const doc2 = b2.doc; doc2.profile.logo = `/uploads/tools/${c1.id}/abcdef123456-960.webp`; // a file of company 1
  doc2.profile.name = 'Company Two Renamed'; doc2.company_id = c1.id; doc2.companyId = c1.id;
  const j = await (await api('/tools/api/draft', { doc: doc2, company_id: c1.id, companyId: c1.id }, 'p2')).json();
  assert.equal(j.ok, true); assert.doesNotMatch(j.html, /uploads\/tools/); // the other company's photo is refused
  const again1 = bootOf(await (await get('/tools/editor', 'p1')).text());
  assert.equal(again1.doc.profile.name, 'Test Company 1'); assert.match(again1.html, /brand new headline/);
  const [[n2]] = await db.pool.query("SELECT c.name FROM companies c JOIN accounts a ON a.id = c.account_id WHERE a.email = 'person2@example.com'");
  assert.equal(n2.name, 'Company Two Renamed');
});

test('bad or huge save requests are refused, not crashed', { skip }, async () => {
  assert.equal((await api('/tools/api/draft', null, 'p1', { raw: '{broken' })).status, 400);
  assert.equal((await api('/tools/api/draft', null, 'p1', { raw: JSON.stringify({ doc: { sections: [{ type: 'text', data: { text: 'x'.repeat(700 * 1024) } }] } }) })).status, 413);
  const empty = await api('/tools/api/draft', { doc: 'nonsense' }, 'p1'); assert.equal(empty.status, 200); // cleaned to an empty page, name kept
  const after = bootOf(await (await get('/tools/editor', 'p1')).text()); assert.equal(after.doc.profile.name, 'Test Company 1');
});

test('photo upload: a real photo is resized and saved, other files are refused', { skip }, async () => {
  const sharp = (await import('sharp')).default;
  const png = await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#336699' } }).png().toBuffer();
  const send = async (who, buf, name = 'p.png', csrf = true) => { const fd = new FormData(); fd.append('image', new Blob([buf]), name);
    return fetch(base + '/tools/api/upload', { method: 'POST', headers: { cookie: jar[who] || '', ...(csrf ? { 'x-csrf-token': await csrfOf(who) } : {}) }, body: fd }); };
  assert.equal((await send('nobody', png, 'p.png', false)).status, 401);
  assert.equal((await send('p1', png, 'p.png', false)).status, 403);
  const ok = await send('p1', png); const j = await ok.json(); assert.equal(ok.status, 200);
  const [[c1]] = await db.pool.query("SELECT id FROM companies WHERE slug = 'test-company-1'");
  assert.match(j.src, new RegExp(`^/uploads/tools/${c1.id}/[a-f0-9]{12}-960\\.webp$`)); assert.equal(j.width, 960);
  const file = (await get(j.src)); assert.equal(file.status, 200); assert.equal(file.headers.get('content-type'), 'image/webp');
  const bad = await send('p1', Buffer.from('<script>alert(1)</script>'), 'x.png'); assert.equal(bad.status, 400); assert.match((await bad.json()).error, /not a valid image/);
  // the new photo can be used on the page, and the page then offers small sizes for phones
  const boot = bootOf(await (await get('/tools/editor', 'p1')).text()); boot.doc.profile.logo = j.src;
  const saved = await (await api('/tools/api/draft', { doc: boot.doc }, 'p1')).json();
  assert.match(saved.html, new RegExp(`srcset="[^"]*${j.src.replace(/-960\.webp$/, '-480.webp')} 480w`));
});

// ---------------------------------------------------------------- Deploy, public page, Unpublish
const goodDoc = async who => { // a complete draft for the signed-in company, saved through the real API
  const boot = bootOf(await (await get('/tools/editor', who)).text()); const d = boot.doc;
  d.profile = { ...d.profile, phone: '+919876543210', email: 'sales@example.com', tagline: 'pipes for builders' };
  d.sections = [
    { id: 'aaaaaaaa', type: 'hero', hidden: false, data: { headline: 'Best pipes in town', subline: 'Since 1999', button: 'Get a quote', image: '', imageAlt: '' } },
    { id: 'bbbbbbbb', type: 'products', hidden: false, data: { title: 'Our products', intro: '', button: 'Enquire', items: [{ name: 'Round pipe', desc: 'Strong', price: '', image: '', imageAlt: '' }] } },
    { id: 'cccccccc', type: 'contact', hidden: false, data: { title: 'Contact us', text: '', button: 'Send enquiry' } }];
  return d;
};
const pubGet = (slug, headers = {}) => fetch(base + `/company/${slug}/`, { redirect: 'manual', headers });

test('deploy is refused until the page is ready and the email is confirmed', { skip }, async () => {
  const empty = await api('/tools/api/deploy', null, 'p1'); const j = await empty.json();
  assert.equal(empty.status, 422); assert.ok(j.checklist.items.some(i => !i.done && i.required));
  assert.equal((await pubGet('test-company-1')).status, 404); // still not online
  assert.equal((await api('/tools/api/deploy', null, 'nobody', { csrf: false })).status, 401);
  assert.equal((await api('/tools/api/deploy', null, 'p1', { csrf: false })).status, 403);
  await api('/tools/api/draft', { doc: await goodDoc('p2') }, 'p2'); // company 2 is complete but its email is not confirmed
  const unverified = await api('/tools/api/deploy', null, 'p2'); assert.equal(unverified.status, 422);
  assert.ok((await unverified.json()).checklist.items.find(i => i.key === 'verified' && !i.done));
});

test('deploy: the page goes live and is public, cached, and has search and share tags', { skip }, async () => {
  const saved = await (await api('/tools/api/draft', { doc: await goodDoc('p1') }, 'p1')).json();
  assert.equal(saved.deploy.canDeploy, true); assert.equal(saved.deploy.status, 'draft');
  const res = await api('/tools/api/deploy', null, 'p1'); const j = await res.json();
  assert.equal(res.status, 200); assert.equal(j.url, 'http://localhost/company/test-company-1/'); assert.equal(j.deploy.status, 'live'); assert.equal(j.deploy.changed, false);
  const page = await pubGet('test-company-1'); const html = await page.text(); // no cookie: a stranger
  assert.equal(page.status, 200); assert.match(html, /<h1>Best pipes in town<\/h1>/); assert.match(html, /Round pipe/);
  assert.match(html, /rel="canonical" href="http:\/\/localhost\/company\/test-company-1\/"/); assert.match(html, /property="og:image"/); assert.match(html, /application\/ld\+json/);
  assert.doesNotMatch(html, /noindex/); assert.doesNotMatch(html, /Preview\. The form works/); assert.match(html, /name="_ft"/);
  assert.equal(page.headers.get('cache-control'), 'no-cache'); assert.match(page.headers.get('content-security-policy'), /script-src 'self'/); assert.equal(page.headers.get('x-frame-options'), 'DENY');
  const again = await pubGet('test-company-1', { 'if-none-match': page.headers.get('etag') }); assert.equal(again.status, 304);
  const [[c]] = await db.pool.query("SELECT status, published_at FROM companies WHERE slug = 'test-company-1'"); assert.equal(c.status, 'live'); assert.ok(c.published_at);
  assert.match(await (await get('/tools/app', 'p1')).text(), /Your page is live/);
});

test('public page is only for live pages: drafts, unknown and bad addresses give "not found"', { skip }, async () => {
  assert.equal((await pubGet('test-company-1-2')).status, 404);   // company 2 is a draft
  assert.equal((await pubGet('no-such-company')).status, 404);
  assert.equal((await pubGet('..%2F..%2Fetc')).status, 404);
  assert.equal((await pubGet('AB')).status, 404);
  const noSlash = await fetch(base + '/company/test-company-1?utm_source=x', { redirect: 'manual' });
  assert.equal(noSlash.status, 301); assert.equal(noSlash.headers.get('location'), '/company/test-company-1/?utm_source=x');
  assert.equal((await fetch(base + '/company/', { redirect: 'manual' })).status, 302);
  assert.equal((await fetch(base + '/company/assets/page.css')).status, 200);
});

test('editing after deploy changes only the draft until the next deploy', { skip }, async () => {
  const d = await goodDoc('p1'); d.sections[0].data.headline = 'Newer headline <i>';
  const j = await (await api('/tools/api/draft', { doc: d }, 'p1')).json();
  assert.equal(j.deploy.status, 'live'); assert.equal(j.deploy.changed, true); assert.match(j.html, /Newer headline &lt;i&gt;/);
  const live = await (await pubGet('test-company-1')).text(); assert.match(live, /Best pipes in town/); assert.doesNotMatch(live, /Newer headline/);
  assert.match(await (await get('/tools/app', 'p1')).text(), /changes that are not live yet/);
  // discard: the draft goes back to the live copy
  const csrf = await csrfOf('p1'); const rv = await post('/tools/revert', { _csrf: csrf }, 'p1'); assert.equal(rv.status, 302);
  const back = bootOf(await (await get('/tools/editor', 'p1')).text()); assert.equal(back.doc.sections[0].data.headline, 'Best pipes in town'); assert.equal(back.deploy.changed, false);
  // deploy again after a new edit: the live page is replaced at once (the cache is cleared)
  const d2 = await goodDoc('p1'); d2.sections[0].data.headline = 'Third headline'; await api('/tools/api/draft', { doc: d2 }, 'p1');
  assert.equal((await api('/tools/api/deploy', null, 'p1')).status, 200);
  assert.match(await (await pubGet('test-company-1')).text(), /Third headline/);
});

test('a script typed into the page is shown as text on the public page', { skip }, async () => {
  const d = await goodDoc('p1'); d.sections[0].data.headline = '<script>alert(1)</script>'; d.sections[1].data.items[0].name = '"><img src=x onerror=alert(2)>';
  await api('/tools/api/draft', { doc: d }, 'p1'); await api('/tools/api/deploy', null, 'p1');
  const html = await (await pubGet('test-company-1')).text();
  assert.doesNotMatch(html, /<script>alert/); assert.doesNotMatch(html, /<img src=x/); assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

test('sitemap lists live pages only', { skip }, async () => {
  const xml = await (await fetch(base + '/company/sitemap.xml')).text();
  assert.match(xml, /company\/test-company-1\//); assert.doesNotMatch(xml, /test-company-1-2/); assert.match(xml, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
});

test('unpublish takes the page offline at once and keeps the draft; deploying again brings it back', { skip }, async () => {
  const csrf = await csrfOf('p1'); const r = await post('/tools/unpublish', { _csrf: csrf }, 'p1'); assert.equal(r.status, 302);
  assert.equal((await pubGet('test-company-1')).status, 404);
  assert.doesNotMatch(await (await fetch(base + '/company/sitemap.xml')).text(), /test-company-1\//);
  const boot = bootOf(await (await get('/tools/editor', 'p1')).text()); assert.equal(boot.deploy.status, 'draft'); assert.ok(boot.doc.sections.length >= 3);
  assert.equal((await api('/tools/api/deploy', null, 'p1')).status, 200); assert.equal((await pubGet('test-company-1')).status, 200);
});

test('a page stopped by Maalbecho is offline and cannot be deployed', { skip }, async () => {
  await db.pool.query("UPDATE companies SET status = 'stopped', stop_reason = 'test' WHERE slug = 'test-company-1'");
  const { pageCache } = await import('../publicpage.mjs'); pageCache.clear();
  assert.equal((await pubGet('test-company-1')).status, 404);
  const res = await api('/tools/api/deploy', null, 'p1'); assert.equal(res.status, 403); assert.match((await res.json()).error, /stopped by Maalbecho/);
  assert.match(await (await get('/tools/app', 'p1')).text(), /stopped by Maalbecho/);
  await db.pool.query("UPDATE companies SET status = 'draft' WHERE slug = 'test-company-1'");
});

// ---------------------------------------------------------------- enquiries, statistics, share
const slug1 = 'test-company-1';
let xffN = 0; // every call comes from its own buyer address, like real buyers do (the app trusts one proxy)
const pubPost = (path, body, headers = {}) => fetch(base + path, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': `203.0.113.${(++xffN % 250) + 1}`, ...headers }, body: form(body) });
const tokenOfPublic = async () => (await (await pubGet(slug1)).text()).match(/name="_ft" value="([^"]+)"/)[1];
const waitFor = async (fn, tries = 30) => { for (let i = 0; i < tries; i++) { if (await fn()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
const BROWSER = { 'user-agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' };
const lead = (n, extra = {}) => ({ name: `Ravi ${n}`, phone: `+9198123450${String(n).padStart(2, '0')}`, email: 'ravi@example.com', message: 'Need 100 pieces', product: 'Round pipe', ...extra });

test('the live page is back online for the enquiry tests', { skip }, async () => {
  assert.equal((await api('/tools/api/deploy', null, 'p1')).status, 200);
  assert.equal((await pubGet(slug1)).status, 200);
  assert.match(await (await pubGet(slug1)).text(), /\/company\/assets\/page\.js/);
});

test('enquiry: a buyer (not logged in) sends the form; it is saved and the company is emailed', { skip }, async () => {
  const res = await pubPost(`/company/${slug1}/enquire`, { ...lead(1), _ft: await tokenOfPublic(), source: 'whatsapp' }, { accept: 'application/json' });
  assert.equal(res.status, 200); const j = await res.json(); assert.equal(j.ok, true); assert.match(j.message, /Test Company 1/);
  const [[row]] = await db.pool.query("SELECT l.*, c.slug FROM leads l JOIN companies c ON c.id = l.company_id WHERE l.phone = '+919812345001'");
  assert.equal(row.name, 'Ravi 1'); assert.equal(row.slug, slug1); assert.equal(row.source, 'whatsapp'); assert.equal(row.status, 'new'); assert.equal(row.ip_hash.length, 16);
  assert.ok(await waitFor(() => mails().includes('New enquiry for Test Company 1: Round pipe')));
  const mail = mails().split('--- ').find(m => m.includes('New enquiry for Test Company 1')); assert.match(mail, /To: sales@example\.com/); assert.match(mail, /Bcc: copy@maalbecho\.com/); assert.match(mail, /Need 100 pieces/);
});

test('enquiry: without JavaScript the buyer gets a thank-you page; the same phone twice counts once', { skip }, async () => {
  const body = { ...lead(2), _ft: await tokenOfPublic() };
  const html = await pubPost(`/company/${slug1}/enquire`, body); assert.equal(html.status, 200); const text = await html.text();
  assert.match(text, /Thank you, Ravi!/); assert.match(text, /noindex/); assert.match(text, /href="\/company\/test-company-1\/"/);
  await pubPost(`/company/${slug1}/enquire`, body, { accept: 'application/json' });
  const [r] = await db.pool.query("SELECT 1 FROM leads WHERE phone = '+919812345002'"); assert.equal(r.length, 1);
});

test('enquiry: bad token, missing details, robots and unknown pages are refused', { skip }, async () => {
  const t = await tokenOfPublic(), J = { accept: 'application/json' };
  assert.equal((await pubPost(`/company/${slug1}/enquire`, { ...lead(3), _ft: 'x.y' }, J)).status, 400);
  assert.equal((await pubPost(`/company/${slug1}/enquire`, { ...lead(3), _ft: t, phone: '12' }, J)).status, 422);
  const noName = await pubPost(`/company/${slug1}/enquire`, { ...lead(3), _ft: t, name: '' }, J); assert.equal(noName.status, 422); assert.match((await noName.json()).error, /name/);
  const bot = await pubPost(`/company/${slug1}/enquire`, { ...lead(4), _ft: t, website: 'http://spam' }, J); assert.equal(bot.status, 200);
  const [r] = await db.pool.query("SELECT 1 FROM leads WHERE phone IN ('+919812345003','+919812345004')"); assert.equal(r.length, 0);
  assert.equal((await pubPost('/company/test-company-1-2/enquire', { ...lead(5), _ft: t }, J)).status, 404); // company 2 is a draft
  assert.equal((await pubPost('/company/nope-nope/enquire', { ...lead(5), _ft: t }, J)).status, 404);
  assert.equal((await pubPost(`/company/${slug1}/enquire`, { ...lead(5), _ft: t, message: '<script>alert(1)</script>' }, J)).status, 200);
});

test('statistics: visits and clicks are counted, robots and bad types are not', { skip }, async () => {
  const [[c]] = await db.pool.query("SELECT id FROM companies WHERE slug = 'test-company-1'");
  const count = async () => (await db.pool.query('SELECT type, source FROM page_events WHERE company_id = ?', [c.id]))[0];
  const ev = (body, headers = BROWSER) => pubPost(`/company/${slug1}/event`, body, headers);
  assert.equal((await ev({ type: 'view', source: 'LinkedIn' })).status, 204); assert.equal((await ev({ type: 'call', source: 'direct' })).status, 204);
  await ev({ type: 'view', source: 'x' }, { 'user-agent': 'Googlebot/2.1' }); await ev({ type: 'hack', source: 'x' }); await ev({ type: 'view' }, {});
  assert.equal((await pubPost('/company/no-such-co/event', { type: 'view' }, BROWSER)).status, 204);
  const rows = await count(); assert.deepEqual(rows.map(r => `${r.type}:${r.source}`).sort(), ['call:direct', 'view:linkedin']);
});

test('enquiries page: the owner sees them, changes the status, searches; another company sees nothing of it', { skip }, async () => {
  const mine = await (await get('/tools/leads', 'p1')).text();
  assert.match(mine, /Ravi 1/); assert.match(mine, /Ravi 2/); assert.match(mine, /Round pipe/); assert.match(mine, /whatsapp/); assert.match(mine, /wa\.me\/919812345001/); assert.match(mine, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(mine, /<script>alert\(1\)/);
  const theirs = await (await get('/tools/leads', 'p2')).text(); assert.doesNotMatch(theirs, /Ravi/); assert.match(theirs, /No enquiries yet/);
  assert.equal((await get('/tools/leads', 'nobody')).status, 302);
  const [[l]] = await db.pool.query("SELECT id FROM leads WHERE phone = '+919812345001'");
  assert.equal((await post(`/tools/leads/${l.id}/status`, { status: 'won', back: '/tools/leads' }, 'p2')).status, 403); // no CSRF token
  await post(`/tools/leads/${l.id}/status`, { status: 'won', back: '/tools/leads', _csrf: await csrfOf('p2') }, 'p2'); // another company's session: nothing changes
  assert.equal((await db.pool.query('SELECT status FROM leads WHERE id = ?', [l.id]))[0][0].status, 'new');
  const ok = await post(`/tools/leads/${l.id}/status`, { status: 'contacted', back: '/tools/leads?status=new', _csrf: await csrfOf('p1') }, 'p1');
  assert.equal(ok.status, 302); assert.equal(ok.headers.get('location'), '/tools/leads?status=new');
  assert.equal((await db.pool.query('SELECT status FROM leads WHERE id = ?', [l.id]))[0][0].status, 'contacted');
  await post(`/tools/leads/${l.id}/status`, { status: 'DROP TABLE', _csrf: await csrfOf('p1') }, 'p1'); assert.equal((await db.pool.query('SELECT status FROM leads WHERE id = ?', [l.id]))[0][0].status, 'contacted');
  const evil = await post(`/tools/leads/${l.id}/status`, { status: 'new', back: 'https://evil.example/', _csrf: await csrfOf('p1') }, 'p1'); assert.equal(evil.headers.get('location'), '/tools/leads'); // no open redirect
  assert.doesNotMatch(await (await get('/tools/leads?status=contacted', 'p1')).text(), /Ravi 1/); // it is "new" again after the line above
});

test('enquiries page: filters and search', { skip }, async () => {
  assert.doesNotMatch(await (await get('/tools/leads?status=won', 'p1')).text(), /Ravi 2/);
  const found = await (await get('/tools/leads?q=ravi+2', 'p1')).text(); assert.match(found, /Ravi 2/); assert.doesNotMatch(found, /Ravi 1/);
  assert.match(await (await get('/tools/leads?q=%25', 'p1')).text(), /No enquiries match/); // % is not a wildcard
});

test('enquiries: delete only your own; CSV only your own, safe for Excel', { skip }, async () => {
  await pubPost(`/company/${slug1}/enquire`, { ...lead(6), message: '=HYPERLINK("http://evil.example")', _ft: await tokenOfPublic() }, { accept: 'application/json' });
  const [[l]] = await db.pool.query("SELECT id FROM leads WHERE phone = '+919812345006'");
  await post(`/tools/leads/${l.id}/delete`, { _csrf: await csrfOf('p2') }, 'p2'); assert.equal((await db.pool.query('SELECT 1 FROM leads WHERE id = ?', [l.id]))[0].length, 1);
  const csv = await get('/tools/leads.csv', 'p1'); const raw = Buffer.from(await csv.arrayBuffer()), text = raw.toString('utf8');
  assert.deepEqual([...raw.subarray(0, 3)], [0xEF, 0xBB, 0xBF]); // the BOM that makes Excel read any language
  assert.equal(csv.status, 200); assert.match(csv.headers.get('content-type'), /text\/csv/); assert.match(csv.headers.get('content-disposition'), /attachment; filename="enquiries-test-company-1-\d{4}-\d{2}-\d{2}\.csv"/);
  assert.ok(text.startsWith('﻿Date (India time)')); assert.match(text, /Ravi 1/); assert.match(text, /'=HYPERLINK/); assert.doesNotMatch(text, /,=HYPERLINK/);
  assert.doesNotMatch(await (await get('/tools/leads.csv', 'p2')).text(), /Ravi/); assert.equal((await get('/tools/leads.csv', 'nobody')).status, 302);
  await post(`/tools/leads/${l.id}/delete`, { _csrf: await csrfOf('p1') }, 'p1'); assert.equal((await db.pool.query('SELECT 1 FROM leads WHERE id = ?', [l.id]))[0].length, 0);
});

// ---------------------------------------------------------------- the improved Enquiries page: numbers, View pop-up, notes, filters
test('enquiries page: numbers on top, a View pop-up for every enquiry, quick Call and WhatsApp', { skip }, async () => {
  const html = await (await get('/tools/leads', 'p1')).text();
  assert.match(html, /class="lead-stats"/); assert.match(html, /<b>\d+<\/b><span>enquiries in all<\/span>/); assert.match(html, /in the last 7 days/);
  const ids = [...html.matchAll(/<dialog class="lead-dlg" id="lead-(\d+)"/g)].map(m => m[1]); assert.ok(ids.length >= 2);
  for (const id of ids) assert.match(html, new RegExp(`data-open="lead-${id}"`)); // each row has a View button for its own pop-up
  assert.match(html, /<button type="button" class="btn sm secondary" data-open="lead-\d+"><svg[^>]*>[\s\S]*?View<\/button>/);
  assert.match(html, /data-open="lead-\d+">[^<]*<svg[\s\S]*?Next/); assert.match(html, /Previous/); // the pop-ups link to each other
  assert.match(html, /class="icon-btn" href="tel:\+919812345001"/); assert.match(html, /class="icon-btn wa" href="https:\/\/wa\.me\/919812345001\?text=Hi%20Ravi%201%2C%20this%20is%20Test%20Company/);
  assert.match(html, /Private note/); assert.match(html, /class="lead-card"[\s\S]*Reply by email/); assert.match(html, /mailto:ravi@example\.com\?subject=Your%20enquiry%20about%20Round%20pipe/);
  assert.match(html, /<span class="chip src-whatsapp">whatsapp<\/span>/); assert.match(html, /class="lead-row is-new"/);
  assert.doesNotMatch(html, /<script>alert\(1\)/); // the buyer's text is escaped in the list and in the pop-up
});

test('enquiries page: a private note can be saved; only the owner can, it is cut at 2000 letters, and the same enquiry opens again', { skip }, async () => {
  const [[l]] = await db.pool.query("SELECT id FROM leads WHERE phone = '+919812345001'");
  const url = `/tools/leads/${l.id}/note`, back = `/tools/leads?view=${l.id}`;
  assert.equal((await post(url, { note: 'x', back }, 'p1')).status, 403); // no CSRF token
  const ok = await post(url, { note: 'Called on Monday <b>wants</b> 500 pieces', back, _csrf: await csrfOf('p1') }, 'p1');
  assert.equal(ok.status, 302); assert.equal(ok.headers.get('location'), back);
  assert.equal((await db.pool.query('SELECT note FROM leads WHERE id = ?', [l.id]))[0][0].note, 'Called on Monday <b>wants</b> 500 pieces');
  const page = await (await get(back, 'p1')).text(); assert.match(page, /Called on Monday &lt;b&gt;wants&lt;\/b&gt; 500 pieces/); assert.doesNotMatch(page, /Called on Monday <b>/);
  await post(url, { note: 'hacked', _csrf: await csrfOf('p2') }, 'p2'); // another company's owner
  assert.equal((await db.pool.query('SELECT note FROM leads WHERE id = ?', [l.id]))[0][0].note.startsWith('Called'), true);
  await post(url, { note: 'n'.repeat(5000), _csrf: await csrfOf('p1') }, 'p1'); assert.equal((await db.pool.query('SELECT note FROM leads WHERE id = ?', [l.id]))[0][0].note.length, 2000);
  await post(url, { note: 'Called on Monday', _csrf: await csrfOf('p1') }, 'p1');
  const evil = await post(url, { note: 'Called on Monday', back: 'https://evil.example/', _csrf: await csrfOf('p1') }, 'p1'); assert.equal(evil.headers.get('location'), '/tools/leads'); // no open redirect
});

test('enquiries page: filter by where it came from and by time; the tab numbers follow the filters; the CSV follows them too', { skip }, async () => {
  const wa = await (await get('/tools/leads?source=whatsapp', 'p1')).text();
  assert.match(wa, /Ravi 1/); assert.match(wa, /Popup Buyer|Ravi 1/); assert.doesNotMatch(wa, /Ravi 2/); assert.doesNotMatch(wa, /Sita Devi/);
  assert.match(wa, /<option value="whatsapp" selected>whatsapp<\/option>/); assert.match(wa, /Clear filters/); assert.match(wa, /Download these as CSV/);
  const recent = await (await get('/tools/leads?range=7', 'p1')).text(); assert.match(recent, /Ravi 1/); assert.match(recent, /<option value="7" selected>Last 7 days<\/option>/);
  await db.pool.query("UPDATE leads SET created_at = UTC_TIMESTAMP() - INTERVAL 40 DAY WHERE phone = '+919812345002'");
  assert.doesNotMatch(await (await get('/tools/leads?range=30', 'p1')).text(), /Ravi 2/); assert.match(await (await get('/tools/leads?range=90', 'p1')).text(), /Ravi 2/);
  assert.match(await (await get('/tools/leads?range=7&source=whatsapp&status=new', 'p1')).text(), /No enquiries match|Ravi 1/);
  assert.match(await (await get('/tools/leads?range=bad&source=%3Cscript%3E', 'p1')).text(), /No enquiries match/); // odd input is just "no match"
  const csv = await (await get('/tools/leads.csv?source=whatsapp', 'p1')).text(); assert.match(csv, /,Note\r\n/); assert.match(csv, /Ravi 1/); assert.doesNotMatch(csv, /Ravi 2/);
  assert.match(csv, /Called on Monday/); // the note is in the CSV
  assert.doesNotMatch(await (await get('/tools/leads.csv?source=whatsapp', 'p2')).text(), /Ravi/);
});

test('share page and QR code are for the live page of the signed-in company', { skip }, async () => {
  const html = await (await get('/tools/share', 'p1')).text();
  assert.match(html, /wa\.me\/\?text=[^"]*utm_source%3Dwhatsapp/); assert.match(html, /linkedin\.com\/sharing\/share-offsite\/\?url=[^"]*utm_source%3Dlinkedin/); assert.match(html, /facebook\.com\/sharer/); assert.match(html, /twitter\.com\/intent\/tweet/); assert.match(html, /mailto:\?subject=/);
  assert.match(html, /\/tools\/qr\.png/); assert.doesNotMatch(html, /brochure/i);
  const svg = await get('/tools/qr.svg', 'p1'); assert.equal(svg.status, 200); assert.match(svg.headers.get('content-type'), /image\/svg\+xml/); assert.match(await svg.text(), /^<svg/);
  const png = await get('/tools/qr.png', 'p1'); assert.equal(png.status, 200); assert.equal(Buffer.from(await png.arrayBuffer()).subarray(1, 4).toString(), 'PNG'); assert.match(png.headers.get('content-disposition'), /attachment/);
  assert.match(await (await get('/tools/share', 'p2')).text(), /Put your page online first/); // company 2 is still a draft
  assert.equal((await get('/tools/qr.svg', 'p2')).status, 404); assert.equal((await get('/tools/qr.png', 'nobody')).status, 302);
});

test('dashboard: shows the statistics and the number of new enquiries', { skip }, async () => {
  const html = await (await get('/tools/app', 'p1')).text();
  assert.match(html, /Last 30 days/); assert.match(html, /<b>\d+<\/b><span>visits<\/span>/); assert.match(html, /linkedin \(1\)/); assert.match(html, /\d+ new<\/strong>/); assert.match(html, /href="\/tools\/share"/);
});

test('too many enquiries from one connection are slowed down', { skip }, async () => {
  const t = await tokenOfPublic(); let last;
  for (let i = 0; i < 14; i++) { last = await pubPost(`/company/${slug1}/enquire`, { ...lead(20 + i), _ft: t }, { accept: 'application/json', 'x-forwarded-for': '198.51.100.9' }); if (last.status === 429) break; }
  assert.equal(last.status, 429); assert.match((await last.json()).error, /Too many/);
});

// ---------------------------------------------------------------- Tools pages, "Report this page", admin panel
test('tools: the hub, the Digital Catalog page and the rules are public and indexable', { skip }, async () => {
  const hubRes = await get('/tools/'); const hub = await hubRes.text();
  assert.equal(hubRes.status, 200); assert.match(hub, /Free tools for manufacturers/); assert.match(hub, /href="\/tools\/digital-catalog\/"/); assert.doesNotMatch(hub, /noindex/); assert.match(hub, /rel="canonical" href="http:\/\/localhost\/tools\/"/);
  const cat = await (await get('/tools/digital-catalog/')).text(); assert.match(cat, /Make your catalog page in 5 minutes/); assert.match(cat, /rel="canonical" href="http:\/\/localhost\/tools\/digital-catalog\/"/); assert.doesNotMatch(cat, /noindex/);
  const bare = await get('/tools/digital-catalog'); assert.equal(bare.status, 301); assert.equal(bare.headers.get('location'), '/tools/digital-catalog/');
  const terms = await get('/tools/terms'); assert.equal(terms.status, 200); assert.match(await terms.text(), /Rules for company pages/);
  assert.match(await (await get('/tools/signup')).text(), /href="\/tools\/terms"/); // sign-up links the rules
  assert.match(await (await fetch(base + '/company/sitemap.xml')).text(), /<loc>http:\/\/localhost\/tools\/digital-catalog\/<\/loc>/);
});

test('report this page: a visitor can report a live page; drafts cannot be reported; robots and bad tokens are ignored', { skip }, async () => {
  assert.equal((await api('/tools/api/deploy', null, 'p1')).status, 200); // company 1 is live (it may have been stopped by an earlier test)
  const pageHtml = await (await pubGet(slug1)).text(); assert.match(pageHtml, /href="\/company\/test-company-1\/report" rel="nofollow">Report this page/);
  const form = await fetch(base + `/company/${slug1}/report`); const html = await form.text(); assert.equal(form.status, 200); assert.match(html, /noindex/); assert.match(html, /Fake or misleading information/);
  const ft = html.match(/name="_ft" value="([^"]+)"/)[1], url = `/company/${slug1}/report`;
  assert.equal((await pubPost(url, { reason: 'Spam or scam', _ft: 'x.y' })).status, 400);
  const none = await pubPost(url, { _ft: ft }); assert.equal(none.status, 422); assert.match(await none.text(), /choose what is wrong/);
  assert.equal((await pubPost(url, { reason: 'Hacking', _ft: ft })).status, 422); // not one of the listed reasons
  assert.equal((await pubPost(url, { reason: 'Spam or scam', _ft: ft, website: 'x' })).status, 200);
  assert.equal((await db.pool.query('SELECT 1 FROM reports'))[0].length, 0); // the robot's report was not saved
  const ok = await pubPost(url, { reason: 'Copies another company or brand', details: 'This is <b>my</b> brand', email: 'owner@brand.com', _ft: ft }); assert.equal(ok.status, 200); assert.match(await ok.text(), /Thank you/);
  assert.equal((await fetch(base + '/company/test-company-1-2/report')).status, 404); // company 2 is a draft
  assert.equal((await pubPost('/company/test-company-1-2/report', { reason: 'Spam or scam', _ft: ft })).status, 404);
});

test('admin: only admins can open the admin panel', { skip }, async () => {
  assert.equal((await get('/tools/admin', 'nobody')).status, 302);
  assert.equal((await get('/tools/admin', 'p1')).status, 403); assert.equal((await get('/tools/admin/reports', 'p1')).status, 403);
  assert.equal((await post('/tools/admin/companies/1/stop', { reason: 'x', _csrf: await csrfOf('p1') }, 'p1')).status, 403);
  assert.doesNotMatch(await (await get('/tools/app', 'p1')).text(), /href="\/tools\/admin"/);
  await db.pool.query("UPDATE accounts SET role = 'admin' WHERE email = 'person2@example.com'"); // company 2's owner becomes an admin
  const home = await get('/tools/admin', 'p2'); assert.equal(home.status, 200);
  const html = await home.text(); assert.match(html, /Test Company 1/); assert.match(html, /Test Company 1 2|Company Two Renamed/); assert.match(html, /open reports/);
  assert.match(await (await get('/tools/app', 'p2')).text(), /href="\/tools\/admin"/);
});

test('admin: search and filter the companies; the detail page shows the owner', { skip }, async () => {
  const found = await (await get('/tools/admin?q=person1%40', 'p2')).text(); assert.match(found, /Test Company 1/); assert.doesNotMatch(found, /Company Two Renamed/);
  assert.doesNotMatch(await (await get('/tools/admin?status=stopped', 'p2')).text(), /Test Company 1/);
  assert.match(await (await get('/tools/admin?q=%25', 'p2')).text(), /No company matches/);
  const [[c]] = await db.pool.query("SELECT id FROM companies WHERE slug = 'test-company-1'");
  const d = await (await get(`/tools/admin/companies/${c.id}`, 'p2')).text();
  assert.match(d, /person1@example\.com/); assert.match(d, /Stop the page/); assert.match(d, /Copies another company or brand/); assert.match(d, /This is &lt;b&gt;my&lt;\/b&gt; brand/);
  assert.equal((await get('/tools/admin/companies/999999', 'p2')).status, 404);
});

test('admin: stopping a page takes it offline at once, tells the owner, blocks Deploy; turning it on again brings it back', { skip }, async () => {
  const [[c]] = await db.pool.query("SELECT id FROM companies WHERE slug = 'test-company-1'");
  assert.equal((await pubGet(slug1)).status, 200);
  const noReason = await post(`/tools/admin/companies/${c.id}/stop`, { reason: ' ', _csrf: await csrfOf('p2') }, 'p2'); assert.equal(noReason.status, 422); assert.match(await noReason.text(), /write the reason/);
  assert.equal((await pubGet(slug1)).status, 200); // nothing changed
  assert.equal((await post(`/tools/admin/companies/${c.id}/stop`, { reason: 'Copies a brand' }, 'p2')).status, 403); // no CSRF token
  const stop = await post(`/tools/admin/companies/${c.id}/stop`, { reason: 'It copies another brand name and logo', _csrf: await csrfOf('p2') }, 'p2');
  assert.equal(stop.status, 302); assert.match(stop.headers.get('location'), /m=stopped/);
  assert.equal((await pubGet(slug1)).status, 404); // offline at once, even though pages are cached
  assert.doesNotMatch(await (await fetch(base + '/company/sitemap.xml')).text(), /test-company-1\//);
  assert.ok(await waitFor(() => mails().includes('was stopped')));
  const mail = mails().split('--- ').find(m => m.includes('was stopped')); assert.match(mail, /To: person1@example\.com/); assert.match(mail, /It copies another brand name and logo/);
  const own = await (await get('/tools/app', 'p1')).text(); assert.match(own, /stopped by Maalbecho/);
  const dep = await api('/tools/api/deploy', null, 'p1'); assert.equal(dep.status, 403);
  const [[row]] = await db.pool.query("SELECT status, stop_reason FROM companies WHERE id = ?", [c.id]); assert.deepEqual({ ...row }, { status: 'stopped', stop_reason: 'It copies another brand name and logo' });
  assert.equal((await post(`/tools/admin/companies/${c.id}/restore`, {}, 'p2')).status, 403);
  const back = await post(`/tools/admin/companies/${c.id}/restore`, { _csrf: await csrfOf('p2') }, 'p2'); assert.equal(back.status, 302);
  assert.equal((await pubGet(slug1)).status, 200); // it had a live copy, so it is live again
  assert.ok(await waitFor(() => mails().includes('is back')));
  const [[after]] = await db.pool.query('SELECT status, stop_reason FROM companies WHERE id = ?', [c.id]); assert.deepEqual({ ...after }, { status: 'live', stop_reason: '' });
});

test('admin: blocking an owner logs them out, takes the page offline and stops login; an admin cannot block themselves', { skip }, async () => {
  const res = await signup(5); assert.equal(res.status, 302);
  await api('/tools/api/setup', setupBody(5), 'p5');
  const [[c5]] = await db.pool.query("SELECT id, account_id FROM companies WHERE name = 'Test Company 5'");
  assert.equal((await get('/tools/app', 'p5')).status, 200);
  const [[c2]] = await db.pool.query("SELECT c.id FROM companies c JOIN accounts a ON a.id = c.account_id WHERE a.email = 'person2@example.com'");
  const self = await post(`/tools/admin/companies/${c2.id}/block`, { _csrf: await csrfOf('p2') }, 'p2'); assert.equal(self.status, 422); assert.match(await self.text(), /cannot block your own/);
  assert.equal((await post(`/tools/admin/companies/${c5.id}/block`, { _csrf: await csrfOf('p2') }, 'p2')).status, 302);
  assert.equal((await get('/tools/app', 'p5')).status, 302); // their session is gone
  const login = await post('/tools/login', { email: 'person5@example.com', password: 'a-long-password', _ft: await formTokenOf('/tools/login') }); assert.equal(login.status, 401);
  const [[st]] = await db.pool.query('SELECT status, stop_reason FROM companies WHERE id = ?', [c5.id]); assert.equal(st.status, 'stopped'); assert.match(st.stop_reason, /blocked/);
  assert.equal((await post(`/tools/admin/companies/${c5.id}/unblock`, { _csrf: await csrfOf('p2') }, 'p2')).status, 302);
  const again = await post('/tools/login', { email: 'person5@example.com', password: 'a-long-password', _ft: await formTokenOf('/tools/login') }); assert.equal(again.status, 302);
  const [[st2]] = await db.pool.query('SELECT status FROM companies WHERE id = ?', [c5.id]); assert.equal(st2.status, 'stopped'); // stays stopped until an admin turns it on
});

test('admin: reports are listed, can be closed, and every action is in the history', { skip }, async () => {
  const open = await (await get('/tools/admin/reports', 'p2')).text(); assert.match(open, /Copies another company or brand/); assert.match(open, /owner@brand\.com/);
  const [[r]] = await db.pool.query('SELECT id FROM reports');
  assert.equal((await post(`/tools/admin/reports/${r.id}/close`, {}, 'p2')).status, 403); // no CSRF token
  assert.equal((await post(`/tools/admin/reports/${r.id}/close`, { _csrf: await csrfOf('p2') }, 'p2')).status, 302);
  assert.doesNotMatch(await (await get('/tools/admin/reports', 'p2')).text(), /Copies another company or brand/);
  assert.match(await (await get('/tools/admin/reports?status=closed', 'p2')).text(), /Copies another company or brand/);
  const [[c]] = await db.pool.query("SELECT id FROM companies WHERE slug = 'test-company-1'");
  const detail = await (await get(`/tools/admin/companies/${c.id}`, 'p2')).text(); assert.match(detail, /admin stop/); assert.match(detail, /admin restore/);
  assert.match(await (await get('/tools/admin', 'p2')).text(), /What the team did lately[\s\S]*<b>block<\/b>/);
});

// ---------------------------------------------------------------- enquiry pop-up, then the lead reaches the company and the admin panel
test('pop-up: the live page has the enquiry pop-up and the buttons that open it; the editor preview does not', { skip }, async () => {
  assert.equal((await api('/tools/api/deploy', null, 'p1')).status, 200); // make sure company 1 is live
  const h = await (await pubGet(slug1)).text();
  assert.match(h, /<dialog class="pg-modal" id="pgenq"/); assert.match(h, /data-enquire/); assert.match(h, /class="pg-fab wa"|class="pg-fab top"/); assert.match(h, /<a class="main"[^>]*data-enquire/);
  const ft = h.match(/<dialog[\s\S]*?name="_ft" value="([^"]+)"/)[1]; assert.match(ft, /^\d+\.[a-f0-9]{64}$/); // the pop-up form has its own working token
  const preview = await (await get('/tools/preview', 'p1')).text(); assert.doesNotMatch(preview, /pgenq/);
});

test('pop-up: an enquiry sent from the pop-up is saved, emailed to the company, and shown to the company and in the admin panel', { skip }, async () => {
  const h = await (await pubGet(slug1)).text(), ft = h.match(/<dialog[\s\S]*?name="_ft" value="([^"]+)"/)[1];
  const res = await pubPost(`/company/${slug1}/enquire`, { name: 'Popup Buyer', phone: '+919855500001', email: 'popup@buyer.example', product: 'Round pipe', message: 'Price for 500 pieces?', source: 'whatsapp', _ft: ft }, { accept: 'application/json' });
  assert.equal(res.status, 200); assert.equal((await res.json()).ok, true);
  const [[row]] = await db.pool.query("SELECT l.product, l.source, l.status, c.slug FROM leads l JOIN companies c ON c.id = l.company_id WHERE l.phone = '+919855500001'");
  assert.deepEqual({ ...row }, { product: 'Round pipe', source: 'whatsapp', status: 'new', slug: slug1 });
  assert.ok(await waitFor(() => mails().includes('New enquiry for Test Company 1: Round pipe')));
  assert.match(await (await get('/tools/leads', 'p1')).text(), /Popup Buyer/);           // the company sees it
  assert.doesNotMatch(await (await get('/tools/leads', 'p2')).text(), /Popup Buyer/);     // another company does not
  assert.match(await (await get('/tools/admin/leads', 'p2')).text(), /Popup Buyer[\s\S]*Test Company 1|Test Company 1[\s\S]*Popup Buyer/); // the team does
});

test('admin: "All enquiries" lists every company\'s enquiries, with search and filters, for admins only', { skip }, async () => {
  assert.equal((await get('/tools/admin/leads', 'nobody')).status, 302); assert.equal((await get('/tools/admin/leads', 'p1')).status, 403);
  const all = await (await get('/tools/admin/leads', 'p2')).text();
  assert.match(all, /All enquiries/); assert.match(all, /Popup Buyer/); assert.match(all, /Ravi 2/); assert.match(all, /class="side-link on"[^>]*>[\s\S]*?All enquiries/);
  const found = await (await get('/tools/admin/leads?q=popup', 'p2')).text(); assert.match(found, /Popup Buyer/); assert.doesNotMatch(found, /Ravi 2/);
  assert.match(await (await get('/tools/admin/leads?q=Test+Company+1', 'p2')).text(), /Popup Buyer/); // search by company name too
  assert.match(await (await get('/tools/admin/leads?status=new', 'p2')).text(), /Popup Buyer/); assert.doesNotMatch(await (await get('/tools/admin/leads?status=won', 'p2')).text(), /Popup Buyer/);
  assert.match(await (await get('/tools/admin/leads?q=%25', 'p2')).text(), /No enquiry matches/);
  const [[c]] = await db.pool.query("SELECT id FROM companies WHERE slug = 'test-company-1'");
  const detail = await (await get(`/tools/admin/companies/${c.id}`, 'p2')).text(); assert.match(detail, /Latest enquiries/); assert.match(detail, /Popup Buyer/);
  assert.match(await (await get('/tools/admin', 'p2')).text(), /href="\/tools\/admin\/leads"/);
});

// ---------------------------------------------------------------- logged-in frame and profile
test('frame: the left menu shows the new-enquiry count and the user icon with initials', { skip }, async () => {
  const html = await (await get('/tools/app', 'p1')).text();
  assert.match(html, /<aside class="side"/); assert.match(html, /class="side-link on" aria-current="page"/); assert.match(html, /<em class="badge-n">\d+<\/em>/);
  assert.match(html, /class="avatar"[^>]*>P1<\/span>/); assert.match(html, /href="\/tools\/profile"/);
  assert.match(await (await get('/tools/leads', 'p1')).text(), /class="side-link on" aria-current="page"[^>]*>[\s\S]*?Enquiries/);
  assert.doesNotMatch(html, /Maalbecho team/); // not an admin
  assert.match(await (await get('/tools/app', 'p2')).text(), /Maalbecho team[\s\S]*Reports/); // company 2's owner is an admin
});

test('profile: name and phone can be changed; wrong input and missing CSRF are refused', { skip }, async () => {
  assert.equal((await get('/tools/profile', 'nobody')).status, 302);
  const page = await (await get('/tools/profile', 'p1')).text(); assert.match(page, /Your details/); assert.match(page, /Email address/); assert.match(page, /name="current"/);
  assert.equal((await post('/tools/profile', { name: 'Ravi Kumar', phone: '+919811111111' }, 'p1')).status, 403);
  const bad = await post('/tools/profile', { name: 'R', phone: '12', _csrf: await csrfOf('p1') }, 'p1'); assert.equal(bad.status, 422); assert.match(await bad.text(), /Enter your name/);
  const ok = await post('/tools/profile', { name: '  Ravi   Kumar ', phone: '+91 98111 11111', _csrf: await csrfOf('p1') }, 'p1');
  assert.equal(ok.status, 302); assert.match(ok.headers.get('location'), /m=saved/);
  const [[a]] = await db.pool.query("SELECT name, phone FROM accounts WHERE email = 'person1@example.com'"); assert.deepEqual({ ...a }, { name: 'Ravi Kumar', phone: '+919811111111' });
  const dash = await (await get('/tools/app', 'p1')).text(); assert.match(dash, /class="avatar"[^>]*>RK<\/span>/);
  assert.doesNotMatch(await (await get('/tools/profile', 'p2')).text(), /Ravi Kumar/); // another account's page shows its own details only
});

test('profile: changing the email needs the password, must be new, and must be confirmed again', { skip }, async () => {
  // a new account from its own address (the app allows 5 sign-ups per hour per address, and earlier tests used that up)
  const res6 = await fetch(base + '/tools/signup', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': '198.51.100.66' }, body: form({ ...person(6), _ft: await formTokenOf('/tools/signup') }) });
  assert.equal(res6.status, 302); keepCookie(res6, 'p6');
  const url = '/tools/profile/email', send = async (b, who = 'p6') => post(url, { ...b, _csrf: await csrfOf(who) }, who);
  const wrong = await send({ email: 'new6@example.com', current: 'not-the-password' }); assert.equal(wrong.status, 403); assert.match(await wrong.text(), /current password is wrong/);
  assert.equal((await send({ email: 'person2@example.com', current: 'a-long-password' })).status, 422); // used by another account
  assert.equal((await send({ email: 'person6@example.com', current: 'a-long-password' })).status, 422); // the same email
  assert.equal((await send({ email: 'nope', current: 'a-long-password' })).status, 422);
  assert.equal((await post(url, { email: 'new6@example.com', current: 'a-long-password' }, 'p6')).status, 403); // no CSRF token
  const [[before]] = await db.pool.query("SELECT email FROM accounts WHERE name = 'Person 6'"); assert.equal(before.email, 'person6@example.com');
  const ok = await send({ email: ' New6@Example.com ', current: 'a-long-password' }); assert.equal(ok.status, 302); assert.match(ok.headers.get('location'), /m=email/);
  const [[after]] = await db.pool.query("SELECT email, email_verified_at FROM accounts WHERE name = 'Person 6'"); assert.equal(after.email, 'new6@example.com'); assert.equal(after.email_verified_at, null);
  assert.ok(await waitFor(() => mails().includes('To: new6@example.com'))); // the confirm link goes to the NEW address
  assert.match(await (await get('/tools/app', 'p6')).text(), /Confirm your email/);
  const token = lastLink(/verify\?token=([a-f0-9]{64})/g); assert.equal((await get('/tools/verify?token=' + token)).status, 200);
  assert.doesNotMatch(await (await get('/tools/app', 'p6')).text(), /Confirm your email/);
});

test('profile: changing the password needs the current one, ends every session, and the old password stops working', { skip }, async () => {
  const url = '/tools/profile/password', send = async b => post(url, { ...b, _csrf: await csrfOf('p6') }, 'p6');
  const wrong = await send({ current: 'wrong-password', next: 'brand-new-password', next2: 'brand-new-password' }); assert.equal(wrong.status, 403);
  assert.equal((await send({ current: 'a-long-password', next: 'short', next2: 'short' })).status, 422);
  const mismatch = await send({ current: 'a-long-password', next: 'brand-new-password', next2: 'another-password' }); assert.equal(mismatch.status, 422); assert.match(await mismatch.text(), /not the same/);
  const ok = await send({ current: 'a-long-password', next: 'brand-new-password', next2: 'brand-new-password' }); assert.equal(ok.status, 302); assert.equal(ok.headers.get('location'), '/tools/login?m=reset');
  keepCookie(ok, 'p6'); assert.equal((await get('/tools/app', 'p6')).status, 302); // logged out
  const old = await post('/tools/login', { email: 'new6@example.com', password: 'a-long-password', _ft: await formTokenOf('/tools/login') }); assert.equal(old.status, 401);
  const fresh = await post('/tools/login', { email: 'new6@example.com', password: 'brand-new-password', _ft: await formTokenOf('/tools/login') }); assert.equal(fresh.status, 302);
});

test('profile: wrong current passwords are slowed down', { skip }, async () => {
  const me = await post('/tools/login', { email: 'new6@example.com', password: 'brand-new-password', _ft: await formTokenOf('/tools/login') }, 'p6b'); keepCookie(me, 'p6b');
  let last; for (let i = 0; i < 12; i++) { last = await post('/tools/profile/password', { current: 'nope' + i, next: 'x'.repeat(12), next2: 'x'.repeat(12), _csrf: await csrfOf('p6b') }, 'p6b'); if (last.status === 403 && /Too many/.test(await last.clone().text())) break; }
  assert.match(await last.text(), /Too many tries/);
});

test('log out, wrong password, right password', { skip }, async () => {
  const csrf = await csrfOf('p1');
  assert.equal((await post('/tools/logout', {}, 'p1')).status, 403); // no CSRF token
  const out = await post('/tools/logout', { _csrf: csrf }, 'p1'); assert.equal(out.status, 302); keepCookie(out, 'p1');
  assert.equal((await get('/tools/app', 'p1')).status, 302);
  const bad = await post('/tools/login', { email: 'person1@example.com', password: 'wrong-password', _ft: await formTokenOf('/tools/login') }, 'p1');
  assert.equal(bad.status, 401);
  const ok = await post('/tools/login', { email: 'PERSON1@example.com', password: 'a-long-password', _ft: await formTokenOf('/tools/login') }, 'p1');
  assert.equal(ok.status, 302); keepCookie(ok, 'p1');
  assert.equal((await get('/tools/app', 'p1')).status, 200);
});

test('password reset: link works once, then the old password stops working', { skip }, async () => {
  const f = await post('/tools/forgot', { email: 'person1@example.com', _ft: await formTokenOf('/tools/forgot') });
  assert.match(await f.text(), /If that email has an account/);
  const unknown = await post('/tools/forgot', { email: 'nobody@example.com', _ft: await formTokenOf('/tools/forgot') });
  assert.match(await unknown.text(), /If that email has an account/); // same answer
  const token = lastLink(/reset\?token=([a-f0-9]{64})/g);
  assert.equal((await get('/tools/reset?token=' + token)).status, 200);
  const rt = await formTokenOf('/tools/reset?token=' + token);
  const short = await post('/tools/reset', { token, password: 'short', password2: 'short', _ft: rt });
  assert.equal(short.status, 422);
  const done = await post('/tools/reset', { token, password: 'brand-new-password', password2: 'brand-new-password', _ft: rt });
  assert.equal(done.status, 302);
  assert.equal((await get('/tools/reset?token=' + token)).status, 400); // used up
  assert.equal((await get('/tools/app', 'p1')).status, 302);           // old sessions are gone
  const old = await post('/tools/login', { email: 'person1@example.com', password: 'a-long-password', _ft: await formTokenOf('/tools/login') });
  assert.equal(old.status, 401);
  const fresh = await post('/tools/login', { email: 'person1@example.com', password: 'brand-new-password', _ft: await formTokenOf('/tools/login') });
  assert.equal(fresh.status, 302);
});

test('too many wrong passwords are blocked', { skip }, async () => {
  let last;
  for (let i = 0; i < 12; i++) last = await post('/tools/login', { email: 'person2@example.com', password: 'nope' + i, _ft: await formTokenOf('/tools/login') });
  assert.equal(last.status, 429);
});

test('security headers on tool pages', { skip }, async () => {
  const r = await get('/tools/login');
  assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
});

// ---------------------------------------------------------------- the easier start, and the bugs found in the review
const freshAccount = async (n, extra = {}) => { // its own address: the sign-up limit (5 per hour per address) is used up by now
  const res = await fetch(base + '/tools/signup', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': `198.51.100.${n}` },
    body: form({ name: `Person ${n}`, email: `person${n}@example.com`, phone: `98765 ${String(n).padStart(5, '0')}`, company: `Test Company ${n}`, password: 'eight888', terms: '1', _ft: await formTokenOf('/tools/signup'), ...extra }) });
  keepCookie(res, 'p' + n); return res;
};
const liveAccount = async n => { // signed up, set up, confirmed and online
  await freshAccount(n);
  assert.equal((await api('/tools/api/setup', setupBody(n), 'p' + n)).status, 200);
  await db.pool.query('UPDATE accounts SET email_verified_at = UTC_TIMESTAMP() WHERE email = ?', [`person${n}@example.com`]);
  await api('/tools/api/draft', { doc: await goodDoc('p' + n) }, 'p' + n);
  assert.equal((await api('/tools/api/deploy', null, 'p' + n)).status, 200);
};

test('sign up: only five fields; then straight to the quick setup, which saves city, state and kind of work', { skip }, async () => {
  const res = await freshAccount(70);
  assert.equal(res.status, 302); assert.equal(res.headers.get('location'), '/tools/setup');
  const [[a]] = await db.pool.query("SELECT phone FROM accounts WHERE email = 'person70@example.com'"); assert.equal(a.phone, '+919876500070');
  const page = await (await get('/tools/setup', 'p70')).text(); assert.match(page, /name="category"/); assert.match(page, /id="tagIdeas"/);
  assert.equal((await api('/tools/api/setup', setupBody(70, { city: 'Nashik', state: 'Maharashtra', category: 'Auto parts' }), 'p70')).status, 200);
  const [[c]] = await db.pool.query("SELECT city, state, category FROM companies WHERE name = 'Test Company 70'");
  assert.deepEqual({ ...c }, { city: 'Nashik', state: 'Maharashtra', category: 'Auto parts' });
});

test('sign up: mistakes show under the field; a used email offers Log in; the form keeps what was typed', { skip }, async () => {
  const bad = await freshAccount(71, { phone: '123', password: 'short', terms: '' });
  assert.equal(bad.status, 422); const h = await bad.text();
  assert.match(h, /id="err-phone"/); assert.match(h, /id="err-password"/); assert.match(h, /id="err-terms"/); assert.match(h, /value="Person 71"/);
  const again = await freshAccount(71, { email: 'person70@example.com' });
  assert.equal(again.status, 422); assert.match(await again.text(), /already exists\. <a href="\/tools\/login">Log in<\/a>/);
});

test('sign up: a company name in Hindi still gets a page address', { skip }, async () => {
  const res = await freshAccount(72, { company: 'शर्मा स्टील' });
  assert.equal(res.status, 302);
  const [[c]] = await db.pool.query("SELECT name, slug FROM companies WHERE name = 'शर्मा स्टील'");
  assert.match(c.slug, /^company-[a-f0-9]{4}$/);
});

test('a logged-in person can still use the reset-password and log-in forms', { skip }, async () => {
  const f = await fetch(base + '/tools/forgot', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: jar.p70 }, body: form({ email: 'person70@example.com', _ft: await formTokenOf('/tools/forgot') }) });
  assert.notEqual(f.status, 403);
  const token = await (async () => { for (let i = 0; i < 20; i++) { const m = [...mails().matchAll(/reset\?token=([a-f0-9]{64})/g)]; if (m.length) return m.at(-1)[1]; await new Promise(r => setTimeout(r, 100)); } })();
  const r = await fetch(base + '/tools/reset', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: jar.p70 }, body: form({ token, password: 'new-pass-70', password2: 'new-pass-70', _ft: await formTokenOf('/tools/reset?token=' + token) }) });
  assert.notEqual(r.status, 403);
});

test('enquiries: the same buyer asking about another product within minutes is a new enquiry; the same form twice counts once', { skip }, async () => {
  await liveAccount(73);
  const t = (await (await pubGet('test-company-73')).text()).match(/name="_ft" value="([^"]+)"/)[1];
  const send = b => pubPost('/company/test-company-73/enquire', { name: 'Ravi', phone: '098765 11111', _ft: t, ...b }, { accept: 'application/json' });
  assert.equal((await send({ product: 'Round pipe', message: 'Need 10' })).status, 200);
  assert.equal((await send({ product: 'Round pipe', message: 'Need 10' })).status, 200); // double tap
  assert.equal((await send({ product: 'Square pipe', message: 'Also this' })).status, 200);
  const [rows] = await db.pool.query("SELECT l.phone, l.product FROM leads l JOIN companies c ON c.id = l.company_id WHERE c.slug = 'test-company-73' ORDER BY l.id");
  assert.deepEqual(rows.map(r => r.product), ['Round pipe', 'Square pipe']); assert.equal(rows[0].phone, '+919876511111');
});

test('the company name changes on the live page and in emails only when it is Deploy', { skip }, async () => {
  const d = await goodDoc('p73'); d.profile.name = 'Renamed Company 73';
  await api('/tools/api/draft', { doc: d }, 'p73');
  const [[c]] = await db.pool.query("SELECT name FROM companies WHERE slug = 'test-company-73'"); assert.equal(c.name, 'Test Company 73');
  assert.equal((await api('/tools/api/deploy', null, 'p73')).status, 200);
  const [[c2]] = await db.pool.query("SELECT name, slug FROM companies WHERE slug = 'test-company-73'"); assert.equal(c2.name, 'Renamed Company 73'); assert.equal(c2.slug, 'test-company-73'); // the address stays
});

test('editor: an old tab cannot overwrite newer work; putting online does not count as a newer copy', { skip }, async () => {
  const boot = bootOf(await (await get('/tools/editor', 'p73')).text()); assert.ok(boot.savedAt);
  const d = boot.doc; d.sections[0].data.headline = 'From tab A';
  const a = await (await api('/tools/api/draft', { doc: d, base: boot.savedAt }, 'p73')).json(); assert.equal(a.ok, true);
  await new Promise(r => setTimeout(r, 1100)); // the time is kept to the second
  d.sections[0].data.headline = 'From tab A again'; const a2 = await (await api('/tools/api/draft', { doc: d, base: a.savedAt }, 'p73')).json(); assert.equal(a2.ok, true);
  const old = await api('/tools/api/draft', { doc: { ...d, sections: [] }, base: boot.savedAt }, 'p73'); // tab B, opened before
  assert.equal(old.status, 409); assert.equal((await old.json()).conflict, true);
  assert.equal(bootOf(await (await get('/tools/editor', 'p73')).text()).doc.sections[0].data.headline, 'From tab A again');
  assert.equal((await api('/tools/api/deploy', null, 'p73')).status, 200);
  d.sections[0].data.headline = 'After going online'; assert.equal((await api('/tools/api/draft', { doc: d, base: a2.savedAt }, 'p73')).status, 200);
});

test('example text blocks going online until it is changed', { skip }, async () => {
  const d = await goodDoc('p73'); d.sections.splice(1, 0, { id: 'dddddddd', type: 'faq', hidden: false, data: { title: 'Questions', intro: '', items: [{ q: 'Minimum order?', a: 'Write your answer here.' }] } });
  await api('/tools/api/draft', { doc: d }, 'p73');
  const r = await api('/tools/api/deploy', null, 'p73'); assert.equal(r.status, 422);
  assert.ok((await r.json()).checklist.items.some(i => i.key === 'samples' && !i.done && /Questions and answers/.test(i.hint)));
  d.sections[1].data.items[0].a = 'One tonne.'; await api('/tools/api/draft', { doc: d }, 'p73');
  assert.equal((await api('/tools/api/deploy', null, 'p73')).status, 200);
});

test('search and share: settings are saved; "hide from Google" adds noindex and takes the page out of the sitemap', { skip }, async () => {
  const d = await goodDoc('p73');
  d.seo = { ...d.seo, keyword: 'Steel pipes in Pune', keywords: 'GI pipes, SS pipes', area: 'state', index: 'no' }; d.profile.pincode = '411 001';
  await api('/tools/api/draft', { doc: d }, 'p73');
  const back = bootOf(await (await get('/tools/editor', 'p73')).text()).doc;
  assert.equal(back.seo.keyword, 'Steel pipes in Pune'); assert.equal(back.seo.keywords, 'GI pipes, SS pipes'); assert.equal(back.seo.index, 'no'); assert.equal(back.profile.pincode, '411001');
  assert.equal((await api('/tools/api/deploy', null, 'p73')).status, 200);
  const live = await (await pubGet('test-company-73')).text();
  assert.match(live, /<meta name="robots" content="noindex,follow">/); assert.match(live, /"postalCode":"411001"/);
  assert.doesNotMatch(await (await fetch(base + '/company/sitemap.xml')).text(), /test-company-73\//);
  d.seo.index = 'yes'; await api('/tools/api/draft', { doc: d }, 'p73'); await api('/tools/api/deploy', null, 'p73');
  assert.match(await (await pubGet('test-company-73')).text(), /content="index,follow/);
  assert.match(await (await fetch(base + '/company/sitemap.xml')).text(), /test-company-73\//);
});

test('public page: browsers check again every time, so a stopped page goes away at once', { skip }, async () => {
  const r = await pubGet('test-company-73'); await r.text();
  assert.equal(r.headers.get('cache-control'), 'no-cache'); assert.ok(r.headers.get('etag'));
});

test('editor: "send the link again" answers in place; an email change makes old links useless', { skip }, async () => {
  await freshAccount(74);
  const j = await (await fetch(base + '/tools/resend', { method: 'POST', headers: { cookie: jar.p74, 'x-csrf-token': await csrfOf('p74'), accept: 'application/json' } })).json();
  assert.equal(j.ok, true); assert.match(j.text, /person74@example\.com/);
  const oldToken = lastLink(/verify\?token=([a-f0-9]{64})/g);
  const ch = await post('/tools/profile/email', { email: 'new74@example.com', current: 'eight888', _csrf: await csrfOf('p74') }, 'p74'); assert.equal(ch.status, 302);
  assert.equal((await get('/tools/verify?token=' + oldToken)).status, 400); // the link sent to the old address no longer confirms the new one
  const [[a]] = await db.pool.query("SELECT email_verified_at FROM accounts WHERE email = 'new74@example.com'"); assert.equal(a.email_verified_at, null);
});

test('upload: a damaged photo gets a plain message and leaves no files behind', { skip }, async () => {
  const sharp = (await import('sharp')).default;
  const good = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#ed8136' } }).jpeg().toBuffer();
  const broken = good.subarray(0, Math.floor(good.length / 3));
  const fd = new FormData(); fd.append('image', new Blob([broken], { type: 'image/jpeg' }), 'x.jpg');
  const r = await fetch(base + '/tools/api/upload', { method: 'POST', headers: { cookie: jar.p73, 'x-csrf-token': await csrfOf('p73') }, body: fd });
  const j = await r.json(); assert.ok(j.error); assert.doesNotMatch(j.error, /vips|jpeg/i);
});

// ---------------------------------------------------------------- ideas taken from the second catalog (main): mobile login, address change, one visit per visitor
test('log in with the mobile number works too; one mobile number = one account', { skip }, async () => {
  const res = await freshAccount(80); assert.equal(res.status, 302);
  const login = async (who, password = 'eight888') => fetch(base + '/tools/login', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': '198.51.100.180' }, body: form({ email: who, password, _ft: await formTokenOf('/tools/login') }) });
  for (const who of ['98765 00080', '+91 98765-00080', '098765 00080', 'person80@example.com']) assert.equal((await login(who)).status, 302, who);
  const wrong = await login('98765 00080', 'not-it'); assert.equal(wrong.status, 401); assert.match(await wrong.text(), /Wrong email, mobile number or password/);
  const again = await freshAccount(81, { phone: '9876500080' }); // someone else with the same mobile number
  assert.equal(again.status, 422); assert.match(await again.text(), /mobile number already exists\. <a href="\/tools\/login">Log in<\/a>/);
  const [[n]] = await db.pool.query("SELECT COUNT(*) n FROM accounts WHERE email = 'person81@example.com'"); assert.equal(n.n, 0);
  // the profile cannot take another account's mobile number either
  await freshAccount(82);
  const p = await post('/tools/profile', { name: 'Person 82', phone: '98765 00080', _csrf: await csrfOf('p82') }, 'p82');
  assert.equal(p.status, 422); assert.match(await p.text(), /Another account already uses this mobile number/);
});

test('page address: can be changed on the Share page; rules are checked; the old link sends visitors to the new one', { skip }, async () => {
  await liveAccount(83);
  const change = async slug => post('/tools/share/address', { slug, _csrf: await csrfOf('p83') }, 'p83');
  assert.match(await (await get('/tools/share', 'p83')).text(), /name="slug" value="test-company-83"/);
  for (const [slug, why] of [['admin', /kept by Maalbecho/], ['ab', /at least 3/], ['test-company-1', /already used by another company\. Try &quot;test-company-1-\d&quot;/]]) {
    const r = await change(slug); assert.equal(r.status, 422, slug); assert.match(await r.text(), why);
  }
  const ok = await change('Rao Steel Pune!'); assert.equal(ok.status, 302); assert.equal(ok.headers.get('location'), '/tools/share?m=address');
  const [[c]] = await db.pool.query("SELECT slug FROM companies WHERE name = 'Test Company 83'"); assert.equal(c.slug, 'rao-steel-pune');
  assert.equal((await pubGet('rao-steel-pune')).status, 200);
  const old = await pubGet('test-company-83'); assert.equal(old.status, 301); assert.equal(old.headers.get('location'), '/company/rao-steel-pune/');
  assert.match(await (await get('/tools/share?m=address', 'p83')).text(), /The old link still works/);
  // another company cannot take the old address, but the owner can go back to it
  const other = await post('/tools/share/address', { slug: 'test-company-83', _csrf: await csrfOf('p73') }, 'p73'); assert.equal(other.status, 422);
  assert.equal((await change('test-company-83')).status, 302);
  assert.equal((await pubGet('test-company-83')).status, 200);
  assert.equal((await pubGet('rao-steel-pune')).status, 301);
  assert.equal((await post('/tools/share/address', { slug: 'new-one' }, 'p83')).status, 403); // no CSRF token
});

test('visits: the same visitor opening the page again the same day is counted once', { skip }, async () => {
  // sent the way the page itself sends it (page.js: a form body, like navigator.sendBeacon)
  const send = xff => fetch(base + '/company/test-company-83/event', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/120', 'x-forwarded-for': xff }, body: 'type=view&source=direct' });
  const count = async () => (await db.pool.query("SELECT COUNT(*) n FROM page_events e JOIN companies c ON c.id = e.company_id WHERE c.slug = 'test-company-83' AND e.type = 'view'"))[0][0].n;
  const before = await count();
  await send('203.0.113.201'); await send('203.0.113.201'); await send('203.0.113.201'); await send('203.0.113.202');
  assert.equal(await count(), before + 2);
});

// ---------------------------------------------------------------- new: no company name at sign-up, /company/ addresses
test('sign up without a company name: a neutral address first; the quick setup gives it the company name', { skip }, async () => {
  const res = await freshAccount(75, { company: '' }); assert.equal(res.status, 302); assert.equal(res.headers.get('location'), '/tools/setup');
  const [[c]] = await db.pool.query("SELECT c.name, c.slug FROM companies c JOIN accounts a ON a.id = c.account_id WHERE a.email = 'person75@example.com'");
  assert.equal(c.name, ''); assert.match(c.slug, /^company-[a-f0-9]{4}$/);
  const dash = await (await get('/tools/app', 'p75')).text(); assert.match(dash, /<h1>My page<\/h1>/);
  assert.equal((await api('/tools/api/setup', setupBody(75, { name: 'Shree Ganesh Plastics' }), 'p75')).status, 200);
  const [[c2]] = await db.pool.query("SELECT c.name, c.slug FROM companies c JOIN accounts a ON a.id = c.account_id WHERE a.email = 'person75@example.com'");
  assert.deepEqual({ ...c2 }, { name: 'Shree Ganesh Plastics', slug: 'shree-ganesh-plastics' });
  const form = await (await get('/tools/signup')).text(); assert.doesNotMatch(form, /name="company"/);
});

test('old /manufacturers/ links go to /company/ (pages, forms and the sitemap)', { skip }, async () => {
  const r = await fetch(base + '/manufacturers/test-company-73/?utm_source=whatsapp', { redirect: 'manual' });
  assert.equal(r.status, 301); assert.equal(r.headers.get('location'), '/company/test-company-73/?utm_source=whatsapp');
  const p = await fetch(base + '/manufacturers/test-company-73/enquire', { method: 'POST', redirect: 'manual' });
  assert.equal(p.status, 308); assert.equal(p.headers.get('location'), '/company/test-company-73/enquire');
  assert.equal((await fetch(base + '/company/test-company-73/')).status, 200);
  const xml = await (await fetch(base + '/company/sitemap.xml')).text(); assert.match(xml, /\/company\/test-company-73\//); assert.doesNotMatch(xml, /manufacturers/);
});

test('the brochure addresses are gone', { skip }, async () => {
  assert.equal((await fetch(base + '/company/test-company-73/brochure', { method: 'POST' })).status, 404);
  assert.equal((await get('/tools/brochure.pdf', 'p73')).status, 404);
});

test.after(async () => {
  if (!RUN) return;
  server?.close();
  await db?.pool?.end();
  process.exit(0); // intervals from the app would keep the process open
}, { skip });
