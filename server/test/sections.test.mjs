import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTION_TYPES, normalizeSections, compileSections, emptyNotes, cleanLink, videoEmbed, MAX_SECTIONS } from '../../build/lib/sections.mjs';
import { sanitizeRich } from '../../build/lib/htmlblock.mjs';

const build = secs => { const n = normalizeSections(secs); return { n, html: sanitizeRich(compileSections(n.sections)).html }; };

test('every section type compiles from its sample and survives the sanitizer unchanged', () => {
  for (const t of SECTION_TYPES) {
    const n = normalizeSections([{ type: t.id, data: t.sample }]);
    const raw = compileSections(n.sections), r = sanitizeRich(raw);
    assert.deepEqual(r.removed, [], t.id);
    assert.equal(r.html, raw, `${t.id} output changed by sanitizer`);
  }
});
test('samples with empty data never throw', () => {
  for (const t of SECTION_TYPES) assert.doesNotThrow(() => build([{ type: t.id, data: {} }]), t.id);
  assert.doesNotThrow(() => build([{ type: 'faq', data: { items: 'x' } }, { type: 'table', data: { rows: [[1], 'x', null] } }]));
});
test('unknown types, junk and non-arrays are dropped or reported', () => {
  assert.equal(normalizeSections([{ type: 'nope', data: {} }, null, 5, 'x']).sections.length, 0);
  assert.ok(normalizeSections('{bad json').errors.length);
  assert.ok(normalizeSections({ a: 1 }).errors.length);
  assert.equal(normalizeSections('').sections.length, 0);
});
test('section count is capped with a message', () => {
  const n = normalizeSections(Array.from({ length: MAX_SECTIONS + 5 }, () => ({ type: 'divider', data: {} })));
  assert.equal(n.sections.length, MAX_SECTIONS); assert.ok(n.errors.length);
});
test('hostile text is escaped, not executed', () => {
  const { html } = build([{ type: 'cta', data: { heading: '<script>alert(1)</script>"><img src=x onerror=alert(1)>', text: '<b>x</b>', button: 'Go', link: 'javascript:alert(1)' } }]);
  assert.ok(!/<script/i.test(html) && !/onerror/i.test(html.replace(/&lt;[^]*?&gt;/g, '')) && !html.includes('javascript:'));
  assert.ok(!/<a /.test(html), 'button with a bad link is left out');
});
test('links: only safe schemes are kept', () => {
  for (const ok of ['https://a.com/x?y=1', '/case-studies/', 'mailto:a@b.co', 'tel:+911234567890']) assert.equal(cleanLink(ok), ok);
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.com', 'ftp://x', 'https://a.com/"onmouseover=x', ' ', '']) assert.equal(cleanLink(bad), '', bad);
});
test('video links become privacy embeds; anything else is dropped', () => {
  assert.equal(videoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(videoEmbed('https://youtu.be/dQw4w9WgXcQ'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(videoEmbed('https://vimeo.com/123456789'), 'https://player.vimeo.com/video/123456789');
  assert.equal(videoEmbed('https://evil.com/watch?v=dQw4w9WgXcQ'), '');
  assert.equal(build([{ type: 'video', data: { url: 'https://evil.com/x' } }]).html, '');
});
test('images: only https or /uploads, otherwise the section is empty', () => {
  assert.equal(build([{ type: 'image', data: { src: 'javascript:alert(1)' } }]).html, '');
  assert.equal(build([{ type: 'image', data: { src: 'http://insecure.com/a.png' } }]).html, '');
  assert.match(build([{ type: 'image', data: { src: '/uploads/2026/ab12cd34ef56-1.webp', alt: 'A "pic"', caption: 'c' } }]).html, /<img src="\/uploads\/2026\/ab12cd34ef56-1\.webp" alt="A &quot;pic&quot;"/);
});
test('faq renders details/summary and skips blank questions', () => {
  const { html } = build([{ type: 'faq', data: { title: 'FAQ', items: [{ q: 'Why?', a: 'Because\nreasons' }, { q: '', a: 'orphan' }] } }]);
  assert.equal((html.match(/<details/g) || []).length, 1); assert.match(html, /Because<br \/>reasons/); assert.ok(!html.includes('orphan'));
});
test('table keeps a heading row, pads ragged rows, caps size', () => {
  const rows = Array.from({ length: 40 }, (_, i) => Array.from({ length: 10 }, (_, j) => `r${i}c${j}`)); rows[3] = ['short'];
  const { html } = build([{ type: 'table', data: { rows } }]);
  assert.equal((html.match(/<tr/g) || []).length, 20); assert.equal((html.match(/<th[ >]/g) || []).length, 6);
});
test('text section is sanitised like normal article text (no styles, no scripts)', () => {
  const { html } = build([{ type: 'text', data: { html: '<h2 style="position:fixed">Hi</h2><script>x</script><p onclick="x">ok</p>' } }]);
  assert.ok(!/script|onclick|position/.test(html)); assert.match(html, /<h2>Hi<\/h2>/);
});
test('custom HTML goes through the HTML-code sanitiser', () => {
  const { html } = build([{ type: 'html', data: { code: '<div style="position:fixed;color:red" onclick="x">a</div><script>x</script>' } }]);
  assert.ok(!/position|onclick|script/.test(html)); assert.match(html, /color:red/);
});
test('selects fall back to the first option and long text is trimmed', () => {
  const { n } = build([{ type: 'cta', data: { heading: 'x'.repeat(500), style: 'pink' } }]);
  assert.equal(n.sections[0].data.style, 'navy'); assert.equal(n.sections[0].data.heading.length, 100);
});
test('warnings: empty sections and missing alt text are reported', () => {
  const notes = emptyNotes(normalizeSections([{ type: 'image', data: {} }, { type: 'image', data: { src: '/uploads/2026/ab12cd34ef56-1.webp' } }, { type: 'text', data: { html: '<p>x</p>' } }]).sections);
  assert.equal(notes.length, 2);
});
test('output order follows the section order', () => {
  const { html } = build([{ type: 'quote', data: { text: 'FIRST' } }, { type: 'quote', data: { text: 'SECOND' } }]);
  assert.ok(html.indexOf('FIRST') < html.indexOf('SECOND'));
});

import { compileStored, ctaHidden } from '../../build/lib/sections.mjs';
test('steps badges are circles: row aligns to the top, no fixed height', () => {
  const { html } = build([{ type: 'steps', data: { items: [{ title: 'A', text: 'a\nb\nc' }, { title: 'B', text: '' }] } }]);
  assert.match(html, /display:flex;align-items:flex-start/); assert.ok(!/[; "]height:/.test(html)); assert.match(html, /border-radius:50%/);
});
test('standard banner: auto hides it only when the post has a CTA section', () => {
  const withCta = JSON.stringify([{ type: 'text', data: {} }, { type: 'cta', data: {} }]);
  assert.equal(ctaHidden({ cta_mode: 'auto', body_json: withCta }), true);
  assert.equal(ctaHidden({ cta_mode: 'auto', body_json: JSON.stringify([{ type: 'text', data: {} }]) }), false);
  assert.equal(ctaHidden({ cta_mode: 'auto', body_json: '' }), false);
  assert.equal(ctaHidden({ cta_mode: 'show', body_json: withCta }), false);
  assert.equal(ctaHidden({ cta_mode: 'hide', body_json: '' }), true);
  assert.equal(ctaHidden({ cta_mode: 'auto', body_json: '{bad' }), false);
  assert.equal(ctaHidden(null), false);
});
test('compileStored rebuilds the stored wrapper and is idempotent', () => {
  const json = JSON.stringify([{ type: 'quote', data: { text: 'Hi' } }]);
  const a = compileStored(json); assert.match(a, /^<div class="html-block html-full">/); assert.equal(compileStored(json), a);
  assert.equal(compileStored('[]'), ''); assert.equal(compileStored('nope'), '');
});
