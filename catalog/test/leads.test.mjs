// Tests that need no database: enquiry checks, CSV, brochure PDF, bots.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-lead-'));
const { validateLead, cleanSource, csvCell, leadsCsv, isBot, istTime, ago, RANGES } = await import('../leads.mjs');
const { brochurePdf, brochureAvailable, pdfText } = await import('../brochure.mjs');
const { buildDoc } = await import('../sections.mjs');
const { renderPage } = await import('../render.mjs');

test('enquiry: good input is cleaned; phone and name are needed', () => {
  const { values, errors } = validateLead({ name: '  Ravi\u0000 Kumar ', phone: '98765 43210', email: ' Ravi@Example.com ', message: 'Need 100 pieces\r\nplease', product: 'Round pipe', source: 'WhatsApp' });
  assert.deepEqual(errors, []); assert.equal(values.name, 'Ravi Kumar'); assert.equal(values.phone, '+919876543210'); assert.equal(values.email, 'ravi@example.com');
  assert.equal(values.message, 'Need 100 pieces\nplease'); assert.equal(values.source, 'whatsapp');
  assert.equal(validateLead({ name: '', phone: '1' }).errors.length, 2);
  assert.match(validateLead({ name: 'Ravi', phone: '9876543210', email: 'nope' }).errors[0], /email/);
  assert.equal(validateLead({ name: 'Ravi', phone: '9876543210' }).errors.length, 0); // email is optional
});

test('visits: one count per visitor per day (India time); a new day counts again', async () => {
  const { firstVisitToday } = await import('../leads.mjs');
  const d = new Date('2026-12-07T10:00:00Z');
  assert.equal(firstVisitToday('a|x', d), true); assert.equal(firstVisitToday('a|x', d), false); assert.equal(firstVisitToday('b|x', d), true);
  assert.equal(firstVisitToday('a|x', new Date('2026-12-07T19:00:00Z')), true, 'after midnight in India it is a new day');
});

test('enquiry: long text is cut and the source is made safe', () => {
  const { values } = validateLead({ name: 'x'.repeat(500), phone: '9876543210', message: 'm'.repeat(5000), product: 'p'.repeat(500), source: '<script>alert(1)</script>' });
  assert.equal(values.name.length, 80); assert.equal(values.message.length, 1000); assert.equal(values.product.length, 120); assert.equal(values.source, 'scriptalert1script');
  assert.equal(cleanSource(''), 'direct'); assert.equal(cleanSource('Facebook_Ads-1'), 'facebook_ads-1'); assert.equal(cleanSource('x'.repeat(99)).length, 40);
});

test('csv: quotes, commas, new lines, and Excel formulas are handled', () => {
  assert.equal(csvCell('plain'), 'plain'); assert.equal(csvCell('a,b'), '"a,b"'); assert.equal(csvCell('say "hi"'), '"say ""hi"""'); assert.equal(csvCell('l1\nl2'), '"l1\nl2"');
  for (const bad of ['=HYPERLINK("http://evil")', '+1+1', '-2+3', '@SUM(A1)']) assert.ok(csvCell(bad).replace(/^"/, '').startsWith("'"), bad);
  const csv = leadsCsv([{ created_at: '2026-12-07 10:30:00', name: 'Ravi', phone: '9876543210', email: '', product: 'Pipe', message: '=1+1', source: 'qr', status: 'new' }]);
  assert.ok(csv.startsWith('﻿Date (India time),Name,Phone')); assert.match(csv, /7 Dec 2026/); assert.match(csv, /,'=1\+1,/); assert.ok(csv.endsWith('\r\n'));
  assert.match(istTime('2026-12-07 10:30:00'), /4:00/); // 10:30 UTC is 16:00 in India
});

test('stats: robots are not counted', () => {
  for (const ua of ['Googlebot/2.1', 'WhatsApp/2.23', 'facebookexternalhit/1.1', 'curl/8.0', 'node', 'python-requests/2.31', '', undefined]) assert.equal(isBot(ua), true, String(ua));
  assert.equal(isBot('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'), false);
});

const base = { name: 'Sharma Steel Works', tagline: 'steel pipes and fittings', city: 'Pune', state: 'Maharashtra', phone: '+919876543210', email: 'a@b.in', template: 'clean', accent: '#ed8136', lang: 'en',
  about: 'We make pipes.\n\nSince 1999.', products: [{ name: 'Round pipe', desc: 'Strong, light', image: '' }, { name: 'Flange', desc: 'Fits all sizes' }] };

test('brochure: offered when text fits the PDF fonts; the rupee sign becomes Rs.', () => {
  const d = buildDoc(base, { companyId: 3 }); assert.equal(brochureAvailable(d), true);
  d.sections.find(s => s.type === 'products').data.items[0].price = '₹1,200 per piece'; assert.equal(brochureAvailable(d), true);
  assert.equal(pdfText('₹1,200 – “good”'), 'Rs.1,200 - "good"');
});

test('brochure: not offered with other scripts, without products, or when switched off', () => {
  assert.equal(brochureAvailable(buildDoc({ ...base, name: 'शर्मा स्टील' }, { companyId: 3 })), false);
  assert.equal(brochureAvailable(buildDoc({ ...base, products: [] }, { companyId: 3 })), false);
  const off = buildDoc(base, { companyId: 3 }); off.sections.find(s => s.type === 'contact').data.brochure = 'off'; assert.equal(brochureAvailable(off), false);
});

test('brochure: a real PDF with several pages when there are many products', async () => {
  const many = { ...base, products: Array.from({ length: 11 }, (_, i) => ({ name: `Product number ${i + 1}`, desc: 'A short detail about this product that wraps onto more than one line of text.' })) };
  const small = await brochurePdf({ company: { id: 3, slug: 'sharma-steel' }, doc: buildDoc(base, { companyId: 3 }) });
  const big = await brochurePdf({ company: { id: 3, slug: 'sharma-steel' }, doc: buildDoc(many, { companyId: 3 }) });
  assert.equal(small.subarray(0, 5).toString(), '%PDF-'); assert.ok(small.length > 3000);
  const pages = b => (b.toString('latin1').match(/\/Type \/Page\b/g) || []).length;
  assert.ok(pages(small) >= 2 && pages(big) > pages(small), `${pages(small)} / ${pages(big)} pages`);
});

test('page: the contact part shows the brochure form only when it is offered, and the public page counts visits through page.js', () => {
  const d = buildDoc(base, { companyId: 3 });
  const withIt = renderPage(d, { slug: 'sharma-steel' }, { brochure: true, formToken: 'x' }), without = renderPage(d, { slug: 'sharma-steel' }, { brochure: false, formToken: 'x' });
  assert.match(withIt, /data-brochure/); assert.match(withIt, /\/manufacturers\/sharma-steel\/brochure/); assert.doesNotMatch(without, /data-brochure/);
  assert.match(withIt, /data-enquiry/); assert.match(withIt, /<body class="t-clean" data-slug="sharma-steel"/);
  assert.doesNotMatch(renderPage(d, { slug: 'sharma-steel' }, { preview: true }), /data-slug/); // the editor preview is never counted
});

test('relative time: just now, minutes, hours, yesterday, days; older dates are left to the caller', () => {
  const now = Date.parse('2026-12-07T12:00:00Z'), at = secondsAgo => new Date(now - secondsAgo * 1000).toISOString().replace('T', ' ').slice(0, 19);
  assert.equal(ago(at(10), now), 'just now'); assert.equal(ago(at(60), now), '1 minute ago'); assert.equal(ago(at(5 * 60), now), '5 minutes ago');
  assert.equal(ago(at(3600), now), '1 hour ago'); assert.equal(ago(at(3 * 3600), now), '3 hours ago'); assert.equal(ago(at(26 * 3600), now), 'Yesterday');
  assert.equal(ago(at(4 * 86400), now), '4 days ago'); assert.equal(ago(at(20 * 86400), now), ''); assert.equal(ago('not a date', now), ''); assert.equal(ago(at(-500), now), 'just now');
});

test('enquiry filters: the allowed time periods', () => {
  assert.deepEqual(RANGES.map(r => r[0]), ['', '7', '30', '90']);
});

test('csv: the private note is the last column', () => {
  const csv = leadsCsv([{ created_at: '2026-12-07 10:30:00', name: 'Ravi', phone: '1', email: '', product: '', message: '', source: 'qr', status: 'new', note: 'Call, then "send" price' }]);
  assert.match(csv.split('\r\n')[0], /Status,Note$/); assert.match(csv, /,new,"Call, then ""send"" price"\r\n/);
});
