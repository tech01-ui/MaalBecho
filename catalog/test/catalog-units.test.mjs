// Unit tests: page addresses, page cleaning, phone numbers, rendering safety, CSV.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

process.env.CATALOG_TEST = '1';
process.env.CATALOG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-unit-'));

const { toSlug, slugProblem, suggestSlug, looksRisky, RESERVED } = await import('../lib/slug.mjs');
const { normalizePage, checklist, cleanPhone, SECTION_TYPES } = await import('../lib/sections.mjs');
const { starterPage } = await import('../lib/samples.mjs');
const { renderPage } = await import('../render.mjs');
const { csvCell, leadsCsv } = await import('../app.mjs');

test('slug: company names become lowercase dashed addresses', () => {
  assert.equal(toSlug('Sharma Steel Works'), 'sharma-steel-works');
  assert.equal(toSlug('  A&B  Traders!! '), 'a-and-b-traders');
  assert.equal(toSlug('Café Déco'), 'cafe-deco');
});
test('slug: names written only in Hindi give no address, so the user is asked for one', () => {
  assert.equal(toSlug('शर्मा स्टील'), '');
  assert.ok(slugProblem(toSlug('शर्मा स्टील')));
});
test('slug: reserved words, too short and bad characters are refused', () => {
  for (const w of ['admin', 'login', 'tools', 'catalog', 'blog', 'manufacturers']) { assert.ok(RESERVED.has(w)); assert.ok(slugProblem(w), w); }
  assert.ok(slugProblem('ab'));
  assert.ok(slugProblem('Bad_Slug'));
  assert.ok(slugProblem('-lead'));
  assert.equal(slugProblem('sharma-steel-works'), '');
});
test('slug: a taken address gets the next free number', () => {
  const taken = new Set(['sharma-steel', 'sharma-steel-2']);
  assert.equal(suggestSlug('Sharma Steel', s => taken.has(s)), 'sharma-steel-3');
  assert.equal(suggestSlug('Admin', () => false), null);
});
test('risky names are flagged for review (not blocked)', () => {
  assert.ok(looksRisky('SBI KYC Update Centre'));
  assert.ok(looksRisky('paytm-refund-help'));
  assert.ok(!looksRisky('Sharma Steel Works', 'sharma-steel-works'));
  assert.ok(!looksRisky('Bankura Handloom')); // whole words only
});

test('phone numbers: Indian formats are normalised, junk is dropped', () => {
  assert.equal(cleanPhone('98765 43210'), '+919876543210');
  assert.equal(cleanPhone('098765-43210'), '+919876543210');
  assert.equal(cleanPhone('+91 98765 43210'), '+919876543210');
  assert.equal(cleanPhone('919876543210'), '+919876543210');
  assert.equal(cleanPhone('011 2345 6789'), '+911123456789');
  assert.equal(cleanPhone('+44 20 7946 0958'), '+442079460958');
  assert.equal(cleanPhone('call me'), '');
  assert.equal(cleanPhone('123'), '');
});

test('page: every part appears exactly once, unknown parts are dropped', () => {
  const { page } = normalizePage({ sections: [{ type: 'hero', data: { headline: 'Hi' } }, { type: 'hero', data: {} }, { type: 'script', data: {} }, { type: 'faq', on: false }] }, 5);
  assert.deepEqual(page.sections.map(s => s.type).sort(), SECTION_TYPES.map(t => t.id).sort());
  assert.equal(page.sections[0].data.headline, 'Hi');
  assert.equal(page.sections.find(s => s.type === 'faq').on, false);
  assert.equal(page.sections.find(s => s.type === 'gallery').on, false); // added parts start hidden
});
test('page: pictures must be the company\'s own uploads', () => {
  const own = '/uploads/c/7/abcdef123456-960.webp';
  const { page } = normalizePage({ brand: { logo: own }, sections: [{ type: 'hero', data: { image: '/uploads/c/8/abcdef123456-960.webp' } },
    { type: 'gallery', data: { items: [{ image: 'https://evil.example/x.png' }, { image: 'javascript:alert(1)' }, { image: own, imageAlt: 'ok' }] } }] }, 7);
  assert.equal(page.brand.logo, own);
  assert.equal(page.sections.find(s => s.type === 'hero').data.image, '');
  assert.deepEqual(page.sections.find(s => s.type === 'gallery').data.items.map(i => i.image), ['', '', own]);
});
test('page: links must be https, emails must look like emails', () => {
  const { page } = normalizePage({ contact: { maps: 'javascript:alert(1)', website: 'http://example.com', linkedin: 'https://linkedin.com/company/x', email: 'not-an-email' } }, 1);
  assert.equal(page.contact.maps, '');
  assert.equal(page.contact.website, 'https://example.com');
  assert.equal(page.contact.linkedin, 'https://linkedin.com/company/x');
  assert.equal(page.contact.email, '');
});
test('page: limits are enforced and reported', () => {
  const items = Array.from({ length: 70 }, (_, i) => ({ name: `P${i}` }));
  const { page, errors } = normalizePage({ sections: [{ type: 'products', data: { items } }] }, 1);
  assert.equal(page.sections.find(s => s.type === 'products').data.items.length, 60);
  assert.ok(errors.some(e => /at most 60/.test(e)));
  const long = normalizePage({ sections: [{ type: 'hero', data: { headline: 'x'.repeat(500) } }] }, 1).page;
  assert.equal(long.sections[0].data.headline.length, 90);
});
test('page: products keep stable ids (leads point to the right product)', () => {
  const a = normalizePage({ sections: [{ type: 'products', data: { items: [{ id: 'abc123def0', name: 'Pipe' }, { name: 'New' }] } }] }, 1).page;
  const items = a.sections.find(s => s.type === 'products').data.items;
  assert.equal(items[0].id, 'abc123def0');
  assert.match(items[1].id, /^[a-f0-9]{10}$/);
  const again = normalizePage(a, 1).page.sections.find(s => s.type === 'products').data.items;
  assert.deepEqual(again.map(i => i.id), items.map(i => i.id));
});
test('page: garbage input never throws', () => {
  for (const x of [null, undefined, 42, 'not json', '[]', '{"sections":"x"}', { sections: [null, 1, 'a', { type: 'hero', data: [] }] }, { look: { theme: '<script>' } }]) {
    const { page } = normalizePage(x, 1);
    assert.equal(page.look.theme, 'clean');
  }
});

test('starter page: filled in, passes its own cleaning unchanged', () => {
  const p = starterPage({ companyId: 3, name: 'Sharma Steel Works', category: 'metal', city: 'Ludhiana', phone: '+919876543210' });
  assert.equal(JSON.stringify(normalizePage(p, 3).page), JSON.stringify(p));
  assert.equal(p.sections.find(s => s.type === 'products').data.items.length, 3);
  assert.equal(p.contact.phone, '+919876543210');
});
test('checklist: shows what is missing before deploy', () => {
  const p = starterPage({ companyId: 3, name: 'X Co', phone: '+919876543210' });
  const c = checklist(p);
  assert.equal(c.ready, false);
  assert.deepEqual(c.items.filter(i => !i.ok).map(i => i.key).sort(), ['logo', 'products']);
});

test('render: everything the company types is escaped (no HTML, no script)', () => {
  const evil = '<script>alert(1)</script><img src=x onerror=alert(1)>"\'';
  const p = starterPage({ companyId: 1, name: evil });
  p.sections.find(s => s.type === 'about').data.text = evil;
  p.sections.find(s => s.type === 'products').data.items[0].name = evil;
  p.sections.find(s => s.type === 'faq').data.items[0].q = evil;
  p.seo.title = evil;
  const html = renderPage({ company: { id: 1, name: evil, slug: 'x-co' }, page: p });
  assert.ok(!html.includes('<script>alert'), 'no raw script');
  assert.ok(!/<img src=x/i.test(html), 'no raw img');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  // the only scripts are JSON-LD and our own page.js
  const scripts = [...html.matchAll(/<script([^>]*)>/g)].map(m => m[1]);
  assert.ok(scripts.every(a => /application\/ld\+json/.test(a) || /\/tools\/catalog\/assets\/page\.js/.test(a)), scripts.join(' | '));
  assert.ok(!/<\/script><script>/i.test(html.split('application/ld+json')[1].split('</script>')[0]));
});
test('render: hidden parts are not shown, outbound links are nofollow ugc', () => {
  const p = starterPage({ companyId: 1, name: 'X Co' });
  p.sections.find(s => s.type === 'faq').on = false;
  p.contact.website = 'https://example.com';
  const html = renderPage({ company: { id: 1, name: 'X Co', slug: 'x-co' }, page: p });
  assert.ok(!html.includes('id="faq"'));
  assert.match(html, /href="https:\/\/example\.com" target="_blank" rel="nofollow ugc noopener"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/maalbecho\.com\/manufacturers\/x-co\/">/);
});
test('render: preview is noindex and has no scripts', () => {
  const p = starterPage({ companyId: 1, name: 'X Co' });
  const html = renderPage({ company: { id: 1, name: 'X Co', slug: 'x-co' }, page: p, preview: true });
  assert.match(html, /noindex/);
  assert.ok(!/page\.js/.test(html));
});

test('render: click-to-edit markers and the preview script exist only in the editor preview, never on the live page', () => {
  const p = starterPage({ companyId: 1, name: 'X Co' });
  p.sections.find(s => s.type === 'products').data.items[0].name = 'Steel </b> pipes';
  const company = { id: 1, name: 'X Co', slug: 'x-co' };
  const pv = renderPage({ company, page: p, preview: true, nonce: 'abc123' });
  assert.match(pv, /data-ed="sections\.\d+\.data\.headline" data-edk="t"/);
  assert.match(pv, /data-ed="sections\.\d+\.data\.items\.0\.name" data-edk="t"/);
  assert.match(pv, /data-ed="sections\.\d+\.data\.items\.0\.image" data-edk="img"/);
  assert.match(pv, /<script nonce="abc123" src="[^"]*preview\.js/);
  assert.match(pv, /data-sec="hero"/);
  assert.ok(!/<noscript>/.test(pv), 'the preview must not show the "needs JavaScript" note');
  assert.ok(!/type="submit">Send enquiry/.test(pv), 'enquiries are switched off in the preview');
  assert.ok(pv.includes('Steel &lt;/b&gt; pipes'));
  const live = renderPage({ company, page: p, preview: false });
  assert.ok(!/data-ed=|data-edk=|data-sec=|preview\.(js|css)|nonce=/.test(live));
  assert.match(live, /<noscript>/);
  assert.match(live, /page\.js/);
  // a preview without a nonce gets no script at all
  assert.ok(!/<script[^>]+src=/.test(renderPage({ company, page: p, preview: true })));
});

test('colour: your own colour must be a plain #rrggbb code, and gets readable text on top', () => {
  const company = { id: 1, name: 'X Co', slug: 'x-co' };
  const mk = look => { const p = starterPage({ companyId: 1, name: 'X Co' }); p.look = { ...p.look, ...look }; return normalizePage(p, 1).page; };
  // a valid code is kept (lower-cased) and put on the page as the accent colour
  const ok = mk({ accent: 'custom', custom: '#FFD700' });
  assert.equal(ok.look.custom, '#ffd700');
  const html = renderPage({ company, page: ok });
  assert.match(html, /<body class="look-clean accent-custom"[^>]* style="--accent:#ffd700;--on-accent:#12283d"/);   // light colour -> dark text
  assert.match(html, /<meta name="theme-color" content="#ffd700">/);
  assert.match(renderPage({ company, page: mk({ accent: 'custom', custom: '#101010' }) }), /accent-custom accent-dark" style="--accent:#101010;--on-accent:#ffffff"/);
  // anything that is not a plain code is dropped, so nothing can be smuggled into the page style
  for (const bad of ['red', '#fff', '#12345g', 'url(javascript:x)', '#ffd700;background:url(x)', '"><script>alert(1)</script>']) {
    const p = mk({ accent: 'custom', custom: bad });
    assert.equal(p.look.custom, '', bad);
    assert.equal(p.look.accent, 'orange', 'falls back to a preset when the code is not usable');
    assert.ok(!/style="--accent/.test(renderPage({ company, page: p })));
  }
  // presets still work and carry no inline style
  assert.ok(!/ style="--accent/.test(renderPage({ company, page: mk({ accent: 'blue' }) })));
});

test('CSV: formula-looking cells are made safe for Excel', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('+91 98765'), `"'+91 98765"`);
  assert.equal(csvCell('@cmd'), `"'@cmd"`);
  assert.equal(csvCell('Ravi'), '"Ravi"');
  const csv = leadsCsv([{ created_at: '2026-12-07 10:00:00', name: '=1+1', phone: '+919876543210', email: '', product_name: 'Pipe', message: 'a\nb', kind: 'form', src: 'wa', status: 'new' }]);
  assert.ok(csv.startsWith('﻿"Date (IST)"'));
  assert.ok(csv.includes(`"'=1+1"`));
  assert.ok(csv.includes('"2026-12-07 15:30"'));
});
