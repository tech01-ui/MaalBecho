// Tests that need no database: page data cleaning, first draft, checklist, and the page renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDoc, buildDoc, checklist, SECTION_TYPES, TYPE, MAX_SECTIONS, cleanUrl } from '../sections.mjs';
import { renderPage } from '../render.mjs';

const C = 7; // company id used for the tests
const setup = { name: 'Sharma Steel', tagline: 'steel pipes and fittings', city: 'Pune', state: 'Maharashtra', phone: '+91 98765 43210', whatsapp: '9876543210', email: 'a@b.in',
  template: 'bold', accent: '#1d5fa8', lang: 'hi', about: 'We make pipes.\n\nSince 1999.', products: [{ name: 'Round pipe', desc: 'Strong', image: `/uploads/tools/${C}/aaaaaaaaaaaa-960.webp` }, { name: '', desc: 'no name' }, { name: 'Flange' }] };

test('first draft: sensible sections, nothing with only sample text is switched on', () => {
  const d = buildDoc(setup, { companyId: C });
  const on = d.sections.filter(s => !s.hidden).map(s => s.type);
  assert.deepEqual(on, ['hero', 'about', 'products', 'contact']);
  assert.equal(d.sections.find(s => s.type === 'hero').data.headline, 'Steel pipes and fittings');
  assert.equal(d.sections.find(s => s.type === 'products').data.items.length, 2); // the nameless product is dropped
  assert.equal(d.template, 'bold'); assert.equal(d.lang, 'hi'); assert.equal(d.profile.phone, '+919876543210');
  assert.ok(d.sections.filter(s => s.hidden).every(s => ['why', 'numbers', 'gallery', 'proof', 'testimonials', 'faq'].includes(s.type)));
});

test('first draft: without about text or products those sections stay off', () => {
  const d = buildDoc({ ...setup, about: '', products: [] }, { companyId: C });
  assert.deepEqual(d.sections.filter(s => !s.hidden).map(s => s.type), ['hero', 'contact']);
});

test('clean: unknown types, bad colours, bad template and huge text are fixed or dropped', () => {
  const { doc } = normalizeDoc({ template: 'evil', accent: 'red;}</style>', lang: 'xx', sections: [{ type: 'nope' }, { type: 'hero', data: { headline: 'x'.repeat(999) } }, null, 5] }, { companyId: C });
  assert.equal(doc.template, 'clean'); assert.equal(doc.accent, '#ed8136'); assert.equal(doc.lang, 'en');
  assert.equal(doc.sections.length, 1); assert.equal(doc.sections[0].data.headline.length, 120);
});

test('clean: only one top banner and one contact section; limits on sections and list items', () => {
  const many = Array.from({ length: 50 }, () => ({ type: 'text', data: { title: 'a' } }));
  const { doc, notes } = normalizeDoc({ sections: [{ type: 'hero' }, { type: 'hero' }, { type: 'contact' }, { type: 'contact' }, ...many] }, { companyId: C });
  assert.equal(doc.sections.filter(s => s.type === 'hero').length, 1);
  assert.equal(doc.sections.filter(s => s.type === 'contact').length, 1);
  assert.ok(doc.sections.length <= MAX_SECTIONS); assert.ok(notes.length >= 1);
  const { doc: d2 } = normalizeDoc({ sections: [{ type: 'products', data: { items: Array.from({ length: 80 }, () => ({ name: 'p' })) } }] }, { companyId: C });
  assert.equal(d2.sections[0].data.items.length, TYPE.products.fields.find(f => f.name === 'items').max);
});

test('clean: photos must be the company\'s own uploads or https; other companies\' files and bad links are refused', () => {
  const own = `/uploads/tools/${C}/abcdef123456-960.webp`;
  const { doc } = normalizeDoc({ profile: { logo: own, name: 'Co' }, sections: [{ type: 'gallery', data: { items: [{ src: own }, { src: `/uploads/tools/${C + 1}/abcdef123456-960.webp` }, { src: 'javascript:alert(1)' }, { src: 'http://insecure.example/x.png' }, { src: 'https://ok.example/x.png' }, { src: '/uploads/tools/7/../../etc/passwd' }] } }] }, { companyId: C });
  assert.equal(doc.profile.logo, own);
  assert.deepEqual(doc.sections[0].data.items.map(i => i.src), [own, '', '', '', 'https://ok.example/x.png', '']);
});

test('clean: contact details and links', () => {
  const { doc } = normalizeDoc({ profile: { name: 'Co', phone: '12', whatsapp: '+91 98765 43210', email: 'bad', website: 'javascript:x', socials: { linkedin: 'https://linkedin.com/company/x', facebook: 'http://no-https.com' } } }, { companyId: C });
  assert.equal(doc.profile.phone, ''); assert.equal(doc.profile.whatsapp, '+919876543210'); assert.equal(doc.profile.email, '');
  assert.equal(doc.profile.website, ''); assert.equal(doc.profile.socials.linkedin, 'https://linkedin.com/company/x'); assert.equal(doc.profile.socials.facebook, '');
  assert.equal(cleanUrl('https://a.in'), 'https://a.in'); assert.equal(cleanUrl('https://a b'), '');
});

test('every section type has a sample that survives cleaning unchanged in shape', () => {
  for (const t of SECTION_TYPES) {
    const { doc } = normalizeDoc({ sections: [{ type: t.id, data: t.sample }] }, { companyId: C });
    assert.equal(doc.sections.length, 1, t.id);
    for (const f of t.fields) assert.ok(f.name in doc.sections[0].data, `${t.id}.${f.name}`);
  }
});

test('checklist: what is needed before Deploy', () => {
  const d = buildDoc(setup, { companyId: C });
  let c = checklist(d, { verified: false });
  assert.equal(c.canDeploy, false); assert.equal(c.items.find(i => i.key === 'verified').done, false);
  c = checklist(d, { verified: true });
  assert.equal(c.canDeploy, true); assert.ok(c.percent > 50 && c.percent < 100); // no logo and no hero photo yet
  const empty = buildDoc({ ...setup, products: [] }, { companyId: C }); empty.sections.find(s => s.type === 'products').hidden = false; // switched on, but nothing in it
  assert.equal(checklist(empty, { verified: true }).canDeploy, false);
});

test('checklist: a rule about a section only counts while that section is switched on', () => {
  const keys = c => c.items.map(i => i.key);
  const d = buildDoc(setup, { companyId: C }), sec = t => d.sections.find(s => s.type === t);
  assert.ok(keys(checklist(d, { verified: true })).includes('products') && keys(checklist(d, { verified: true })).includes('photo') && keys(checklist(d, { verified: true })).includes('email'));
  sec('products').hidden = true; let c = checklist(d, { verified: true });
  assert.ok(!keys(c).includes('products')); assert.equal(c.canDeploy, true); // no products section: no product rule
  sec('hero').data.layout = 'text'; c = checklist(d, { verified: true }); assert.ok(!keys(c).includes('photo')); // text-only banner needs no photo
  sec('hero').hidden = true; c = checklist(d, { verified: true }); assert.ok(!keys(c).includes('headline') && !keys(c).includes('photo')); assert.equal(c.canDeploy, true);
  sec('contact').hidden = true; c = checklist(d, { verified: true }); assert.ok(!keys(c).includes('email')); assert.equal(c.canDeploy, true); // no form: no enquiry email needed
  assert.ok(keys(c).includes('phone') && keys(c).includes('name') && keys(c).includes('verified')); // the page-wide rules stay
  d.profile.phone = ''; d.profile.whatsapp = ''; assert.equal(checklist(d, { verified: true }).canDeploy, false);
  const full = buildDoc(setup, { companyId: C }); full.sections.find(s => s.type === 'hero').data.headline = ''; // switched on again: the rule is back
  assert.equal(checklist(full, { verified: true }).canDeploy, false);
});

test('renderer: draws the page with the company data and the chosen look', () => {
  const html = renderPage(buildDoc(setup, { companyId: C }), { slug: 'sharma-steel' }, { preview: true });
  assert.match(html, /<html lang="hi">/); assert.match(html, /class="t-bold"/); assert.match(html, /--accent:#1d5fa8/);
  assert.match(html, /<h1>Steel pipes and fittings<\/h1>/); assert.match(html, /Round pipe/); assert.match(html, /tel:\+919876543210/); assert.match(html, /wa\.me\/919876543210/);
  assert.match(html, /<p>We make pipes\.<\/p><p>Since 1999\.<\/p>/); assert.match(html, /noindex/);
  assert.match(html, /<fieldset disabled>/); assert.match(html, /Made with <a href="https:\/\/maalbecho\.com\/tools\//);
});

test('renderer: everything a company types is escaped (no way to inject HTML or script)', () => {
  const evil = '<script>alert(1)</script><img src=x onerror=alert(2)>"\'';
  const doc = buildDoc({ ...setup, name: evil, tagline: evil, about: evil, products: [{ name: evil, desc: evil }] }, { companyId: C });
  doc.sections.find(s => s.type === 'faq').hidden = false; doc.sections.find(s => s.type === 'faq').data.items = [{ q: evil, a: evil }];
  doc.profile.address = evil; doc.seo.title = evil; doc.seo.description = evil;
  const html = renderPage(doc, { slug: 'x' }, { preview: false });
  assert.ok(!/<script/i.test(html) && !/<img[^>]*onerror/i.test(html) && !html.includes('alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('renderer: switched-off sections are not drawn; an empty page says so', () => {
  const d = buildDoc(setup, { companyId: C }); d.sections.find(s => s.type === 'about').hidden = true;
  assert.doesNotMatch(renderPage(d, { slug: 'x' }), /We make pipes/);
  assert.match(renderPage({ ...d, sections: [] }, { slug: 'x' }), /Nothing to show yet/);
});

test('renderer: the public page is indexable and has a canonical link', () => {
  const html = renderPage(buildDoc(setup, { companyId: C }), { slug: 'sharma-steel' }, {});
  assert.match(html, /rel="canonical" href="https:\/\/maalbecho\.com\/manufacturers\/sharma-steel\/"/); assert.doesNotMatch(html, /noindex/);
});

test('example text: a switched-on section with example text blocks going online; your own words or switching it off fix it', async () => {
  const { sampleSections, SAMPLE_TEXTS } = await import('../sections.mjs');
  const d = buildDoc(setup, { companyId: C });
  assert.deepEqual(sampleSections(d), [], 'the first draft has no example text switched on');
  const ok = checklist(d, { verified: true });
  assert.ok(ok.items.find(i => i.key === 'samples').done);
  for (const t of ['numbers', 'faq', 'testimonials', 'why']) d.sections.find(s => s.type === t).hidden = false;
  assert.deepEqual(sampleSections(d).sort(), ['Customer words', 'Numbers', 'Questions and answers', 'Why choose us']);
  const c = checklist(d, { verified: true }), item = c.items.find(i => i.key === 'samples');
  assert.equal(c.canDeploy, false); assert.ok(item.required && !item.done); assert.match(item.hint, /Numbers/);
  d.sections.find(s => s.type === 'numbers').data.items = [{ number: '25', label: 'years of work' }];
  d.sections.find(s => s.type === 'faq').data.items = [{ q: 'What is the minimum order?', a: 'One tonne.' }];
  d.sections.find(s => s.type === 'testimonials').hidden = true;
  d.sections.find(s => s.type === 'why').data.items = [{ title: 'Good quality', text: 'Every pipe is tested.' }];
  assert.deepEqual(sampleSections(d), []); assert.ok(checklist(d, { verified: true }).canDeploy);
  assert.ok(SAMPLE_TEXTS.includes('Write your answer here.') && !SAMPLE_TEXTS.includes('About us'), 'headings like "About us" are fine to keep');
});

test('products: only one Products section per page', () => {
  const d = buildDoc(setup, { companyId: C });
  const two = normalizeDoc({ ...d, sections: [...d.sections, { type: 'products', data: { items: [{ name: 'X' }] } }] }, { companyId: C }).doc;
  assert.equal(two.sections.filter(s => s.type === 'products').length, 1);
  assert.equal(TYPE.products.single, true);
});
