// Search and share (SEO): the settings are cleaned, and the live page tells Google and social apps the right things.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-seo-'));
process.env.DATA_DIR = tmp;
const { buildDoc, normalizeDoc, normalizeSeo, cleanKeywords, SEO_AREAS } = await import('../sections.mjs');
const { renderPublic, structuredData } = await import('../publicpage.mjs');
const { renderPage } = await import('../render.mjs');
const { ogImageFor } = await import('../og.mjs');

const C = 7, url = 'https://maalbecho.com/manufacturers/rao-tubes/';
const company = { id: C, name: 'Rao Tubes', slug: 'rao-tubes' };
const make = (seo = {}, extra = {}) => {
  const d = buildDoc({ name: 'Rao Tubes', tagline: 'steel tubes', city: 'Pune', state: 'Maharashtra', phone: '+919876543210', email: 'a@b.in' }, { companyId: C });
  return normalizeDoc({ ...d, ...extra, seo: { ...d.seo, ...seo } }, { companyId: C }).doc;
};

test('seo: new settings get safe defaults, and old pages without them still work', () => {
  const s = normalizeSeo({ title: 'T', description: 'D' }, { companyId: C });
  assert.deepEqual(s, { title: 'T', description: 'D', keyword: '', keywords: '', image: '', area: 'india', index: 'yes' });
  assert.equal(normalizeSeo(null, { companyId: C }).index, 'yes');
  const bad = normalizeSeo({ index: 'maybe', area: 'moon', image: 'javascript:alert(1)', keyword: 'x'.repeat(99) }, { companyId: C });
  assert.equal(bad.index, 'yes'); assert.equal(bad.area, 'india'); assert.equal(bad.image, ''); assert.equal(bad.keyword.length, 60);
  assert.equal(normalizeSeo({ image: `/uploads/tools/8/aaaaaaaaaaaa-960.webp` }, { companyId: C }).image, '', 'another company\'s photo is refused');
  assert.equal(normalizeSeo({ image: `/uploads/tools/${C}/aaaaaaaaaaaa-960.webp` }, { companyId: C }).image, `/uploads/tools/${C}/aaaaaaaaaaaa-960.webp`);
  assert.ok(SEO_AREAS.every(a => a.length === 2));
});

test('seo: other search words are split by commas, cleaned, without repeats, at most 10', () => {
  assert.equal(cleanKeywords(' GI pipes, ss tubes ,GI Pipes,\n hollow sections;; '), 'GI pipes, ss tubes, hollow sections');
  assert.equal(cleanKeywords(Array.from({ length: 15 }, (_, i) => 'w' + i).join(',')).split(', ').length, 10);
  assert.equal(cleanKeywords(null), '');
});

test('seo: PIN code is six numbers or nothing, and shows in the address', () => {
  const d = make({}, { profile: { ...make().profile, pincode: '411 001', address: 'Plot 5, MIDC' } });
  assert.equal(d.profile.pincode, '411001');
  assert.equal(make({}, { profile: { ...make().profile, pincode: '41100' } }).profile.pincode, '');
  assert.match(renderPage(d, company), /Pune, Maharashtra 411001/);
  assert.equal(structuredData(d, url)['@graph'][0].address.postalCode, '411001');
});

test('seo: the live page can be shown on Google or hidden; the preview is always hidden', () => {
  assert.match(renderPage(make(), company, { canonical: url }), /<meta name="robots" content="index,follow,max-image-preview:large/);
  const hidden = renderPage(make({ index: 'no' }), company, { canonical: url });
  assert.match(hidden, /<meta name="robots" content="noindex,follow">/); assert.doesNotMatch(hidden, /content="index,/);
  const prev = renderPage(make(), company, { preview: true });
  assert.match(prev, /noindex,nofollow/); assert.doesNotMatch(prev, /content="index,/);
});

test('seo: structured data has the search words, area, start year and questions and answers', () => {
  const d = make({ keyword: 'Steel tubes manufacturer in Pune', keywords: 'GI pipes, steel tubes manufacturer in pune, SS tubes', area: 'state' });
  const faq = d.sections.find(s => s.type === 'faq'); faq.hidden = false;
  faq.data.items = [{ q: 'Minimum order?', a: 'One tonne.' }, { q: 'Sample?', a: 'Write your answer here.' }, { q: '', a: 'no question' }];
  const about = d.sections.find(s => s.type === 'about'); about.hidden = false; about.data.founded = '1998';
  const g = structuredData(d, url, 'https://maalbecho.com/x.jpg')['@graph'], org = g[0];
  assert.deepEqual(org.knowsAbout, ['Steel tubes manufacturer in Pune', 'GI pipes', 'SS tubes'], 'no repeats');
  assert.deepEqual(org.areaServed, { '@type': 'State', name: 'Maharashtra' }); assert.equal(org.foundingDate, '1998'); assert.equal(org.image, 'https://maalbecho.com/x.jpg');
  const f = g.find(x => x['@type'] === 'FAQPage');
  assert.equal(f.mainEntity.length, 1, 'sample answers and empty questions are left out'); assert.equal(f.mainEntity[0].acceptedAnswer.text, 'One tonne.');
  faq.hidden = true; assert.ok(!structuredData(d, url)['@graph'].some(x => x['@type'] === 'FAQPage'), 'a switched-off section is not told to Google');
  assert.deepEqual(structuredData(make({ area: 'world' }), url)['@graph'][0].areaServed, 'Worldwide');
  assert.equal(structuredData(make(), url)['@graph'][0].foundingDate, undefined);
});

test('seo: the share picture chosen in Search and share comes first, then the banner photo, then the card', async () => {
  const dir = path.join(tmp, 'uploads', 'tools', String(C)); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'bbbbbbbbbbbb-og.jpg'), 'x');
  const own = make({ image: `/uploads/tools/${C}/bbbbbbbbbbbb-960.webp` });
  assert.equal(await ogImageFor(own, company), `https://maalbecho.com/uploads/tools/${C}/bbbbbbbbbbbb-og.jpg`);
  assert.match(await ogImageFor(make(), company), /card-[a-f0-9]{10}\.png$/);
  const html = await renderPublic({ company, doc: own });
  assert.match(html, /property="og:image:alt" content="Rao Tubes, Pune, Maharashtra"/); assert.match(html, /property="og:locale" content="en_IN"/);
  assert.match(html, /"image":"https:\/\/maalbecho\.com\/uploads\/tools\/7\/bbbbbbbbbbbb-og\.jpg"/);
});

test('seo: text typed in the new fields cannot break out of the page', async () => {
  const html = await renderPublic({ company, doc: make({ keyword: '</script><script>alert(1)</script>', keywords: '"><b>x' }) });
  assert.doesNotMatch(html, /<script>alert/); assert.doesNotMatch(html, /"><b>x/);
});
