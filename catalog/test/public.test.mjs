// Tests that need no database: public page head, structured data, share picture, sitemap.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-pub-'));
process.env.DATA_DIR = tmp; // the share cards are written here, not into the project
const { buildDoc } = await import('../sections.mjs');
const { renderPublic, structuredData, sitemapXml, pageCache } = await import('../publicpage.mjs');
const { wrapLines, ogImageFor, DEFAULT_OG } = await import('../og.mjs');

const C = 9;
const base = { name: 'Sharma Steel Works', tagline: 'steel pipes and fittings', city: 'Pune', state: 'Maharashtra', phone: '+919876543210', email: 'a@b.in', template: 'clean', accent: '#ed8136', lang: 'en',
  products: [{ name: 'Round pipe', desc: 'Strong', image: `/uploads/tools/${C}/aaaaaaaaaaaa-960.webp` }] };
const doc = () => buildDoc(base, { companyId: C });
const company = { id: C, name: 'Sharma Steel Works', slug: 'sharma-steel-works' };

test('public page: search and share tags, canonical address, form token, no noindex', async () => {
  const html = await renderPublic({ company, doc: doc() });
  assert.match(html, /<link rel="canonical" href="https:\/\/maalbecho\.com\/manufacturers\/sharma-steel-works\/">/);
  assert.match(html, /property="og:title" content="Sharma Steel Works, Pune, Maharashtra"/); assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /property="og:image" content="https:\/\/maalbecho\.com\/uploads\/tools\/9\/card-[a-f0-9]{10}\.png"/);
  assert.match(html, /name="_ft" value="\d+\.[a-f0-9]{64}"/); assert.doesNotMatch(html, /noindex/); assert.doesNotMatch(html, /<fieldset disabled>/);
  assert.match(html, /type="application\/ld\+json"/);
});

test('public page: structured data lists the company and its products', () => {
  const ld = structuredData(doc(), 'https://maalbecho.com/manufacturers/sharma-steel-works/');
  const types = ld['@graph'].map(n => n['@type']);
  assert.deepEqual(types, ['Organization', 'WebPage', 'ItemList']);
  const org = ld['@graph'][0]; assert.equal(org.telephone, '+919876543210'); assert.equal(org.address.addressLocality, 'Pune'); assert.equal(org.address.addressCountry, 'IN');
  const list = ld['@graph'][2]; assert.equal(list.numberOfItems, 1); assert.equal(list.itemListElement[0].position, 1);
  assert.equal(list.itemListElement[0].item.name, 'Round pipe'); assert.equal(list.itemListElement[0].item.image, 'https://maalbecho.com/uploads/tools/9/aaaaaaaaaaaa-960.webp');
});

test('public page: nothing typed by the company can break out of the structured data', async () => {
  const d = buildDoc({ ...base, name: '</script><script>alert(1)</script>', tagline: '</script>x' }, { companyId: C });
  const html = await renderPublic({ company, doc: d });
  assert.doesNotMatch(html, /<script>alert/); assert.equal((html.match(/<script type="application\/ld\+json">/g) || []).length, 1);
  assert.equal((html.match(/<\/script>/g) || []).length, 2); // the structured data and page.js, nothing else
});

test('share picture: a card is drawn once for a Latin name, with its own file name', async () => {
  const url = await ogImageFor(doc(), company);
  assert.match(url, /\/uploads\/tools\/9\/card-[a-f0-9]{10}\.png$/);
  const file = path.join(tmp, 'uploads', 'tools', '9', path.basename(url));
  assert.ok(fs.existsSync(file) && fs.statSync(file).size > 2000);
  assert.equal(await ogImageFor(doc(), company), url); // same text: same file
  const other = await ogImageFor(buildDoc({ ...base, tagline: 'something else' }, { companyId: C }), company);
  assert.notEqual(other, url);
});

test('share picture: other scripts fall back to the Maalbecho picture; the hero photo is used when it has a share copy', async () => {
  assert.equal(await ogImageFor(buildDoc({ ...base, name: 'शर्मा स्टील', tagline: 'पाइप' }, { companyId: C }), company), DEFAULT_OG);
  const dir = path.join(tmp, 'uploads', 'tools', '9'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'bbbbbbbbbbbb-og.jpg'), 'x');
  const d = doc(); d.sections.find(s => s.type === 'hero').data.image = `/uploads/tools/${C}/bbbbbbbbbbbb-960.webp`;
  assert.equal(await ogImageFor(d, company), 'https://maalbecho.com/uploads/tools/9/bbbbbbbbbbbb-og.jpg');
  d.sections.find(s => s.type === 'hero').data.image = `/uploads/tools/${C + 1}/bbbbbbbbbbbb-960.webp`; // another company's photo is never used
  assert.match(await ogImageFor(d, company), /card-/);
});

test('share picture: long names are wrapped and cut', () => {
  assert.deepEqual(wrapLines('Sharma Steel Works Private Limited', 22, 3), ['Sharma Steel Works', 'Private Limited']);
  const long = wrapLines('word '.repeat(60), 22, 3); assert.equal(long.length, 3); assert.ok(long[2].endsWith('…'));
});

test('sitemap: one entry per live page, with last change date, and safe text', () => {
  const xml = sitemapXml([{ slug: 'a-co', at: '2026-12-01 10:00:00' }, { slug: 'b&c', at: null }]);
  assert.match(xml, /<loc>https:\/\/maalbecho\.com\/manufacturers\/a-co\/<\/loc><lastmod>2026-12-01<\/lastmod>/);
  assert.match(xml, /b&amp;c/); assert.equal((xml.match(/<url>/g) || []).length, 5); // 2 live pages + the 3 Tools pages
  assert.match(xml, /<loc>https:\/\/maalbecho\.com\/tools\/<\/loc>/); assert.match(xml, /<loc>https:\/\/maalbecho\.com\/tools\/digital-catalog\/<\/loc>/);
  assert.equal((sitemapXml([]).match(/<url>/g) || []).length, 3); // no companies yet: only the Tools pages
});

test('page cache: stores, expires on clear', () => {
  pageCache.set('x-co', '<p>hi</p>', 'W/"1"'); assert.equal(pageCache.get('x-co').html, '<p>hi</p>');
  pageCache.clear('x-co'); assert.equal(pageCache.get('x-co'), null);
});
