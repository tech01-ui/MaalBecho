// End-to-end tests against a real running catalog service (temporary data folder):
// sign up -> confirm email -> build the page -> deploy -> buyer sends a lead -> leads list / CSV,
// plus "one company cannot touch another", draft vs live, slug redirects, stop by staff, reports, password reset.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

process.env.CATALOG_TEST = '1';
process.env.CATALOG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-flow-'));

const sharp = (await import('sharp')).default;
const { createApp } = await import('../app.mjs');
const db = await import('../db.mjs');
const { hashPassword } = await import('../auth.mjs');

const server = createApp().listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

// ---------- a tiny browser: cookies + form/JSON/multipart helpers ----------
class Browser {
  constructor() { this.jar = {}; }
  async go(method, url, { form, json, body, headers = {}, multipart } = {}) {
    const h = { ...headers };
    const cookie = Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; ');
    if (cookie) h.cookie = cookie;
    let payload = body;
    if (form) { payload = new URLSearchParams(form).toString(); h['content-type'] = 'application/x-www-form-urlencoded'; }
    if (json) { payload = JSON.stringify(json); h['content-type'] = 'application/json'; }
    if (multipart) payload = multipart;
    const res = await fetch(ORIGIN + url, { method, headers: h, body: payload, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const v = kv.slice(i + 1); if (v) this.jar[kv.slice(0, i)] = v; else delete this.jar[kv.slice(0, i)]; }
    const text = await res.text();
    return { status: res.status, text, location: res.headers.get('location'), headers: res.headers, json: () => JSON.parse(text) };
  }
  get(url, o) { return this.go('GET', url, o); }
  post(url, o) { return this.go('POST', url, o); }
}
const pick = (html, name) => (html.match(new RegExp(`name="${name}" value="([^"]*)"`)) || [])[1];
const B = '/tools/catalog';

// Sign-up asks only for a mobile number, an email and a password. The company name comes in the first setup step.
async function signup(b, { company, email, city = 'Ludhiana', phone = '98765 43210' }) {
  const page = await b.get(`${B}/signup`);
  const r = await b.post(`${B}/signup`, { form: { _ft: pick(page.text, '_ft'), phone, email, password: 'correct horse battery' } });
  assert.equal(r.status, 302, r.text.slice(0, 500));
  assert.equal(r.location, `${B}/app/setup/company`);
  if (company) {
    const s1 = await b.get(`${B}/app/setup/company`);
    const r2 = await b.post(`${B}/app/setup/company`, { form: { _csrf: pick(s1.text, '_csrf'), name: company, city, category: 'metal' } });
    assert.equal(r2.location, `${B}/app/setup/logo`);
  }
  return r;
}
async function csrfOf(b) { return pick((await b.get(`${B}/app/settings`)).text, '_csrf'); }
async function png(color) { return sharp({ create: { width: 800, height: 600, channels: 3, background: color } }).png().toBuffer(); }
async function uploadImage(b, csrf, color = '#ed8136') {
  const fd = new FormData(); fd.append('image', new Blob([await png(color)], { type: 'image/png' }), 'p.png');
  const r = await b.post(`${B}/app/upload`, { multipart: fd, headers: { 'x-csrf-token': csrf } });
  assert.equal(r.status, 200, r.text);
  return r.json().src;
}
async function editorState(b) {
  const html = (await b.get(`${B}/app/edit`)).text;
  const rev = Number(/data-rev="(\d+)"/.exec(html)[1]);
  const page = JSON.parse(/<script type="application\/json" id="edPage">([\s\S]*?)<\/script>/.exec(html)[1]);
  return { rev, page, csrf: /data-csrf="([^"]+)"/.exec(html)[1] };
}
async function savePage(b, csrf, rev, page) { return b.go('PUT', `${B}/app/page`, { json: { rev, page }, headers: { 'x-csrf-token': csrf } }); }
async function makeReady(b) {
  const { rev, page, csrf } = await editorState(b);
  page.brand.logo = await uploadImage(b, csrf, '#12283d');
  const items = page.sections.find(s => s.type === 'products').data.items;
  for (const it of items) it.image = await uploadImage(b, csrf, `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0')}`);
  const r = await savePage(b, csrf, rev, page);
  assert.equal(r.status, 200, r.text);
  return { csrf, page, rev: r.json().rev };
}
async function deploy(b, csrf, rev) { return b.post(`${B}/app/deploy`, { form: { _csrf: csrf, rev: String(rev) } }); }
const enquiry = (slug, data) => fetch(`${ORIGIN}/manufacturers/${slug}/enquiry`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
  body: JSON.stringify({ _ts: String(Date.now() - 5000), kind: 'form', src: 'wa', ...data }) });

// ---------- shared state across the ordered tests below ----------
const A = new Browser(), Bx = new Browser();
let aSlug, aCsrf, aRev, aPage;

test('signed-out visitors are sent to log in; the app is noindex', async () => {
  const r = await new Browser().get(`${B}/app/leads`);
  assert.equal(r.status, 302);
  assert.match(r.location, /\/tools\/catalog\/login\?next=/);
  const l = await new Browser().get(`${B}/login`);
  assert.match(l.headers.get('x-robots-tag'), /noindex/);
});

test('sign up: bad input is explained, good input creates account + starter page', async () => {
  const b = new Browser();
  const page = await b.get(`${B}/signup`);
  const bad = await b.post(`${B}/signup`, { form: { _ft: pick(page.text, '_ft'), phone: '12', email: 'x', password: 'short' } });
  assert.equal(bad.status, 422);
  for (const msg of ['valid 10-digit mobile number', 'valid email', 'at least 10 characters']) assert.ok(bad.text.includes(msg), msg);
  const forged = await b.post(`${B}/signup`, { form: { _ft: '123.abc', phone: '9876543210', email: 'f@x.com', password: 'longenough1' } });
  assert.equal(forged.status, 400);
  assert.equal(db.accounts.byEmail('f@x.com'), undefined);

  await signup(A, { company: 'Sharma Steel Works', email: 'a@example.com' });
  const acc = db.accounts.byEmail('a@example.com');
  assert.equal(acc.phone, '+919876543210');
  assert.ok(acc.email_verified_at, 'no email step: the account is usable at once');
  assert.equal(db.outbox.latestTo('a@example.com'), undefined, 'no confirmation email is sent');
  const c = db.companies.byAccount(acc.id);
  aSlug = c.slug;
  assert.equal(aSlug, 'sharma-steel-works'); // the address follows the company name chosen in step 1
  assert.equal(c.status, 'draft');
  // same name again gets the next free address
  await signup(Bx, { company: 'Sharma Steel Works', email: 'b@example.com', city: 'Delhi', phone: '99887 11223' });
  assert.equal(db.companies.byAccount(db.accounts.byEmail('b@example.com').id).slug, 'sharma-steel-works-2');
});

test('sign up: an email or mobile number that already has an account is refused, and nothing is created', async () => {
  const before = db.accounts.staff().length;
  const post = async f => { const p = await new Browser().get(`${B}/signup`); return new Browser().post(`${B}/signup`, { form: { _ft: pick(p.text, '_ft'), password: 'longenough1', ...f } }); };
  // the same email in another spelling
  let r = await post({ phone: '9123456780', email: 'A@Example.com' });
  assert.equal(r.status, 409);
  assert.match(r.text, /email is already registered/);
  assert.doesNotMatch(r.text, /number is already registered/);
  // the same mobile number written differently (+91, spaces)
  r = await post({ phone: '+91 98765-43210', email: 'new@example.com' });
  assert.equal(r.status, 409);
  assert.match(r.text, /mobile number is already registered/);
  // both used
  r = await post({ phone: '98765 43210', email: 'b@example.com' });
  assert.equal(r.status, 409);
  assert.match(r.text, /email is already registered/);
  assert.match(r.text, /mobile number is already registered/);
  assert.equal(db.accounts.byEmail('new@example.com'), undefined);
  assert.equal(db.accounts.staff().length, before);
  // live check used by the form while typing
  const chk = await new Browser().get(`${B}/check?email=a%40example.com&phone=9876543210`);
  assert.deepEqual(chk.json(), { email: 'taken', phone: 'taken' });
  assert.deepEqual((await new Browser().get(`${B}/check?email=free%40example.com&phone=9123456780`)).json(), { email: 'free', phone: 'free' });
});

test('page address: starts as the company name, falls back to name + city when the name is reserved, and can be edited from the Share screen', async () => {
  const C = new Browser();
  await signup(C, { company: 'Test', email: 'c@example.com', phone: '90000 11122', city: 'Noida' }); // "test" is a reserved word
  const cc = db.companies.byAccount(db.accounts.byEmail('c@example.com').id);
  assert.equal(cc.slug, 'test-noida');
  const share = await C.get(`${B}/app/share`);
  assert.equal(share.status, 200);
  assert.match(share.text, /maalbecho\.com\/manufacturers\//);
  assert.match(share.text, /data-slugform/);
  // live check
  const chk = async q => (await C.get(`${B}/app/slug-check?slug=${q}`)).json();
  assert.equal((await chk('test-noida')).state, 'same');
  assert.equal((await chk('admin')).state, 'bad');
  assert.equal((await chk('sharma-steel-works')).state, 'taken');
  assert.equal((await chk('Noida Tees!')).state, 'free'); // typed text is cleaned to noida-tees
  // save from the Share screen
  const csrf = pick(share.text, '_csrf');
  let r = await C.post(`${B}/app/settings/slug`, { form: { _csrf: csrf, back: 'share', slug: 'Noida Tees' } });
  assert.equal(r.location, `${B}/app/share?m=slug`);
  assert.equal(db.companies.byId(cc.id).slug, 'noida-tees');
  // a bad address stays on the Share screen with the reason
  r = await C.post(`${B}/app/settings/slug`, { form: { _csrf: csrf, back: 'share', slug: 'login' } });
  assert.equal(r.status, 422);
  assert.match(r.text, /reserved/);
  assert.match(r.text, /Share your page/);
});

test('log in works with the email or the mobile number, with no code or link', async () => {
  for (const id of ['a@example.com', '98765 43210', '+919876543210']) {
    const b = new Browser(), p = await b.get(`${B}/login`);
    const r = await b.post(`${B}/login`, { form: { _ft: pick(p.text, '_ft'), login: id, password: 'correct horse battery' } });
    assert.equal(r.status, 302, id);
    assert.equal((await b.get(`${B}/app/settings`)).status, 200);
  }
  const b = new Browser(), p = await b.get(`${B}/login`);
  assert.equal((await b.post(`${B}/login`, { form: { _ft: pick(p.text, '_ft'), login: '98765 43210', password: 'wrong password!' } })).status, 401);
});

test('setup wizard: each step saves into the draft, then opens the editor', async () => {
  const s1 = await A.get(`${B}/app/setup/company`);
  const csrf = pick(s1.text, '_csrf');
  let r = await A.post(`${B}/app/setup/company`, { form: { _csrf: csrf, name: 'Sharma Steel Works', city: 'Ludhiana', category: 'metal' } });
  assert.equal(r.location, `${B}/app/setup/logo`);
  r = await A.post(`${B}/app/setup/line`, { form: { _csrf: csrf, headline: 'Steel you can trust', text: 'MS bars and GI sheets, delivered across Punjab.' } });
  assert.equal(r.location, `${B}/app/setup/products`);
  const fd = new FormData();
  fd.append('_csrf', csrf);
  fd.append('pname0', 'MS round bars'); fd.append('pdetails0', '8mm to 32mm');
  fd.append('pimage0', new Blob([await png('#336699')], { type: 'image/png' }), 'a.png');
  fd.append('pname1', 'GI sheets'); fd.append('pname2', 'हिंदी उत्पाद');
  r = await A.post(`${B}/app/setup/products`, { multipart: fd });
  assert.equal(r.location, `${B}/app/setup/contact`, r.text.slice(0, 300));
  r = await A.post(`${B}/app/setup/contact`, { form: { _csrf: csrf, phone: '98765 43210', whatsapp: '', email: 'sales@sharma.example', address: 'Focal Point, Ludhiana' } });
  r = await A.post(`${B}/app/setup/look`, { form: { _csrf: csrf, theme: 'bold', accent: 'blue', lang: 'hi' } });
  assert.equal(r.location, `${B}/app/edit`);
  const { page } = await editorState(A);
  const prods = page.sections.find(s => s.type === 'products').data.items;
  assert.deepEqual(prods.map(p => p.name), ['MS round bars', 'GI sheets', 'हिंदी उत्पाद']);
  assert.match(prods[0].image, /^\/uploads\/c\/\d+\/[a-f0-9]{12}-\d+\.webp$/);
  assert.equal(page.sections.find(s => s.type === 'hero').data.headline, 'Steel you can trust');
  assert.equal(page.contact.phone, '+919876543210');
  assert.deepEqual(page.look, { theme: 'bold', accent: 'blue', custom: '', lang: 'hi' });
  // own colour from the setup look step
  r = await A.post(`${B}/app/setup/look`, { form: { _csrf: csrf, theme: 'clean', accent: 'custom', custom: '#7a1fa2', lang: 'en' } });
  assert.equal(r.status, 302);
  assert.deepEqual((await editorState(A)).page.look, { theme: 'clean', accent: 'custom', custom: '#7a1fa2', lang: 'en' });
  await A.post(`${B}/app/setup/look`, { form: { _csrf: csrf, theme: 'bold', accent: 'blue', lang: 'hi' } });
  assert.equal(db.companies.bySlug(aSlug).setup_done, 1);
});

test('state-changing requests without the CSRF token are refused', async () => {
  const { rev, page } = await editorState(A);
  const r = await A.go('PUT', `${B}/app/page`, { json: { rev, page } });
  assert.equal(r.status, 403);
  const d = await A.post(`${B}/app/deploy`, { form: { rev: String(rev) } });
  assert.equal(d.status, 403);
});

test('deploy is refused until the checklist is complete (there is no email step)', async () => {
  ({ csrf: aCsrf, page: aPage, rev: aRev } = await makeReady(A));
  const { page, rev } = await editorState(A);
  page.contact.phone = '';
  aRev = (await savePage(A, aCsrf, rev, page)).json().rev;
  let r = await deploy(A, aCsrf, aRev);
  assert.equal(r.status, 422);
  assert.match(r.text, /add a phone number/);
  page.contact.phone = '9876543210';
  const s = await savePage(A, aCsrf, aRev, page);
  assert.equal(s.json().check.ready, true);
  aRev = s.json().rev;
});

test('autosave refuses an out-of-date revision (no lost edits between two tabs)', async () => {
  const { page } = await editorState(A);
  const r = await savePage(A, aCsrf, aRev - 1, page);
  assert.equal(r.status, 409);
  assert.equal(r.json().rev, aRev);
});

test('deploy puts the page live; draft edits stay private until the next deploy', async () => {
  const notYet = await new Browser().get(`/manufacturers/${aSlug}/`);
  assert.equal(notYet.status, 404);
  const r = await deploy(A, aCsrf, aRev);
  assert.equal(r.status, 302);
  assert.equal(r.location, `${B}/app/share?live=1`);
  const live = await new Browser().get(`/manufacturers/${aSlug}/`);
  assert.equal(live.status, 200);
  assert.match(live.text, /Steel you can trust/);
  assert.match(live.text, /lang="hi"/);
  assert.match(live.text, /Noto\+Sans\+Devanagari/); // Hindi text loads Indian-script fonts
  assert.match(live.headers.get('content-security-policy'), /script-src 'self'/);
  assert.ok(live.headers.get('etag'));
  // edit the draft: the live page does not change
  const { page, rev } = await editorState(A);
  page.sections.find(s => s.type === 'hero').data.headline = 'A brand new headline';
  aRev = (await savePage(A, aCsrf, rev, page)).json().rev;
  assert.doesNotMatch((await new Browser().get(`/manufacturers/${aSlug}/`)).text, /A brand new headline/);
  // the editor preview shows the draft, sandboxed
  const pv = await A.post(`${B}/app/preview`, { form: { _csrf: aCsrf, page: JSON.stringify(page) } });
  assert.match(pv.text, /A brand new headline/);
  const csp = pv.headers.get('content-security-policy');
  assert.match(csp, /^sandbox allow-scripts;/);
  assert.ok(!/allow-same-origin/.test(csp), 'the preview frame must never share the editor origin');
  const nonce = (csp.match(/script-src 'nonce-([^']+)'/) || [])[1];
  assert.ok(nonce && pv.text.includes('nonce="' + nonce + '"'));
  assert.ok(!/script-src[^;]*'self'/.test(csp) && !/unsafe-inline[^;]*script/.test(csp));
  // the editor refreshes the preview with a JSON request; that works the same and gets its own nonce
  const pv2 = await A.post(`${B}/app/preview`, { json: { page }, headers: { 'x-csrf-token': aCsrf } });
  assert.equal(pv2.status, 200);
  assert.match(pv2.text, /A brand new headline/);
  assert.notEqual((pv2.headers.get('content-security-policy').match(/nonce-([^']+)/) || [])[1], nonce);
  // the live page of a deployed company carries none of the editing markers
  assert.ok(!/data-ed=|preview\.js/.test((await new Browser().get(`/manufacturers/${aSlug}/`)).text));
  // the editor opens full screen with the preview frame and a nonce-free, scriptless parent policy
  const ed = await A.get(`${B}/app/edit`);
  assert.match(ed.text, /id="pvFrame"[^>]*sandbox="allow-scripts"/);
  assert.match(ed.text, /imgtools\.js/);
  assert.ok(!/class="ah"/.test(ed.text), 'no site header in the full screen editor');
  // back to live version throws the draft away
  await A.post(`${B}/app/revert`, { form: { _csrf: aCsrf } });
  const after = await editorState(A);
  assert.equal(after.page.sections.find(s => s.type === 'hero').data.headline, 'Steel you can trust');
  aRev = after.rev;
  // sitemap + share card + QR
  assert.match((await new Browser().get('/sitemap-manufacturers.xml')).text, new RegExp(`/manufacturers/${aSlug}/`));
  const og = await new Browser().get(`/manufacturers/${aSlug}/og.png`);
  assert.equal(og.status, 200);
  assert.equal(og.headers.get('content-type'), 'image/png');
  const share = await A.get(`${B}/app/share?live=1`);
  assert.match(share.text, /Your page is live/);
  assert.match(share.text, /<svg/);
  assert.match((await A.get(`${B}/app/qr.svg`)).text, /<svg/);
});

test('a buyer can send an enquiry; the company gets it by email and in the leads list', async () => {
  const prod = aPage.sections.find(s => s.type === 'products').data.items[0];
  let r = await enquiry(aSlug, { name: 'Ravi Kumar', phone: '99887 76655', email: 'ravi@buyer.example', message: 'Need 2 tonnes', kind: 'enquire', product_id: prod.id });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
  const mail = db.outbox.latestTo('sales@sharma.example');
  assert.match(mail.subject, /Ravi Kumar · MS round bars/);
  assert.equal(mail.reply_to, 'ravi@buyer.example');
  // bad input, bots and unknown pages
  r = await enquiry(aSlug, { name: 'R', phone: '1' });
  assert.equal(r.status, 422);
  r = await enquiry(aSlug, { name: 'Bot', phone: '9876543210', website: 'spam.example' });
  assert.equal(r.status, 200); // honeypot: looks fine to the bot, nothing saved
  r = await fetch(`${ORIGIN}/manufacturers/${aSlug}/enquiry`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Fast Bot', phone: '9876543210', _ts: String(Date.now() + 99999) }) });
  assert.equal(r.status, 422);
  r = await enquiry('no-such-company', { name: 'Ravi', phone: '9876543210' });
  assert.equal(r.status, 404);
  await enquiry(aSlug, { name: '=HYPERLINK("http://evil")', phone: '9876543210' });

  const list = await A.get(`${B}/app/leads`);
  assert.match(list.text, /Ravi Kumar/);
  assert.match(list.text, /MS round bars/);
  assert.doesNotMatch(list.text, /Bot/);
  const csv = await A.get(`${B}/app/leads.csv`);
  assert.match(csv.headers.get('content-disposition'), /sharma-steel-works-leads\.csv/);
  assert.ok(csv.text.includes(`"'=HYPERLINK(""http://evil"")"`));
  assert.ok(csv.text.includes('"WhatsApp"'));
  // stats: the lead was counted with its source
  assert.equal(db.stats.totals(db.companies.bySlug(aSlug).id, 7).leads, 2);
});

test('visits and clicks are counted once per visitor, bots are ignored', async () => {
  const id = db.companies.bySlug(aSlug).id;
  const before = db.stats.totals(id, 7).views;
  const beacon = (t, ua = 'Mozilla/5.0') => fetch(`${ORIGIN}/manufacturers/${aSlug}/e`, { method: 'POST', headers: { 'content-type': 'text/plain', 'user-agent': ua }, body: JSON.stringify({ t, s: 'qr' }) });
  assert.equal((await beacon('view')).status, 204);
  await beacon('view'); await beacon('view', 'Googlebot/2.1'); await beacon('wa');
  await new Promise(r => setTimeout(r, 50));
  const t = db.stats.totals(id, 7);
  assert.equal(t.views, before + 1);
  assert.equal(t.wa, 1);
  assert.deepEqual(db.stats.bySource(id, 30).find(x => x.src === 'qr').views, 1);
});

test('one company can never see or change another company\'s data', async () => {
  const bCsrf = await csrfOf(Bx);
  const aCompany = db.companies.bySlug(aSlug);
  const aLead = db.leads.list(aCompany.id)[0];
  // change A's lead status: refused, nothing changes
  const r = await Bx.post(`${B}/app/leads/${aLead.id}/status`, { form: { _csrf: bCsrf, status: 'won' }, headers: { accept: 'application/json' } });
  assert.equal(r.status, 404);
  assert.equal(db.leads.list(aCompany.id)[0].status, 'new');
  // B's screens only show B's things
  assert.doesNotMatch((await Bx.get(`${B}/app/leads`)).text, /Ravi Kumar/);
  assert.doesNotMatch((await Bx.get(`${B}/app/leads.csv`)).text, /Ravi Kumar/);
  // B tries to use A's pictures in its own page: they are stripped on save
  const { page, rev } = await editorState(Bx);
  page.brand.logo = aPage.brand.logo;
  const saved = await savePage(Bx, bCsrf, rev, page);
  assert.equal(saved.status, 200);
  assert.equal((await editorState(Bx)).page.brand.logo, '');
  // B's edits never touch A's draft
  const aDraft = db.pages.get(aCompany.id).draft_json;
  page.sections.find(s => s.type === 'hero').data.headline = 'B was here';
  await savePage(Bx, bCsrf, saved.json().rev, page);
  assert.equal(db.pages.get(aCompany.id).draft_json, aDraft);
  // A owner can change their own lead
  const own = await A.post(`${B}/app/leads/${aLead.id}/status`, { form: { _csrf: aCsrf, status: 'contacted' }, headers: { accept: 'application/json' } });
  assert.equal(own.status, 200);
  assert.equal(db.leads.list(aCompany.id).find(l => l.id === aLead.id).status, 'contacted');
  // a company owner cannot open the staff admin
  assert.equal((await A.get(`${B}/admin/`)).status, 403);
});

test('brochure: a lead first, then a signed link that expires', async () => {
  const r = await fetch(`${ORIGIN}/manufacturers/${aSlug}/brochure`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ _ts: String(Date.now() - 5000), name: 'Neha', phone: '9123456789' }) });
  const j = await r.json();
  assert.ok(j.ok);
  const page = await new Browser().get(j.url);
  assert.equal(page.status, 200);
  assert.match(page.text, /Save as PDF/);
  assert.match(page.text, /MS round bars/);
  const forged = await new Browser().get(`/manufacturers/${aSlug}/brochure?k=1.9999999999999.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`);
  assert.equal(forged.status, 302);
  assert.equal(db.leads.list(db.companies.bySlug(aSlug).id).find(l => l.name === 'Neha').kind, 'brochure');
});

test('changing the page address keeps the old link working', async () => {
  const r = await A.post(`${B}/app/settings/slug`, { form: { _csrf: aCsrf, slug: 'sharma-steel-ludhiana' } });
  assert.equal(r.status, 302);
  const old = await new Browser().get(`/manufacturers/${aSlug}/?s=wa`);
  assert.equal(old.status, 301);
  assert.equal(old.location, '/manufacturers/sharma-steel-ludhiana/?s=wa');
  assert.equal((await new Browser().get('/manufacturers/sharma-steel-ludhiana/')).status, 200);
  // reserved and taken addresses are refused
  assert.equal((await A.post(`${B}/app/settings/slug`, { form: { _csrf: aCsrf, slug: 'admin' } })).status, 422);
  assert.equal((await Bx.post(`${B}/app/settings/slug`, { form: { _csrf: await csrfOf(Bx), slug: aSlug } })).status, 422); // A's old address stays A's
  aSlug = 'sharma-steel-ludhiana';
});

test('report a page, and staff can stop it at once (410), then allow it again', async () => {
  const form = await new Browser().get(`/manufacturers/${aSlug}/report`);
  const sent = await new Browser().post(`/manufacturers/${aSlug}/report`, { form: { _ft: pick(form.text, '_ft'), reason: 'Fake company or scam', message: 'Looks fake' } });
  assert.match(sent.text, /Thank you/);
  assert.equal(db.reports.open().length, 1);

  db.accounts.create({ email: 'staff@maalbecho.example', name: 'Staff', passwordHash: hashPassword('staff password 1'), role: 'staff', verified: true });
  const S = new Browser();
  const lp = await S.get(`${B}/login`);
  const li = await S.post(`${B}/login`, { form: { _ft: pick(lp.text, '_ft'), email: 'staff@maalbecho.example', password: 'staff password 1' } });
  assert.equal(li.location, `${B}/admin/`);
  const list = await S.get(`${B}/admin/?q=sharma`);
  assert.match(list.text, /Sharma Steel Works/);
  const id = db.companies.bySlug(aSlug).id;
  const csrf = pick(list.text, '_csrf');
  await S.post(`${B}/admin/companies/${id}/stop`, { form: { _csrf: csrf, reason: 'Fake company' } });
  const stopped = await new Browser().get(`/manufacturers/${aSlug}/`);
  assert.equal(stopped.status, 410);
  assert.doesNotMatch((await new Browser().get('/sitemap-manufacturers.xml')).text, new RegExp(aSlug));
  assert.equal((await enquiry(aSlug, { name: 'Ravi', phone: '9876543210' })).status, 410);
  assert.match(db.outbox.latestTo('a@example.com').subject, /switched off/);
  // the company cannot deploy around it
  const { rev } = await editorState(A);
  assert.equal((await deploy(A, aCsrf, rev)).status, 422);
  await S.post(`${B}/admin/companies/${id}/unstop`, { form: { _csrf: csrf } });
  assert.equal(db.companies.byId(id).status, 'draft');
  assert.equal((await deploy(A, aCsrf, rev)).status, 302);
  assert.equal((await new Browser().get(`/manufacturers/${aSlug}/`)).status, 200);
  assert.ok(db.audit.recent().some(l => l.action === 'stop'));
});

test('unpublish takes the page down; deploy brings it back', async () => {
  await A.post(`${B}/app/unpublish`, { form: { _csrf: aCsrf } });
  assert.equal((await new Browser().get(`/manufacturers/${aSlug}/`)).status, 404);
  const { rev } = await editorState(A);
  await deploy(A, aCsrf, rev);
  assert.equal((await new Browser().get(`/manufacturers/${aSlug}/`)).status, 200);
});

test('password reset: one-time link, logs out every session', async () => {
  const b = new Browser();
  const f = await b.get(`${B}/forgot`);
  const r = await b.post(`${B}/forgot`, { form: { _ft: pick(f.text, '_ft'), email: 'a@example.com' } });
  assert.match(r.text, /If an account exists/);
  const unknown = await b.post(`${B}/forgot`, { form: { _ft: pick(f.text, '_ft'), email: 'nobody@example.com' } });
  assert.match(unknown.text, /If an account exists/); // same answer: no account fishing
  const t = /reset\?t=([\w-]+)/.exec(db.outbox.latestTo('a@example.com').text)[1];
  const form = await b.get(`${B}/reset?t=${t}`);
  const done = await b.post(`${B}/reset`, { form: { _ft: pick(form.text, '_ft'), t, password: 'a new long password' } });
  assert.match(done.text, /Password changed/);
  assert.equal((await A.get(`${B}/app/leads`)).status, 302); // old session ended
  const again = await b.post(`${B}/reset`, { form: { _ft: pick(form.text, '_ft'), t, password: 'another long password' } });
  assert.equal(again.status, 400); // link already used
  const lp = await A.get(`${B}/login`);
  const li = await A.post(`${B}/login`, { form: { _ft: pick(lp.text, '_ft'), email: 'a@example.com', password: 'a new long password' } });
  assert.equal(li.location, `${B}/app/`);
  const wrong = await new Browser().post(`${B}/login`, { form: { _ft: pick(lp.text, '_ft'), email: 'a@example.com', password: 'a new long passwor' } });
  assert.equal(wrong.status, 401);
});

test('public marketing pages render with the site layout', async () => {
  const tools = await new Browser().get('/tools/');
  assert.match(tools.text, /Digital Catalog/);
  assert.match(tools.text, /aria-current="page">Tools/);
  const land = await new Browser().get(`${B}/`);
  assert.match(land.text, /Make your catalog page in 5 minutes/);
});
