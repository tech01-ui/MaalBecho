// Run with: npm test   (Node's built-in test runner, no extra packages)
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeBlock, sanitizeBody, wrapBlock, BlockError, MAX_BLOCKS, MAX_BLOCK_BYTES } from '../../build/lib/htmlblock.mjs';

const clean = html => sanitizeBlock(html).html;
const hb = html => `<!--hb-->${html}<!--/hb-->`;

test('keeps a normal styled card exactly as written', () => {
  const src = '<div style="background-color:#faf7f2;padding:20px;border-radius:12px;border:1px solid #dce3e8"><h3 style="color:#12283d">Title</h3><p>Body</p></div>';
  const r = sanitizeBlock(src);
  assert.equal(r.html, src);
  assert.deepEqual(r.removed, []);
});

test('removes scripts, handlers and dangerous tags', () => {
  const out = clean('<div onclick="x()"><script>alert(1)</script><img src="https://a.com/a.png" onerror="alert(1)"><iframe src="https://evil.com"></iframe><form action="/x"><input name="a"><button>Go</button></form><svg onload="alert(1)"></svg><object data="x"></object><embed src="x"><style>body{display:none}</style><link rel="stylesheet" href="x"><meta http-equiv="refresh" content="0"></div>');
  for (const bad of ['script', 'onclick', 'onerror', 'iframe', '<form', '<input', '<svg', 'onload', '<object', '<embed', '<style', '<link', '<meta', 'alert', 'display:none']) {
    assert.ok(!out.includes(bad), `"${bad}" should be gone: ${out}`);
  }
});

test('blocks javascript:, data: and obfuscated script URLs', () => {
  for (const href of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', '&#106;avascript:alert(1)', 'java\tscript:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', '//evil.com/x']) {
    const out = clean(`<a href="${href}">x</a>`);
    assert.ok(!/href=/.test(out), `href should be removed for ${JSON.stringify(href)}: ${out}`);
  }
  assert.match(clean('<a href="https://ok.com/x">x</a>'), /href="https:\/\/ok\.com\/x"/);
  assert.match(clean('<a href="mailto:a@b.com">x</a>'), /href="mailto:a@b\.com"/);
});

test('images: only https or /uploads, alt always present', () => {
  assert.match(clean('<img src="https://a.com/a.png" alt="A">'), /src="https:\/\/a\.com\/a\.png" alt="A"/);
  assert.match(clean('<img src="/uploads/2026/abc123abc123-960.webp">'), /alt=""/);
  for (const src of ['http://a.com/a.png', 'data:image/svg+xml,<svg onload=alert(1)>', 'javascript:alert(1)', '/etc/passwd', '//evil.com/a.png', 'file:///c:/x.png']) {
    assert.ok(!clean(`<img src="${src}">`).includes('<img'), `image should be dropped for ${src}`);
  }
});

test('style allow-list: layout-breaking and loading properties are dropped', () => {
  const bad = ['position:fixed', 'position:absolute', 'z-index:9999', 'top:0', 'left:0', 'float:left', 'transform:scale(9)', 'overflow:visible', 'height:5000px',
    'animation:x 1s', 'transition:all 1s', 'cursor:pointer', 'pointer-events:none', 'background-image:url(https://evil.com/x.png)', 'background:url(https://evil.com/x.png)',
    'width:expression(alert(1))', 'behavior:url(x.htc)', 'margin:-9999px', 'margin-top:-50px', 'padding:500px', 'font-size:300px', 'display:none', 'content:"x"', '-webkit-box-shadow:1px 1px red',
    'background:red url(x)', 'color:javascript:alert(1)', 'width:100vw', 'min-height:100vh'];
  for (const s of bad) {
    const out = clean(`<div style="${s}">x</div>`);
    const prop = s.split(':')[0];
    assert.ok(!out.includes(prop + ':'), `"${s}" should be removed: ${out}`);
  }
});

test('style allow-list: normal layout styles survive', () => {
  const ok = ['display:flex', 'flex-wrap:wrap', 'gap:16px', 'justify-content:space-between', 'align-items:center', 'grid-template-columns:repeat(auto-fit,minmax(200px,1fr))',
    'grid-template-columns:1fr 1fr 1fr', 'padding:16px 24px', 'margin:0 auto', 'max-width:100%', 'width:48%', 'font-size:20px', 'font-weight:700', 'text-align:center', 'line-height:1.5',
    'background:linear-gradient(135deg,#12283d,#ed8136)', 'box-shadow:0 2px 8px rgba(0,0,0,.15)', 'border:2px solid #ed8136', 'border-radius:50%', 'color:rgb(18,40,61)'];
  for (const s of ok) {
    const out = clean(`<div style="${s}">x</div>`);
    assert.ok(out.includes('style='), `"${s}" should be kept: ${out}`);
  }
});

test('class and id are removed (no nested or fake html-block, no duplicate anchors)', () => {
  const out = clean('<div class="html-block" id="top"><span class="x" id="y">a</span></div>');
  assert.ok(!/class=|id=/.test(out), out);
});

test('h1/h2 become h3 so the page keeps one H1 and the TOC is not polluted', () => {
  const out = clean('<h1>A</h1><h2>B</h2><h5>C</h5>');
  assert.equal(out, '<h3>A</h3><h3>B</h3><h4>C</h4>');
});

test('unbalanced markup cannot escape the block', () => {
  const body = sanitizeBody(`<p>before</p>${hb('<div><div><p>open</div></div></div></div></p></section>')}<p>after</p>`);
  assert.equal(body.match(/<div/g).length, body.match(/<\/div>/g).length, body);
  assert.match(body, /<p>before<\/p><div class="html-block">.*<\/div><p>after<\/p>$/);
  const unclosed = sanitizeBody(`<p>a</p>${hb('<div style="color:red"><div><span>x')}<p>b</p>`);
  assert.match(unclosed, /<\/div><\/div><\/div><p>b<\/p>$/);
});

test('a block cannot forge another wrapper or marker', () => {
  const body = sanitizeBody(`${hb('<!--/hb--><div class="html-block"><script>alert(1)</script>')}<p>x</p>`);
  assert.ok(!body.includes('script'), body);
  assert.equal((body.match(/class="html-block"/g) || []).length, 0, body);
  const forged = sanitizeBody('<div class="html-block"><p>fake</p></div><!--hb--><p>real</p><!--/hb-->');
  assert.equal(forged.match(/class="html-block"/g).length, 1, forged);
});

test('text outside blocks is still strict: no style, no scripts, no wrapper class', () => {
  const body = sanitizeBody('<p style="position:fixed" onclick="x()">hi</p><div class="html-block"><b>x</b></div><script>alert(1)</script>');
  assert.ok(!/style=|onclick|script|html-block/.test(body), body);
});

test('limits: too many blocks, oversized block, oversized body', () => {
  const many = Array.from({ length: MAX_BLOCKS + 1 }, () => hb('<p>x</p>')).join('');
  assert.throws(() => sanitizeBody(many), BlockError);
  assert.doesNotThrow(() => sanitizeBody(many.slice(0, many.lastIndexOf('<!--hb-->'))));
  assert.throws(() => sanitizeBlock('a'.repeat(MAX_BLOCK_BYTES + 1)), BlockError);
  assert.throws(() => sanitizeBody('a'.repeat(101 * 1024)), BlockError);
});

test('empty, whitespace-only and null input never throw', () => {
  assert.equal(sanitizeBlock('').html, '');
  assert.equal(sanitizeBlock(null).html, '');
  assert.equal(sanitizeBlock(undefined).html, '');
  assert.equal(sanitizeBody(hb('   ')), '');
  assert.equal(sanitizeBody(''), '');
  assert.equal(sanitizeBody(null), '');
});

test('unicode, RTL and emoji text survive; markup characters are escaped', () => {
  const out = clean('<p>नमस्ते — مرحبا — 日本語 — 🚀 &amp; &lt;b&gt;</p>');
  assert.match(out, /नमस्ते/); assert.match(out, /مرحبا/); assert.match(out, /🚀/);
  assert.match(out, /&amp; &lt;b&gt;/);
});

test('garbage and hostile-looking input never throws', () => {
  const inputs = ['<', '<<<>>>', '<div', '</div></div>', '<a href=', '<div style="', '<div style=\'color:red', '\u0000<script>', '<!--', '<![CDATA[x]]>', '<div style="color:red;;;;;:::">', '<table><tr><td>x',
    '<div style="background:linear-gradient(' + 'a,'.repeat(5000) + ')">x</div>', '<p>' + '<b>'.repeat(5000)];
  for (const i of inputs) assert.doesNotThrow(() => sanitizeBlock(i.slice(0, MAX_BLOCK_BYTES)), JSON.stringify(i.slice(0, 40)));
});

test('sanitising is idempotent (editor reload + save does not change a block)', () => {
  const src = '<div style="display:flex;gap:16px;flex-wrap:wrap"><div style="flex:1 1 200px;padding:16px;background:#faf7f2"><h3>A</h3><p>x <a href="https://a.com">link</a></p><img src="https://a.com/a.png" alt="a"></div></div>';
  const once = clean(src);
  assert.equal(clean(once), once);
  const body = sanitizeBody(hb(src));
  assert.equal(sanitizeBody(hb(body.replace(/^<div class="html-block">|<\/div>$/g, ''))), body);
});

test('reports what it removed so the writer is not surprised', () => {
  const r = sanitizeBlock('<div style="position:fixed;color:red" onclick="x()"><script>1</script><form></form><a href="javascript:x">a</a></div>');
  const text = r.removed.join(' | ');
  assert.match(text, /position/); assert.match(text, /script/); assert.match(text, /Event handlers/); assert.match(text, /form/); assert.match(text, /javascript:/);
  assert.ok(!/color/.test(text), 'allowed style must not be reported');
});

test('anchor href is first so external links get new-tab + noopener downstream', () => {
  assert.match(clean('<a style="color:red" title="t" href="https://a.com">x</a>'), /^<a href="https:\/\/a\.com" /);
});

test('wrapBlock output is stable', () => {
  assert.equal(wrapBlock('<p>x</p>'), '<div class="html-block"><p>x</p></div>');
});

test('every editor template passes the sanitiser with nothing removed or changed', async () => {
  const { TEMPLATES } = await import('../../build/lib/htmlblock-templates.mjs');
  assert.ok(TEMPLATES.length >= 4);
  for (const t of TEMPLATES) {
    const r = sanitizeBlock(t.html);
    assert.deepEqual(r.removed, [], `${t.id}: ${r.removed.join('; ')}`);
    assert.equal(r.html.replace(/>\s+</g, '><'), t.html.replace(/>\s+</g, '><').trim(), `${t.id} was altered`);
  }
});

test('every ```html example in the AI guide survives the sanitiser untouched', async () => {
  const fs = await import('node:fs');
  const md = fs.readFileSync(new URL('../docs/BLOG-AI-GUIDE.md', import.meta.url), 'utf8');
  const blocks = [...md.matchAll(/```html\n([\s\S]*?)```/g)].map(m => m[1]);
  assert.ok(blocks.length >= 4, 'guide should contain the example blocks');
  for (const b of blocks) {
    const r = sanitizeBlock(b);
    assert.deepEqual(r.removed, [], r.removed.join('; '));
    assert.equal(r.html.replace(/>\s+</g, '><'), b.replace(/>\s+</g, '><').trim());
  }
  // the guide's own brand colours match the site stylesheet
  const css = fs.readFileSync(new URL('../../assets/css/site.css', import.meta.url), 'utf8');
  for (const c of ['#12283d', '#ed8136', '#faf7f2', '#607080', '#dce3e8']) assert.ok(css.includes(c) && md.includes(c), c);
});

test('trailing empty paragraphs are dropped so saving twice gives identical HTML', () => {
  const a = sanitizeBody(`<p>hi</p>${hb('<p>x</p>')}<p></p><p><br></p>`);
  assert.equal(a, '<p>hi</p><div class="html-block"><p>x</p></div>');
  assert.equal(sanitizeBody(`<p>hi</p>${hb('<p>x</p>')}`), a);
  assert.equal(sanitizeBody('<p>a</p><p></p><p>b</p>'), '<p>a</p><p></p><p>b</p>'); // only the end is trimmed
});

test('an iframe src is not reported as a removed image', () => {
  const r = sanitizeBlock('<iframe src="https://example.com"></iframe><p>x</p>');
  assert.ok(r.removed.some(t => /iframe/.test(t)));
  assert.ok(!r.removed.some(t => /image/i.test(t)));
  assert.ok(sanitizeBlock('<img src="http://a.com/a.png">').removed.some(t => /image/i.test(t)));
});
