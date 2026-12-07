// Runs ONLY inside the editor preview (never on a live page). The preview frame is sandboxed: it cannot read the login,
// the editor or any storage. It only talks to the editor through postMessage, and only to its direct parent.
(function () {
  'use strict';
  var embedded = window.parent !== window;
  var PARENT = window.parent;
  function send(m) { if (embedded) { m.mb = 1; PARENT.postMessage(m, '*'); } }

  if (!embedded) {
    // Opened in its own tab: just a read-only preview.
    var bar = document.querySelector('.pv-bar');
    if (bar) bar.textContent = 'PREVIEW of your draft. Buyers do not see this until you press Deploy.';
    document.addEventListener('click', function (e) { if (e.target.closest('a,button')) e.preventDefault(); });
    return;
  }
  document.documentElement.classList.add('pv-embedded');

  // ---------------------------------------------------------------- never leave the page
  document.addEventListener('click', function (e) { if (e.target.closest('a')) e.preventDefault(); }, true);
  document.addEventListener('submit', function (e) { e.preventDefault(); }, true);

  // ---------------------------------------------------------------- finding editable things
  function editable(t) { return t && t.closest ? t.closest('[data-ed]') : null; }
  var current = null; // element being edited as text

  function textOf(el) {
    var k = el.getAttribute('data-edk');
    if (k === 't') return el.textContent.replace(/\s*[\r\n]+\s*/g, ' ');
    return el.innerText.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n');
  }
  function startEdit(el) {
    if (current === el) return;
    stopEdit();
    current = el;
    el.setAttribute('contenteditable', 'plaintext-only');
    if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true');
    el.classList.add('pv-editing');
    el.focus();
    var sel = window.getSelection(), r = document.createRange();
    r.selectNodeContents(el); r.collapse(false); sel.removeAllRanges(); sel.addRange(r);
    send({ t: 'focus', path: el.getAttribute('data-ed') });
  }
  function stopEdit() {
    if (!current) return;
    var el = current; current = null;
    el.removeAttribute('contenteditable'); el.classList.remove('pv-editing');
    send({ t: 'blur' });
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('#pv-secbar')) return;
    var el = editable(e.target);
    if (!el) { stopEdit(); return; }
    var k = el.getAttribute('data-edk'), path = el.getAttribute('data-ed');
    if (k === 't' || k === 'm' || k === 'p') { if (current !== el) startEdit(el); return; }
    stopEdit();   // this may swap in a newer version of the page, so find the element again before measuring it
    el = document.querySelector('[data-ed="' + path.replace(/"/g, '') + '"]') || el;
    var r = el.getBoundingClientRect();
    if (k === 'img') send({ t: 'img', path: path, rect: { l: r.left, t: r.top, w: r.width, h: r.height } });
    else send({ t: 'field', path: path });
  }, true);

  document.addEventListener('input', function (e) {
    if (!current || e.target !== current) return;
    send({ t: 'edit', path: current.getAttribute('data-ed'), value: textOf(current) });
  });
  document.addEventListener('keydown', function (e) {
    if (!current) return;
    if (e.key === 'Escape') { stopEdit(); return; }
    if (e.key === 'Enter' && current.getAttribute('data-edk') === 't') { e.preventDefault(); stopEdit(); }
  });
  // Older browsers without plaintext-only: paste as plain text so no formatting or HTML gets in.
  document.addEventListener('paste', function (e) {
    if (!current || current.contentEditable === 'plaintext-only') return;
    e.preventDefault();
    var t = (e.clipboardData || window.clipboardData).getData('text');
    document.execCommand('insertText', false, current.getAttribute('data-edk') === 't' ? t.replace(/[\r\n]+/g, ' ') : t);
  });
  document.addEventListener('drop', function (e) { if (current) e.preventDefault(); });
  document.addEventListener('focusout', function (e) { if (current && e.target === current) setTimeout(function () { if (document.activeElement !== current) stopEdit(); }, 0); });

  // ---------------------------------------------------------------- section bar (Edit, up, down, hide)
  var secbar = document.createElement('div');
  secbar.id = 'pv-secbar'; secbar.hidden = true;
  secbar.innerHTML = '<button type="button" data-op="edit">✎ Edit</button><button type="button" data-op="up" title="Move up" aria-label="Move up">↑</button><button type="button" data-op="down" title="Move down" aria-label="Move down">↓</button><button type="button" data-op="hide" title="Hide this part" aria-label="Hide this part">Hide</button>';
  document.body.appendChild(secbar);
  var curSec = null;
  function showBar(sec) {
    if (sec === curSec) return;
    if (curSec) curSec.classList.remove('pv-sec-hot');
    curSec = sec;
    if (!sec) { secbar.hidden = true; return; }
    sec.classList.add('pv-sec-hot');
    var r = sec.getBoundingClientRect();
    secbar.style.top = (r.top + window.scrollY + 8) + 'px';
    secbar.hidden = false;
  }
  document.addEventListener('mousemove', function (e) {
    if (e.target.closest && e.target.closest('#pv-secbar')) return;
    showBar(e.target.closest ? e.target.closest('section[data-sec]') : null);
  });
  document.documentElement.addEventListener('mouseleave', function () { showBar(null); });
  secbar.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !curSec) return;
    e.stopPropagation(); stopEdit();
    send({ t: 'sec', type: curSec.getAttribute('data-sec'), op: b.getAttribute('data-op') });
  });
  window.addEventListener('scroll', function () { if (curSec) { var r = curSec.getBoundingClientRect(); secbar.style.top = (r.top + window.scrollY + 8) + 'px'; } }, { passive: true });

  // ---------------------------------------------------------------- messages from the editor
  var pendingHtml = null;
  function lines(el, value) {
    el.textContent = '';
    value.split('\n').forEach(function (l, i) { if (i) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(l)); });
  }
  function paras(el, value) {
    el.textContent = '';
    value.split(/\n\s*\n/).map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (x) { var p = document.createElement('p'); lines(p, x); el.appendChild(p); });
  }
  function patchText(path, value) {
    var els = document.querySelectorAll('[data-ed="' + path.replace(/"/g, '') + '"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i]; if (el === current) continue;
      var kind = el.getAttribute('data-edk');
      if (kind === 't') el.textContent = value; else if (kind === 'p') paras(el, value); else if (kind === 'm') lines(el, value);
    }
  }
  function applyHtml(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script').forEach(function (s) { s.remove(); });
    var y = window.scrollY, hadBar = secbar.parentNode === document.body;
    curSec = null; secbar.hidden = true;
    if (hadBar) document.body.removeChild(secbar);
    document.body.innerHTML = doc.body.innerHTML;
    document.body.className = doc.body.className + ' pv-ready';
    var st = doc.body.getAttribute('style'); if (st) document.body.setAttribute('style', st); else document.body.removeAttribute('style');
    document.body.appendChild(secbar);
    document.title = doc.title;
    var m = document.querySelector('meta[name=theme-color]'), nm = doc.querySelector('meta[name=theme-color]');
    if (m && nm) m.setAttribute('content', nm.getAttribute('content'));
    window.scrollTo(0, y);
  }
  window.addEventListener('message', function (e) {
    if (e.source !== PARENT || !e.data || e.data.mb !== 1) return;
    var d = e.data;
    if (d.t === 'html' && typeof d.html === 'string') {
      if (current) { pendingHtml = d.html; return; }   // never replace the page while someone is typing in it
      applyHtml(d.html);
    } else if (d.t === 'look') {
      var b = document.body;
      b.className = b.className.replace(/\blook-\w+/, 'look-' + String(d.theme).replace(/\W/g, '')).replace(/\baccent-(?!dark)\w+/, 'accent-' + String(d.accent).replace(/\W/g, '')).replace(/\s*\baccent-dark\b/, '');
      if (d.dark) b.classList.add('accent-dark');
      if (d.custom && /^#[0-9a-f]{6}$/.test(d.color) && /^#[0-9a-f]{6}$/.test(d.on)) { b.style.setProperty('--accent', d.color); b.style.setProperty('--on-accent', d.on); }
      else { b.style.removeProperty('--accent'); b.style.removeProperty('--on-accent'); }
    } else if (d.t === 'text') {
      patchText(String(d.path), String(d.value));
    } else if (d.t === 'reveal') {
      var el = document.querySelector('[data-ed="' + String(d.path).replace(/"/g, '') + '"]') || document.querySelector('[data-sec="' + String(d.path).replace(/"/g, '') + '"]');
      if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('pv-flash'); setTimeout(function () { el.classList.remove('pv-flash'); }, 1400); }
    }
  });
  // After typing in the preview is done, show the newest version the editor sent meanwhile.
  var oldStop = stopEdit;
  stopEdit = function () { var had = !!current; oldStop(); if (had && pendingHtml) { var h = pendingHtml; pendingHtml = null; applyHtml(h); } };

  send({ t: 'ready' });
})();
