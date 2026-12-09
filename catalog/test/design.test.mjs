// Tests that need no database: brand colours, the user's icon, new page options (hero, section background) and how the page is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normHex, isHex, contrast, onAccent, inkFor, softFor, accentVars, luminance, NAVY } from '../color.mjs';
import { initials, avatarColor } from '../avatar.mjs';
import { normalizeDoc, buildDoc, SECTION_TYPES, TYPE, BG_OPTIONS } from '../sections.mjs';
import { renderPage } from '../render.mjs';
import { layout } from '../shell.mjs';

const C = 4;
const base = { name: 'Sharma Steel', tagline: 'steel pipes and fittings', city: 'Pune', state: 'Maharashtra', phone: '+919876543210', email: 'a@b.in', template: 'clean', accent: '#1d5fa8', lang: 'en',
  about: 'We make pipes.', products: [{ name: 'Round pipe', desc: 'Strong' }, { name: 'Flange' }, { name: 'Elbow' }] };
const doc = (extra = {}) => ({ ...buildDoc(base, { companyId: C }), ...extra });
const hero = d => d.sections.find(s => s.type === 'hero');
const html = (d, o = {}) => renderPage(d, { slug: 'sharma-steel' }, o);

// ---------------------------------------------------------------- colours
test('colour: any #rrggbb or #rgb is accepted and written the same way; other text is refused', () => {
  assert.equal(normHex('#1D5FA8'), '#1d5fa8'); assert.equal(normHex(' #16A '), '#1166aa'); assert.equal(normHex('1d5fa8'), '');
  for (const bad of ['red', '#12345', '#12345g', 'javascript:alert(1)', '#fff;}</style>', '', null, undefined, 5]) assert.equal(isHex(bad), false, String(bad));
});

test('colour: text on the brand colour is always the more readable of white and navy', () => {
  for (const hex of ['#ffffff', '#ffe600', '#ed8136', '#f4a8a8', '#c0392b', '#1d5fa8', '#12283d', '#000000', '#6b3fa0', '#7fdbca']) {
    const on = onAccent(hex), other = on === '#ffffff' ? NAVY : '#ffffff';
    assert.ok(contrast(hex, on) >= contrast(hex, other), hex);
  }
  assert.equal(onAccent('#ffffff'), NAVY); assert.equal(onAccent('#000000'), '#ffffff'); assert.equal(onAccent('#12283d'), '#ffffff');
});

test('colour: the text shade of a light colour is dark enough to read on white', () => {
  for (const hex of ['#ffe600', '#ed8136', '#7fdbca', '#f4a8a8', '#ffffff']) assert.ok(contrast(inkFor(hex), '#ffffff') >= 4.5, hex);
  assert.equal(inkFor('#12283d'), '#12283d'); // already dark: unchanged
  assert.ok(luminance(softFor('#c0392b')) > 0.8); // a very light tint
});

test('colour: the page gets all four colour variables, safe even for odd input', () => {
  const v = accentVars('#1D5FA8'); assert.match(v, /--accent:#1d5fa8;--on-accent:#ffffff;--accent-ink:#1d5fa8;--accent-soft:#[0-9a-f]{6}$/);
  assert.match(accentVars('not a colour'), /--accent:#ed8136/); assert.doesNotMatch(accentVars('red;background:url(x)'), /url/);
});

// ---------------------------------------------------------------- the user's icon
test('icon: initials and a steady colour', () => {
  assert.equal(initials('Asha Sharma'), 'AS'); assert.equal(initials('ravi'), 'R'); assert.equal(initials('  anil  kumar  verma '), 'AV'); assert.equal(initials(''), '?'); assert.equal(initials(null), '?');
  assert.equal(initials('आशा शर्मा').length > 0, true);
  assert.equal(avatarColor('Asha Sharma'), avatarColor('Asha Sharma')); assert.match(avatarColor('x'), /^#[0-9a-f]{6}$/);
  for (const n of ['Asha', 'Ravi', 'Meera', 'Kiran', 'Zoya']) assert.ok(contrast(avatarColor(n), '#ffffff') >= 4.5, n); // white initials stay readable
});

// ---------------------------------------------------------------- page options
test('options: any brand colour is kept; a bad colour falls back to the default', () => {
  assert.equal(normalizeDoc({ accent: '#7A1FA2' }, { companyId: C }).doc.accent, '#7a1fa2');
  assert.equal(normalizeDoc({ accent: 'url(x)' }, { companyId: C }).doc.accent, '#ed8136');
});

test('options: the hero keeps its new choices and falls back to safe defaults', () => {
  const d = normalizeDoc({ sections: [{ type: 'hero', data: { headline: 'H', layout: 'background', align: 'center', overlay: 'dark', height: 'tall', imageSide: 'left', imageSize: 'large', whatsapp: 'no' } }] }, { companyId: C }).doc;
  assert.deepEqual(['layout', 'align', 'overlay', 'height', 'imageSide', 'imageSize', 'whatsapp'].map(k => d.sections[0].data[k]), ['background', 'center', 'dark', 'tall', 'left', 'large', 'no']);
  const bad = normalizeDoc({ sections: [{ type: 'hero', data: { layout: '<script>', align: 'up', overlay: 'x', height: 5, imageSide: 'top', imageSize: 'huge', whatsapp: 'maybe' } }] }, { companyId: C }).doc.sections[0].data;
  assert.deepEqual(['layout', 'align', 'overlay', 'height', 'imageSide', 'imageSize', 'whatsapp'].map(k => bad[k]), ['split', 'left', 'medium', 'standard', 'right', 'medium', 'yes']);
  const old = normalizeDoc({ sections: [{ type: 'hero', data: { headline: 'Old page', image: '' } }] }, { companyId: C }).doc.sections[0].data; // a page saved before these options existed
  assert.equal(old.layout, 'split'); assert.equal(old.align, 'left');
});

test('options: section background is one of the allowed values; old sections are "automatic"', () => {
  const d = normalizeDoc({ sections: [{ type: 'faq', bg: 'dark' }, { type: 'text', bg: 'neon' }, { type: 'why' }] }, { companyId: C }).doc;
  assert.deepEqual(d.sections.map(s => s.bg), ['dark', 'auto', 'auto']); assert.deepEqual(BG_OPTIONS.map(o => o[0]), ['auto', 'white', 'light', 'dark', 'accent']);
});

test('options: fields that depend on another field name it, and the target really exists', () => {
  const h = TYPE.hero.fields; assert.deepEqual(h.find(f => f.name === 'imageSide').showIf, ['layout', ['split']]); assert.deepEqual(h.find(f => f.name === 'overlay').showIf, ['layout', ['background']]);
  for (const t of SECTION_TYPES) for (const f of t.fields) if (f.showIf) { const ctl = t.fields.find(x => x.name === f.showIf[0]); assert.ok(ctl && ctl.k === 'select', `${t.id}.${f.name}`); for (const v of f.showIf[1]) assert.ok(ctl.options.some(o => o[0] === v), `${t.id}.${f.name}=${v}`); }
});

test('options: every select has the default as its first choice and a sample value that is allowed', () => {
  for (const t of SECTION_TYPES) for (const f of t.fields) if (f.k === 'select' && f.name in t.sample) assert.ok(f.options.some(o => o[0] === t.sample[f.name]), `${t.id}.${f.name}`);
});

// ---------------------------------------------------------------- the drawn page
test('hero: side by side by default, photo on the right, medium size', () => {
  const d = doc(); hero(d).data.image = `/uploads/tools/${C}/aaaaaaaaaaaa-960.webp`;
  assert.match(html(d), /<section class="pg-hero is-split side-right size-medium al-left">/);
  hero(d).data.imageSide = 'left'; hero(d).data.imageSize = 'small'; hero(d).data.align = 'center';
  assert.match(html(d), /<section class="pg-hero is-split side-left size-small al-center">/);
});

test('hero: photo as the background with overlay and height; without a photo it still has a background', () => {
  const d = doc(); Object.assign(hero(d).data, { layout: 'background', image: `/uploads/tools/${C}/aaaaaaaaaaaa-960.webp`, overlay: 'dark', height: 'tall', align: 'right' });
  const h = html(d); assert.match(h, /<section class="pg-hero is-bg ov-dark h-tall al-right">/); assert.match(h, /<div class="pg-herobg"><img/);
  hero(d).data.image = ''; const none = html(d); assert.match(none, /is-bg ov-dark h-tall al-right no-photo/); assert.doesNotMatch(none, /pg-herobg/);
});

test('hero: text only, and the side-by-side layout without a photo shows text only', () => {
  const d = doc(); hero(d).data.layout = 'text'; assert.match(html(d), /<section class="pg-hero is-text al-left">/);
  hero(d).data.layout = 'split'; hero(d).data.image = ''; assert.match(html(d), /<section class="pg-hero is-text/);
});

test('hero: the WhatsApp button can be hidden; the headline is always the only h1', () => {
  const d = doc(); d.profile.whatsapp = '+919876543210';
  const heroPart = h => h.slice(h.indexOf('<section class="pg-hero'), h.indexOf('</section>', h.indexOf('<section class="pg-hero')));
  assert.match(heroPart(html(d)), /WhatsApp us/); hero(d).data.whatsapp = 'no'; assert.doesNotMatch(heroPart(html(d)), /WhatsApp us/);
  assert.equal((html(d).match(/<h1>/g) || []).length, 1);
});

test('page: every section sits in the same container, and backgrounds alternate by themselves', () => {
  const d = doc(); for (const t of ['why', 'faq', 'testimonials']) d.sections.find(s => s.type === t).hidden = false;
  const h = html(d), secs = [...h.matchAll(/<section class="pg-sec[^"]*bg-(\w+)"/g)].map(m => m[1]);
  assert.ok(secs.length >= 5); for (let i = 1; i < secs.length; i++) assert.notEqual(secs[i], secs[i - 1], secs.join(','));
  assert.equal((h.match(/<section class="pg-sec[^"]*"[^>]*><div class="pg-wrap">/g) || []).length, secs.length); // same wrapper everywhere
});

test('page: a section can choose its own background, and the numbers strip is dark by default', () => {
  const d = doc(); const about = d.sections.find(s => s.type === 'about'); about.bg = 'accent';
  assert.match(html(d), /<section class="pg-sec bg-accent" id="about">/);
  const nums = d.sections.find(s => s.type === 'numbers'); nums.hidden = false; assert.match(html(d), /<section class="pg-sec is-stats bg-dark">/);
});

test('page: the colour variables are on the body, and the phone bar only exists once', () => {
  const h = html(doc()); assert.match(h, /<body class="t-clean"[^>]*style="--accent:#1d5fa8;--on-accent:#ffffff/); assert.match(h, /<meta name="theme-color" content="#1d5fa8">/);
  assert.equal((h.match(/class="pg-sticky"/g) || []).length, 1);
});

test('page: the preview bar goes above the header (it does not cover it); the header has a phone menu', () => {
  const h = html(doc(), { preview: true, banner: '<div class="pg-previewbar">PREVIEW</div>' });
  assert.ok(h.indexOf('pg-previewbar') < h.indexOf('class="pg-head"')); assert.match(h, /<input type="checkbox" id="pgnav" class="pg-navt"/); assert.match(h, /<label for="pgnav" class="pg-menubtn"[^>]*aria-controls="pgdrawer"[^>]*aria-expanded="false"/);
  assert.match(h, /<aside class="pg-drawer" id="pgdrawer"/); assert.match(h, /class="pg-close"[^>]*aria-label="Close menu"/); assert.match(h, /<label for="pgnav" class="pg-scrim">/);
  assert.ok(h.indexOf('id="pgnav"') < h.indexOf('class="pg-head"') && h.indexOf('class="pg-head"') < h.indexOf('class="pg-drawer"')); // the checkbox comes first so CSS can open the menu
  assert.match(h, /<nav class="pg-drawernav"[\s\S]*href="#about"[\s\S]*<\/nav>/); assert.match(h, /class="pg-drawercta"[\s\S]*Call us[\s\S]*Enquire now/);
});

test('page: the footer has company, quick links and contact; Report this page only on the live page', () => {
  const live = html(doc()); assert.match(live, /<h4>Quick links<\/h4>/); assert.match(live, /<h4>Get in touch<\/h4>/); assert.match(live, /Report this page/); assert.match(live, /&copy; \d{4} Sharma Steel/);
  assert.doesNotMatch(html(doc(), { preview: true }), /Report this page/);
});

test('page: about with a photo, products columns, gallery columns, why style and map link', () => {
  const d = doc(); const about = d.sections.find(s => s.type === 'about'); about.data.image = `/uploads/tools/${C}/bbbbbbbbbbbb-960.webp`; about.data.imageSide = 'left';
  assert.match(html(d), /<div class="pg-about has-img side-left">/);
  d.sections.find(s => s.type === 'products').data.columns = '4'; d.sections.find(s => s.type === 'products').data.shape = 'square';
  assert.match(html(d), /<div class="pg-grid cols-4 shape-square">/);
  const why = d.sections.find(s => s.type === 'why'); why.hidden = false; why.data.style = 'ticks'; assert.match(html(d), /class="pg-ico tick"/);
  d.profile.mapUrl = 'https://maps.google.com/?q=Pune'; assert.match(html(d), /Get directions/);
  d.profile.mapUrl = ''; assert.doesNotMatch(html(d), /Get directions/);
});

test('page: nothing a company types can break out, in the new fields too', () => {
  const evil = '"><script>alert(1)</script>', d = doc();
  const h0 = hero(d).data; Object.assign(h0, { headline: evil, subline: evil, button: evil }); d.sections.find(s => s.type === 'products').data.eyebrow = evil;
  const fq = d.sections.find(s => s.type === 'faq'); fq.hidden = false; fq.data.eyebrow = evil; fq.data.intro = evil; fq.data.items = [{ q: evil, a: evil }];
  const t = d.sections.find(s => s.type === 'testimonials'); t.hidden = false; t.data.items = [{ quote: evil, name: evil, role: evil }];
  d.profile.address = evil;
  const out = html(d); assert.doesNotMatch(out, /<script>alert/); assert.ok(out.includes('&lt;script&gt;'));
});

// ---------------------------------------------------------------- tool frame
test('frame: logged-in pages get the left menu and the user icon; visitors get the header and footer', () => {
  const user = { name: 'Asha Sharma', email: 'a@b.in', role: 'owner', newLeads: 3, openReports: 0 };
  const app = layout({ title: 'X', body: '<p>hi</p>', user, csrf: 'tok', mode: 'app', active: 'leads' });
  assert.match(app, /<aside class="side"/); assert.match(app, /class="side-link on" aria-current="page"/); assert.match(app, />AS<\/span>/); assert.match(app, /<em class="badge-n">3<\/em>/); assert.doesNotMatch(app, /Maalbecho team/);
  assert.match(app, /action="\/tools\/logout"/); assert.match(app, /href="\/tools\/profile"/);
  assert.match(layout({ title: 'X', body: '', user: { ...user, role: 'admin', openReports: 2 }, csrf: 't', mode: 'app' }), /Maalbecho team[\s\S]*<em class="badge-n">2<\/em>/);
  const site = layout({ title: 'X', body: '<p>hi</p>' }); assert.match(site, /<header class="mbhead">/); assert.match(site, /href="\/tools\/signup">Sign up</); assert.doesNotMatch(site, /<aside/);
  assert.match(layout({ title: 'X', body: '<p>hi</p>', mode: 'app' }), /class="mbhead"/); // no user: public frame, never an empty menu
});

test('header: the Digital Catalog pages use exactly the main site header (same links, buttons and menu button)', async () => {
  const { siteHeader } = await import('../../build/templates.mjs');
  const visitor = layout({ title: 'X', body: '' }), main = siteHeader();
  assert.ok(visitor.includes(main), 'the same header markup as the main site');
  for (const t of ['Who we help', 'Why Maalbecho', 'Case studies', 'Blog', 'Free Digital Brochure', 'Sign up', 'Discuss my business']) assert.ok(main.includes(t), t);
  assert.match(main, /<button class="menu-btn"[^>]*aria-controls="navlinks"/);
  const member = layout({ title: 'X', body: '', user: { name: 'A B', email: 'a@b.in' } });
  const memberHead = member.slice(member.indexOf('<header'), member.indexOf('</header>'));
  assert.match(memberHead, /<a class="btn secondary nav-signup" href="\/tools\/app">My page<\/a>/); assert.doesNotMatch(memberHead, />Sign up</);
  assert.match(layout({ title: 'X', body: '', path: '/tools/digital-catalog/' }), /href="\/tools\/digital-catalog\/" aria-current="page">Free Digital Brochure/);
});

test('footer: the Digital Catalog pages use exactly the main site footer', async () => {
  const { siteFooter } = await import('../../build/templates.mjs');
  const f = siteFooter(), page = layout({ title: 'X', body: '' });
  assert.ok(page.includes(f)); assert.doesNotMatch(page, /sitefoot/);
  for (const t of ['Case studies', 'Blog', 'Free Digital Brochure', 'Sign up', 'Privacy Policy', 'Team Variance']) assert.ok(f.includes(t), t);
});

test('frame: user text is escaped in the icon menu', () => {
  const out = layout({ title: 'X', body: '', user: { name: '<img src=x onerror=1>', email: '"><script>1</script>', role: 'owner' }, csrf: 't', mode: 'app' });
  assert.doesNotMatch(out, /<img src=x/); assert.doesNotMatch(out, /<script>1/);
});

test('page: with no sections to link to there is no menu button and no empty drawer', () => {
  const d = doc(); d.sections = d.sections.filter(s => s.type === 'hero');
  const h = html(d); assert.doesNotMatch(h, /pgnav|pg-drawer|pg-menubtn/);
});

// ---------------------------------------------------------------- enquiry pop-up, icons, floating buttons
const live = d => html(d, { formToken: 'tok', canonical: 'https://x.test/' });
const sectionOf = (h, id) => h.slice(h.indexOf(`id="${id}"`), h.indexOf('</section>', h.indexOf(`id="${id}"`)));

test('enquire: every "ask" button opens the pop-up form (and still links to the form on the page)', () => {
  const h = live(doc());
  assert.match(h, /<dialog class="pg-modal" id="pgenq" aria-labelledby="pgenq-title">/); assert.match(h, /name="_ft" value="tok"/); assert.match(h, /id="enq-product-m"/);
  assert.match(h, /<form class="pg-form" method="post" action="\/company\/sharma-steel\/enquire" data-enquiry>/);
  const heroBtn = h.match(/<a class="pg-btn" (href="#contact"[^>]*)>Get a quote<\/a>/); assert.ok(heroBtn && /data-enquire/.test(heroBtn[1]), 'hero button');
  assert.equal((h.match(/class="pg-btn sm" href="#contact" data-product="[^"]+" data-enquire/g) || []).length, 3); // one per product card, each knows its product
  assert.match(h, /<a class="pg-btn sm" href="#contact" data-enquire data-track="enquire">Enquire<\/a>/); // header
  assert.match(h, /<a class="main" href="#contact" data-enquire[^>]*>[\s\S]*?<span>Enquire<\/span>/); // phone bar
  assert.match(h, /class="pg-drawercta"[\s\S]*data-enquire[^>]*>[\s\S]*Enquire now/);
});

test('enquire: the editor preview has no pop-up (it cannot send), but the buttons still go to the form', () => {
  const h = html(doc(), { preview: true });
  assert.doesNotMatch(h, /pgenq|<dialog/); assert.match(h, /<a class="pg-btn" href="#contact"/);
});

test('enquire: with the contact section off, buttons open WhatsApp (or a call) instead of doing nothing', () => {
  const d = doc(); d.profile.whatsapp = '+919876543210'; d.sections.find(s => s.type === 'contact').hidden = true;
  const h = live(d);
  assert.doesNotMatch(h, /pgenq|data-enquire|href="#contact"/);
  assert.match(h, /<a class="pg-btn" href="https:\/\/wa\.me\/919876543210\?text=Hello%20Sharma%20Steel" target="_blank" rel="noopener" data-track="whatsapp">Get a quote<\/a>/);
  assert.match(h, /href="https:\/\/wa\.me\/919876543210\?text=Hello%20Sharma%20Steel%2C%20I%20want%20to%20know%20about%20Round%20pipe"/); // the product button asks about that product
  d.profile.whatsapp = ''; const callOnly = live(d); assert.match(callOnly, /<a class="pg-btn" href="tel:\+919876543210" data-track="call">Get a quote<\/a>/);
  d.profile.phone = ''; assert.match(live(d), /<a class="pg-btn" href="#top">Get a quote<\/a>/); // nothing to call: it just goes to the top
});

test('buttons: the phone bar has icons, WhatsApp is the brand colour class, and Call/Enquire keep their own', () => {
  const d = doc(); d.profile.whatsapp = '+919876543210'; const h = live(d);
  const bar = h.slice(h.indexOf('<div class="pg-sticky">'), h.indexOf('</div>', h.indexOf('<div class="pg-sticky">')));
  assert.match(bar, /<a class="call"[^>]*><svg class="pg-ic"[\s\S]*<span>Call<\/span>/); assert.match(bar, /<a class="wa"[^>]*><svg class="pg-ic" viewBox="0 0 24 24"[^>]*fill="currentColor"[\s\S]*<span>WhatsApp<\/span>/);
  assert.match(bar, /<a class="main"[^>]*><svg class="pg-ic"[\s\S]*<span>Enquire<\/span>/); assert.equal((bar.match(/<svg/g) || []).length, 3);
  assert.match(h, /class="pg-btn wa"[^>]*>[\s\S]*?<svg[\s\S]*?WhatsApp us/); // the hero button too
});

test('floating buttons: WhatsApp circle and back-to-top are on the page; no WhatsApp circle without a number', () => {
  const d = doc(); d.profile.whatsapp = '+919876543210';
  const h = live(d), fl = h.slice(h.indexOf('<div class="pg-float">'), h.indexOf('</div>', h.indexOf('<div class="pg-float">')));
  assert.match(fl, /class="pg-fab wa" href="https:\/\/wa\.me\/919876543210\?text=Hello%20Sharma%20Steel"[^>]*aria-label="Chat on WhatsApp"/); assert.match(fl, /class="pg-fab top" href="#top" aria-label="Back to top"/); assert.match(fl, /<svg class="pg-ring"[\s\S]*class="bar"[\s\S]*<span class="pg-pct"[^>]*>0%<\/span>/); // a progress ring with the percentage in the middle
  d.profile.whatsapp = ''; const none = live(d); assert.doesNotMatch(none.slice(none.indexOf('<div class="pg-float">'), none.indexOf('</div>', none.indexOf('<div class="pg-float">'))), /pg-fab wa/);
  assert.match(none, /pg-fab top/);
});

test('pop-up text: the company\'s words are used and escaped', () => {
  const d = doc(); const c = d.sections.find(s => s.type === 'contact'); c.data.text = '<b>Call</b> us "now"'; c.data.button = 'Ask <now>';
  const h = live(d), m = h.slice(h.indexOf('<dialog'), h.indexOf('</dialog>'));
  assert.match(m, /&lt;b&gt;Call&lt;\/b&gt; us &quot;now&quot;/); assert.match(m, />Ask &lt;now&gt;<\/button>/); assert.doesNotMatch(m, /<b>Call/);
});

test('frame: the editor opens in the same tab (no pile of tabs on a phone); every menu item stays in the same tab', () => {
  const app = layout({ title: 'X', body: '', user: { name: 'Asha', email: 'a@b.in', role: 'owner' }, csrf: 't', mode: 'app', active: 'app' });
  assert.match(app, /<a href="\/tools\/editor" class="side-link">[\s\S]*?Edit page/);
  assert.match(app, /<a class="btn sm secondary hide-sm" href="\/tools\/editor">Edit my page<\/a>/);
  for (const href of ['/tools/app', '/tools/editor', '/tools/leads', '/tools/share', '/tools/profile']) assert.doesNotMatch(app, new RegExp(`<a href="${href.replace(/\//g, '\\/')}"[^>]*target=`), href);
});

test('text sections: heading and content sit side by side (no empty strip on the right); About with a photo keeps its photo layout', () => {
  const d = doc(); for (const t of ['faq', 'text']) { const sec = d.sections.find(s => s.type === t); if (sec) sec.hidden = false; }
  d.sections.find(s => s.type === 'faq').data.items = [{ q: 'Question?', a: 'Answer.' }];
  const h = html(d);
  assert.match(h, /id="about"><div class="pg-wrap"><div class="pg-split2"><div class="pg-splithead"><header class="pg-sechead">[\s\S]*?<\/header><\/div><div class="pg-prose">/);
  assert.match(h, /id="faq"><div class="pg-wrap"><div class="pg-split2"><div class="pg-splithead">[\s\S]*?<\/div><div class="pg-faq"><details>/);
  const about = d.sections.find(s => s.type === 'about'); about.data.image = `/uploads/tools/${C}/bbbbbbbbbbbb-960.webp`;
  const withPhoto = html(d); assert.match(withPhoto, /<div class="pg-about has-img side-right">/); assert.doesNotMatch(withPhoto.slice(withPhoto.indexOf('id="about"'), withPhoto.indexOf('id="about"') + 400), /pg-split2/);
});


// ---------------------------------------------------------------- the company's own WhatsApp message
test('whatsapp message: the default is "Hello <company>" on every WhatsApp button', () => {
  const d = doc(); d.profile.whatsapp = '+919876543210'; const h = live(d);
  const links = [...h.matchAll(/href="(https:\/\/wa\.me\/919876543210[^"]*)"/g)].map(m => m[1]);
  assert.ok(links.length >= 5, `hero, bar, floating, menu, contact: ${links.length}`);
  for (const l of links) assert.equal(l, 'https://wa.me/919876543210?text=Hello%20Sharma%20Steel', l);
});

test('whatsapp message: the company can write its own; {company} becomes the company name; it is used everywhere', () => {
  const d = doc(); d.profile.whatsapp = '+919876543210'; d.profile.whatsappMessage = 'Hi {company}!  I saw your page & need a price (urgent) ?';
  const h = live(d), want = 'https://wa.me/919876543210?text=' + encodeURIComponent('Hi Sharma Steel! I saw your page & need a price (urgent) ?');
  const links = [...h.matchAll(/href="(https:\/\/wa\.me\/919876543210[^"]*)"/g)].map(m => m[1].replace(/&amp;/g, '&'));
  assert.ok(links.length >= 5); for (const l of links) assert.equal(l, want);
  assert.doesNotMatch(h, /Hello%20Sharma%20Steel/); assert.ok(h.includes('%26')); // the & inside the message is encoded, so it cannot cut the message short
});

test('whatsapp message: with no contact form, a product button adds "I want to know about <product>" to the company\'s message', () => {
  const d = doc(); d.profile.whatsapp = '+919876543210'; d.profile.whatsappMessage = 'Hello {company}, I have a question.'; d.sections.find(s => s.type === 'contact').hidden = true;
  const h = live(d);
  assert.ok(h.includes('href="https://wa.me/919876543210?text=' + encodeURIComponent('Hello Sharma Steel, I have a question, I want to know about Round pipe') + '"'));
});

test('whatsapp message: cleaned when saved (one line, at most 200 letters); empty means the default', () => {
  const clean = m => normalizeDoc({ profile: { name: 'Co', whatsapp: '9876543210', whatsappMessage: m } }, { companyId: C }).doc.profile.whatsappMessage;
  assert.equal(clean('  Hello\n\n {company}\t! '), 'Hello {company} !'); assert.equal(clean('x'.repeat(500)).length, 200); assert.equal(clean(undefined), ''); assert.equal(clean(12345), '12345');
  const d = doc(); d.profile.whatsapp = '+919876543210'; d.profile.whatsappMessage = ''; assert.match(live(d), /text=Hello%20Sharma%20Steel"/);
});

test('whatsapp message: the field is in Company details and is built for the editor', async () => {
  const { PROFILE_FIELDS } = await import('../sections.mjs'); const f = PROFILE_FIELDS.find(x => x.name === 'whatsappMessage');
  assert.ok(f && f.k === 'textarea' && f.max === 200 && /\{company\}/.test(f.help));
  assert.equal(PROFILE_FIELDS.findIndex(x => x.name === 'whatsapp') + 1, PROFILE_FIELDS.findIndex(x => x.name === 'whatsappMessage')); // right under the number
});

test('whatsapp message: a message with quotes or tags cannot break the page', () => {
  const d = doc(); d.profile.whatsapp = '+919876543210'; d.profile.whatsappMessage = '"><script>alert(1)</script>';
  const h = live(d); assert.doesNotMatch(h, /<script>alert/); assert.match(h, /text=%22%3E%3Cscript%3Ealert\(1\)%3C%2Fscript%3E/);
});


// ---------------------------------------------------------------- digital brochure: no PDF download, a "Made with Maalbecho" strip, up to 50 products
test('page: no brochure download section, and the contact section has no brochure fields any more', () => {
  const h = html(doc(), { formToken: 'x' });
  assert.doesNotMatch(h, /id="brochure"|data-brochure|Download our brochure/);
  assert.deepEqual(TYPE.contact.fields.map(f => f.name), ['title', 'text', 'button']);
  const old = normalizeDoc({ sections: [{ type: 'contact', data: { title: 'T', brochure: 'on', brochureTitle: 'x' } }] }, { companyId: C }).doc.sections[0].data;
  assert.equal(old.brochure, undefined); assert.equal(old.brochureTitle, undefined); // saved pages from before are cleaned
});

test('page: a "Made with Maalbecho" strip above the footer invites visitors to sign up (with the company in the link)', () => {
  const h = html(doc());
  const strip = h.slice(h.indexOf('<aside class="pg-madeby"'), h.indexOf('<footer class="pg-foot"'));
  assert.match(strip, /<img src="\/assets\/brand\/maalbecho-box\.png"/); assert.match(strip, /maalbecho<i>\.<\/i>/); assert.match(strip, /Made with Maalbecho/); assert.match(strip, /digital brochure like this/);
  assert.match(strip, /href="https:\/\/maalbecho\.com\/tools\/digital-catalog\/\?utm_source=company-page/);
  assert.match(strip, /href="https:\/\/maalbecho\.com\/tools\/signup\?utm_source=company-page&amp;utm_medium=madeby&amp;utm_campaign=sharma-steel"/);
  assert.ok(h.indexOf('</main>') < h.indexOf('class="pg-madeby"') && h.indexOf('class="pg-madeby"') < h.indexOf('<footer class="pg-foot"'));
  assert.doesNotMatch(renderPage(doc(), { slug: '"><x' }), /utm_campaign="><x/); // the address is escaped
});

test('products: up to 50 can be saved; one product is enough to go online', async () => {
  const { checklist } = await import('../sections.mjs');
  const items = Array.from({ length: 60 }, (_, i) => ({ name: 'P' + i }));
  const d = doc(); d.sections.find(s => s.type === 'products').data.items = items;
  assert.equal(normalizeDoc(d, { companyId: C }).doc.sections.find(s => s.type === 'products').data.items.length, 50);
  const one = doc(); one.sections.find(s => s.type === 'products').data.items = [{ name: 'Only one' }];
  const c = checklist(one, { verified: true });
  assert.equal(c.canDeploy, true); assert.equal(c.items.find(i => i.key === 'products').required, false);
});

test('page addresses: company pages are at /company/<name>/', () => {
  const h = html(doc(), { formToken: 'x' });
  assert.match(h, /action="\/company\/sharma-steel\/enquire"/); assert.match(h, /href="\/company\/assets\/page\.css/);
  assert.doesNotMatch(h, /\/manufacturers\//);
});

test('not found: a centred message with two ways out; the footer stays at the bottom of the screen', async () => {
  const V = await import('../views.mjs');
  const h = V.pageNotFound();
  assert.match(h, /<div class="state-wrap"><div class="state-card"><p class="state-code">404<\/p>/);
  assert.match(h, /<h1>This page is not online<\/h1>/); assert.match(h, /href="\/tools\/signup">Make my free brochure/); assert.match(h, /href="\/">Go to Maalbecho/);
  assert.match(h, /<meta name="robots" content="noindex,nofollow">/);
  const css = (await import('node:fs')).readFileSync(new URL('../public/tools.css', import.meta.url), 'utf8');
  assert.match(css, /\.site-body\{display:flex;flex-direction:column;min-height:100vh/); assert.match(css, /\.site-body>main\.page\{flex:1 0 auto/);
  assert.match(V.message('This link does not work', 'Old link.', { link: ['/tools/app', 'Go'] }), /class="state-card"[\s\S]*href="\/tools\/app">Go</);
});

test('error pages: the static site, the blog and the Digital Catalog use the same centred card', async () => {
  const T = await import('../../build/templates.mjs');
  const V = await import('../views.mjs');
  const site404 = T.errorPage(404), site500 = T.errorPage(500);
  for (const h of [site404, site500]) { assert.match(h, /<body class="state-body">/); assert.match(h, /<div class="state-wrap"><div class="state-card">/); assert.match(h, /class="mbhead"/); assert.match(h, /class="mbfoot"/); assert.match(h, /noindex/); }
  assert.match(site404, /state-code">404</); assert.match(site404, /href="\/">Go to the home page</);
  assert.match(site500, /state-code">500</); assert.match(site500, /Something went wrong/);
  assert.equal(T.notFound(), site404);
  const cat = V.pageNotFound();
  const card = h => h.slice(h.indexOf('<div class="state-wrap">'), h.indexOf('</div></div>', h.indexOf('<div class="state-wrap">')));
  assert.ok(card(cat).startsWith('<div class="state-wrap"><div class="state-card"><p class="state-code">404</p><div class="state-icon search">'), 'same card markup in the catalog');
  const fs = await import('node:fs');
  for (const f of ['404.html', '50x.html']) assert.ok(fs.existsSync(new URL(`../../${f}`, import.meta.url)), f + ' is built for nginx');
  assert.match(fs.readFileSync(new URL('../../deploy/nginx-blog.conf', import.meta.url), 'utf8'), /error_page 404 \/404\.html;[\s\S]*error_page 500 502 503 504 \/50x\.html;/);
});

test('built pages: the case studies and error pages have the same header and footer as the home page (run npm run build after template changes)', async () => {
  const fs = await import('node:fs'), path = await import('node:path');
  const root = new URL('../../', import.meta.url);
  const { siteHeader, siteFooter } = await import('../../build/templates.mjs');
  const files = ['index.html', 'privacy.html', '404.html', '50x.html', 'case-studies/index.html', ...fs.readdirSync(new URL('case-studies/', root), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => `case-studies/${d.name}/index.html`)];
  const strip = h => h.replace(/ aria-current="page"/g, '').replace(/<span id="year">\d*<\/span>/, '<span id="year"></span>');
  const head = strip(siteHeader()), foot = strip(siteFooter());
  for (const f of files) {
    const html = strip(fs.readFileSync(new URL(f, root), 'utf8'));
    assert.ok(html.includes(head), `${f}: header is not the shared one. Run npm run build.`);
    assert.ok(html.includes(foot), `${f}: footer is not the shared one. Run npm run build.`);
  }
});
