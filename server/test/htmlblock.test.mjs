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
  const md = fs.readFileSync(new URL('../docs/BLOG-AI-GUIDE.md', import.meta.url), 'utf8').replaceAll('\r', ''); // Windows checkouts may use CRLF
  const blocks = [...md.matchAll(/```html\n([\s\S]*?)```/g)].map(m => m[1]);
  assert.ok(blocks.length >= 4, 'guide should contain the example blocks');
  for (const b of blocks) {
    const r = sanitizeBlock(b);
    assert.deepEqual(r.removed, [], r.removed.join('; '));
    assert.equal(r.html.replace(/>\s+</g, '><'), b.replace(/>\s+</g, '><').trim());
  }
  // the guide's own brand colours match the site stylesheet
  const css = fs.readFileSync(new URL('../../assets/css/site.css', import.meta.url), 'utf8').replaceAll('\r', ''); // Windows checkouts may use CRLF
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

// ---------------- HTML code mode (whole article) ----------------
import { sanitizeRich, wrapFull, unwrapFull } from '../../build/lib/htmlblock.mjs';
import { finalizeBody } from '../../build/lib/content.mjs';

test('code mode: a whole styled article passes unchanged (tables, headings, lists, details, code, figure)', () => {
  const src = '<h2 style="color:#12283d">Heading</h2><p style="line-height:1.7">Text with <strong>bold</strong>, <sup>2</sup> and <code>code</code>.</p>' +
    '<table style="width:100%;border-collapse:collapse"><caption>Plans</caption><thead><tr><th scope="col" style="background-color:#faf7f2;padding:10px;border:1px solid #dce3e8">A</th></tr></thead><tbody><tr><td style="padding:10px;border:1px solid #dce3e8">1</td></tr></tbody></table>' +
    '<ul><li>one</li><li>two</li></ul><dl><dt>Term</dt><dd>Meaning</dd></dl><details open><summary>More</summary><p>Hidden text</p></details>' +
    '<figure><img src="https://example.com/a.png" alt="A" style="max-width:100%" /><figcaption>Caption</figcaption></figure><pre>line 1\nline 2</pre><blockquote>Quote</blockquote>';
  const r = sanitizeRich(src);
  assert.deepEqual(r.removed, []);
  assert.equal(r.html, src);
});

test('code mode: still blocks everything dangerous', () => {
  const r = sanitizeRich('<h2 onclick="x()" class="a" id="b">T</h2><script>alert(1)</script><style>p{color:red}</style><form><input name="x"><button>Go</button></form><svg onload="x()"></svg><object data="x"></object>' +
    '<a href="javascript:alert(1)">x</a><p style="position:fixed;top:0;background:url(https://evil.com/x.png);width:100vw;height:9999px">p</p><img src="data:image/png;base64,AAA" alt=""><iframe src="https://evil.com"></iframe><video src="https://a.com/v.mp4"></video><link rel="stylesheet" href="x"><meta http-equiv="refresh" content="0">');
  for (const bad of ['script', 'onclick', 'class=', 'id=', '<style', '<form', '<input', '<button', '<svg', 'onload', '<object', 'javascript:', 'position', 'url(', 'height', 'data:', '<iframe', '<video', '<link', '<meta']) {
    assert.ok(!r.html.includes(bad), `"${bad}" should be gone: ${r.html}`);
  }
  assert.ok(r.removed.some(t => /style> blocks/.test(t)) && r.removed.length > 6);
});

test('code mode: only the site layout tags are refused (header/footer/nav/main), YouTube and Vimeo embeds work', () => {
  const r = sanitizeRich('<header>H</header><nav>N</nav><main>M</main><footer>F</footer><iframe src="https://www.youtube.com/embed/abc" width="560" height="315" allowfullscreen></iframe><iframe src="https://player.vimeo.com/video/1"></iframe><iframe src="https://evil.com/x"></iframe>');
  assert.ok(!/<(header|nav|main|footer)/.test(r.html));
  assert.equal((r.html.match(/<iframe/g) || []).length, 2);
  assert.ok(r.removed.some(t => /only YouTube and Vimeo/.test(t)));
});

test('code mode: a full pasted web page keeps only the article, head/title text never leaks', () => {
  const r = sanitizeRich('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>SECRET TITLE</title><style>body{background:red}</style><script>x()</script></head><body style="margin:0"><h1>Page</h1><p>Body</p></body></html>');
  assert.equal(r.html, '<h2>Page</h2><p>Body</p>'.replace('<h2>', '<h2>'));
  assert.ok(!/SECRET|background/.test(r.html));
});

test('code mode: unknown tags keep their text and are reported, nothing crashes', () => {
  const r = sanitizeRich('<p>a <foo-bar>kept text</foo-bar> <blink>b</blink></p>');
  assert.equal(r.html, '<p>a kept text b</p>');
  assert.ok(r.removed.length >= 2);
});

test('code mode: h1 becomes h2, h3-h6 stay, sanitising twice gives the same HTML', () => {
  const once = sanitizeRich('<h1>A</h1><h2>B</h2><h3>C</h3><h4>D</h4><h5>E</h5><h6>F</h6>').html;
  assert.equal(once, '<h2>A</h2><h2>B</h2><h3>C</h3><h4>D</h4><h5>E</h5><h6>F</h6>');
  assert.equal(sanitizeRich(once).html, once);
});

test('code mode: wrap/unwrap are inverse, limits and empty input are safe', () => {
  assert.equal(unwrapFull(wrapFull('<p>x</p>')), '<p>x</p>');
  assert.equal(wrapFull(''), '');
  assert.equal(unwrapFull(''), '');
  assert.throws(() => sanitizeRich('a'.repeat(101 * 1024)), BlockError);
  assert.doesNotThrow(() => sanitizeRich('a'.repeat(101 * 1024), { lenient: true }));
  for (const i of [null, undefined, '', '<', '<<>>', '<table><tr><td>', '<p style="']) assert.doesNotThrow(() => sanitizeRich(i));
});

test('code mode: font-family is limited to safe fonts', () => {
  assert.match(sanitizeRich('<p style="font-family:Georgia, serif">x</p>').html, /font-family:Georgia, serif/);
  assert.match(sanitizeRich('<p style="font-family:\'Times New Roman\', serif">x</p>').html, /font-family/);
  assert.ok(!/font-family/.test(sanitizeRich('<p style="font-family:evil-font, url(x)">x</p>').html));
});

test('published page: styled headings get ids and join the table of contents; image styles and & in URLs survive', async () => {
  const seen = [];
  const out = await finalizeBody('<h2 style="color:#12283d">Styled heading</h2><h2>Plain heading</h2><h3 style="color:red">Sub</h3><img src="https://a.com/p.png?x=1&amp;y=2" alt="A &amp; B" style="border-radius:10px;max-width:100%">', {
    imgTag: async (src, alt, extra) => { seen.push({ src, alt, extra }); return `<img src="${src}" alt="${alt}" style="${extra.style}">`; },
  });
  assert.match(out.html, /<h2 style="color:#12283d" id="styled-heading">Styled heading<\/h2>/);
  assert.match(out.html, /<h2 id="plain-heading">Plain heading<\/h2>/);
  assert.match(out.html, /<h3 style="color:red" id="sub">Sub<\/h3>/);
  assert.deepEqual(out.toc.map(t => t.id), ['styled-heading', 'plain-heading']);
  assert.equal(seen[0].src, 'https://a.com/p.png?x=1&y=2');
  assert.equal(seen[0].alt, 'A & B');
  assert.equal(seen[0].extra.style, 'border-radius:10px;max-width:100%');
});

test('the AI guide: its complete HTML-code-mode example survives the code-mode sanitiser untouched', async () => {
  const fs = await import('node:fs');
  const md = fs.readFileSync(new URL('../docs/BLOG-AI-GUIDE.md', import.meta.url), 'utf8').replaceAll('\r', ''); // Windows checkouts may use CRLF
  const examples = [...md.matchAll(/```html-full\n([\s\S]*?)```/g)].map(m => m[1].trim());
  assert.equal(examples.length, 1);
  const r = sanitizeRich(examples[0]);
  assert.deepEqual(r.removed, []);
  assert.equal(r.html, examples[0]);
  // every tag the guide says is allowed really is kept
  const listed = (md.match(/Allowed tags: ([^\n]+?)\. An `iframe`/) || [])[1].match(/`([^`]+)`/)[1].split(' ');
  assert.ok(listed.length > 50);
  const bare = ['wbr'];
  for (const tag of listed.filter(t => !['iframe', 'img', 'col', 'br', 'hr'].includes(t) && !bare.includes(t))) {
    const out = sanitizeRich(`<${tag}>x</${tag}>`).html;
    assert.ok(out.includes(`<${tag}`), `<${tag}> is listed as allowed but was removed: ${out}`);
  }
});
