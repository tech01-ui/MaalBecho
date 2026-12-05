// Admin panel behaviour: visual editor, slug, counters, SEO preview, image uploads, confirmations.
(function () {
  'use strict';

  // Confirm dialogs for destructive forms.
  document.addEventListener('submit', function (e) {
    var msg = e.target.getAttribute && e.target.getAttribute('data-confirm');
    if (msg && !confirm(msg)) e.preventDefault();
  });

  // "Copy instructions" on the AI guide page.
  var guideCopy = document.getElementById('guideCopy');
  if (guideCopy) guideCopy.addEventListener('click', function () {
    fetch('/admin/guide.md', { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(); return r.text(); })
      .then(function (t) { return navigator.clipboard.writeText(t); })
      .then(function () { guideCopy.textContent = 'Copied ✓'; setTimeout(function () { guideCopy.textContent = 'Copy instructions'; }, 2500); })
      .catch(function () { alert('Could not copy. Use "Download .md" instead.'); });
  });

  var form = document.getElementById('postForm');
  if (!form || !window.Quill) return;
  var csrf = form.getAttribute('data-csrf');
  var $ = function (id) { return document.getElementById(id); };

  function slugify(s) {
    return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  }
  function upload(file) {
    var fd = new FormData(); fd.append('image', file);
    return fetch('/admin/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: fd, credentials: 'same-origin' })
      .then(function (r) { return r.json().catch(function () { return { error: 'Upload failed.' }; }); })
      .then(function (j) { if (j.error) throw new Error(j.error); return j; });
  }

  // ---- HTML block (custom Quill block) ----
  // The editor only shows a small card. The cleaned HTML lives in data-src and is saved as <!--hb-->…<!--/hb-->;
  // the server sanitises it again, so what is published is always what the preview showed.
  var MAX_BLOCKS = 8;
  var hasDialog = typeof HTMLDialogElement === 'function' && !!$('hbDialog') && typeof $('hbDialog').showModal === 'function';
  var BlockEmbed = Quill.import('blots/block/embed');
  var Delta = Quill.import('delta');
  function cardText(src) {
    try { return (new DOMParser().parseFromString(src.replace(/<\/(p|div|h3|h4|li|td|th|tr|figcaption|blockquote)>/gi, ' </$1>'), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90); } catch (e) { return ''; }
  }
  class HtmlBlock extends BlockEmbed {
    static create(value) {
      var node = super.create();
      var src = String(value || '');
      node.setAttribute('contenteditable', 'false');
      node.setAttribute('data-src', src);
      var t = cardText(src);
      node.innerHTML = '<span class="hb-tag">&lt;/&gt; HTML block</span><span class="hb-txt"></span><span class="hb-acts"><button type="button" data-hb="edit">Edit</button><button type="button" data-hb="remove">Remove</button></span>';
      node.querySelector('.hb-txt').textContent = t ? '“' + t + (t.length >= 90 ? '…' : '') + '”' : '(no text)';
      return node;
    }
    static value(node) { return node.getAttribute('data-src') || ''; }
    html() { return '<!--hb-->' + (this.domNode.getAttribute('data-src') || '') + '<!--/hb-->'; }
  }
  HtmlBlock.blotName = 'htmlblock'; HtmlBlock.tagName = 'div'; HtmlBlock.className = 'hb-card';
  Quill.register(HtmlBlock, true);

  // ---- Visual editor ----
  var toolbarRow = ['blockquote', 'link', 'image'].concat(hasDialog ? ['htmlblock'] : []);
  var quill = new Quill('#editor', {
    theme: 'snow', placeholder: 'Write your article here…',
    modules: { toolbar: { container: [[{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], toolbarRow, ['clean']],
      handlers: { image: pickImage, htmlblock: function () { openBlockDialog(null); } } } }
  });
  var hbBtn = document.querySelector('.ql-htmlblock');
  if (hbBtn) { hbBtn.setAttribute('title', 'Insert HTML block (code with inline CSS)'); hbBtn.setAttribute('aria-label', 'Insert HTML block'); }
  // On load, <div class="html-block"> from the database becomes a block card again.
  quill.clipboard.addMatcher('div.html-block', function (node) { return new Delta().insert({ htmlblock: node.innerHTML }); });
  var modeInput = $('bodyMode'), fullCode = $('fullCode');
  var mode = modeInput.value === 'html' ? 'html' : 'visual'; // 'html' = the whole article is code (see HTML code mode below)
  var initial = $('initialBody').value;
  if (initial && mode === 'visual') quill.setContents(quill.clipboard.convert({ html: initial }), 'silent');
  var dirty = false;
  quill.on('text-change', function (d, o, source) { if (source === 'user') dirty = true; });
  form.addEventListener('input', function () { dirty = true; });

  function pickImage() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp,image/gif';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var alt = prompt('Describe this image in a few words (helps SEO and screen readers):', '') || '';
      var range = quill.getSelection(true);
      upload(f).then(function (j) {
        quill.insertEmbed(range.index, 'image', j.src, 'user');
        if (alt) quill.formatText(range.index, 1, 'alt', alt, 'user');
        quill.setSelection(range.index + 1, 0, 'silent');
      }).catch(function (e) { alert(e.message); });
    };
    inp.click();
  }

  // ---- HTML block dialog: code on the left, sandboxed preview on the right ----
  var hb = null; // the open dialog's state
  function openBlockDialog(blot) {
    if (!hasDialog) return;
    if (!blot && quill.root.querySelectorAll('.hb-card').length >= MAX_BLOCKS) { alert('An article can have at most ' + MAX_BLOCKS + ' HTML blocks.'); return; }
    var dlg = $('hbDialog'), code = $('hbCode'), notes = $('hbNotes'), insertBtn = $('hbInsert'), frameWrap = $('hbFrameWrap');
    var range = blot ? null : quill.getSelection(true) || { index: quill.getLength() - 1 };
    var startCode = blot ? (blot.domNode.getAttribute('data-src') || '') : '';
    hb = { blot: blot, index: range ? range.index : 0, startCode: startCode, ok: '', checkedFor: null, busy: false };
    code.value = startCode;
    $('hbTpl').value = ''; notes.innerHTML = ''; notes.className = 'hb-notes'; insertBtn.disabled = true;
    $('hbEmpty').hidden = false; $('hbFrame').removeAttribute('src');
    frameWrap.className = 'hb-framewrap'; setWidth('desktop');
    size();
    dlg.showModal();
    code.focus();
    if (startCode) preview(); // editing an existing block: show it straight away
  }
  function size() {
    var n = new Blob([$('hbCode').value]).size, el = $('hbSize');
    el.textContent = (n / 1024).toFixed(1) + ' / 20 KB'; el.className = n > 20480 ? 'over' : '';
  }
  function setWidth(w) {
    $('hbFrameWrap').classList.toggle('mobile', w === 'mobile');
    Array.prototype.forEach.call($('hbDialog').querySelectorAll('.hb-seg button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-w') === w)); });
  }
  function showNotes(kind, items, title, id) {
    var n = $(id || 'hbNotes'); n.className = 'hb-notes ' + kind; n.innerHTML = '';
    var h = document.createElement('strong'); h.textContent = title; n.appendChild(h);
    if (items && items.length) { var ul = document.createElement('ul'); items.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ul.appendChild(li); }); n.appendChild(ul); }
  }
  function preview() {
    if (!hb || hb.busy) return;
    var value = $('hbCode').value;
    if (!value.trim()) { showNotes('warn', [], 'Type or paste some HTML first.'); return; }
    hb.busy = true; $('hbPreview').disabled = true; $('hbInsert').disabled = true;
    var body = new URLSearchParams({ html: value, _csrf: csrf });
    fetch('/admin/html-check', { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
      .then(function (r) { return r.json().catch(function () { throw new Error(r.status === 403 ? 'Your login expired. Copy your text, refresh the page and log in again.' : 'The server sent an unexpected answer. Try again.'); }); })
      .then(function (j) {
        $('hbHtml').value = value; $('hbEmpty').hidden = true; $('hbForm').submit(); // the iframe shows the server-cleaned result
        if (!j.ok) { hb.ok = ''; hb.checkedFor = null; showNotes('warn', [], j.error || 'Could not check this HTML.'); return; }
        hb.ok = j.html; hb.checkedFor = value; $('hbInsert').disabled = false;
        if (j.removed && j.removed.length) showNotes('warn', j.removed, 'Shown below as it will appear. We changed your code to keep the page safe:');
        else showNotes('good', [], 'Looks good. Nothing was removed.');
      })
      .catch(function (e) { hb.ok = ''; showNotes('warn', [], e && e.message ? e.message : 'Could not reach the server. Check your connection and try again.'); })
      .then(function () { if (hb) { hb.busy = false; } $('hbPreview').disabled = false; });
  }
  function closeBlockDialog(force) {
    if (!hb) return;
    if (!force && $('hbCode').value !== hb.startCode && !confirm('Discard your changes to this HTML block?')) return false;
    $('hbDialog').close(); hb = null; return true;
  }
  function insertBlock() {
    if (!hb || !hb.ok || $('hbCode').value !== hb.checkedFor) { showNotes('warn', [], 'Click Preview first, so you insert exactly what you saw.'); $('hbInsert').disabled = true; return; }
    var html = hb.ok, idx = hb.index;
    if (hb.blot) { idx = quill.getIndex(hb.blot); quill.deleteText(idx, 1, 'user'); }
    quill.insertEmbed(idx, 'htmlblock', html, 'user');
    quill.setSelection(idx + 1, 0, 'silent');
    dirty = true; closeBlockDialog(true);
  }
  if (hasDialog) {
    $('hbPreview').addEventListener('click', preview);
    $('hbInsert').addEventListener('click', insertBlock);
    $('hbCancel').addEventListener('click', function () { closeBlockDialog(false); });
    $('hbClose').addEventListener('click', function () { closeBlockDialog(false); });
    $('hbDialog').addEventListener('cancel', function (e) { e.preventDefault(); closeBlockDialog(false); }); // Esc key
    $('hbCode').addEventListener('input', function () { size(); if (hb && hb.checkedFor !== null && $('hbCode').value !== hb.checkedFor) { $('hbInsert').disabled = true; } });
    $('hbCode').addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); preview(); } });
    Array.prototype.forEach.call($('hbDialog').querySelectorAll('.hb-seg button'), function (b) { b.addEventListener('click', function () { setWidth(b.getAttribute('data-w')); }); });
    $('hbTpl').addEventListener('change', function () {
      var opt = this.options[this.selectedIndex], html = opt && opt.getAttribute('data-html');
      if (!html) return;
      if ($('hbCode').value.trim() && !confirm('Replace the code in the box with this template?')) { this.value = ''; return; }
      $('hbCode').value = html; size(); $('hbInsert').disabled = true; this.value = ''; preview();
    });
    $('hbImg').addEventListener('click', function () { $('hbImgFile').click(); });
    $('hbImgFile').addEventListener('change', function () {
      var f = this.files[0], input = this; if (!f) return;
      var alt = prompt('Describe this image in a few words (helps SEO and screen readers):', '') || '';
      upload(f).then(function (j) {
        var tag = '<img src="' + j.src + '" alt="' + alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') + '" style="max-width:100%;border-radius:10px">';
        var c = $('hbCode'), s = c.selectionStart || 0, e = c.selectionEnd || 0;
        c.value = c.value.slice(0, s) + tag + c.value.slice(e); size(); c.focus();
      }).catch(function (e) { alert(e.message); }).then(function () { input.value = ''; });
    });
    // Edit / remove buttons on a block card inside the editor.
    quill.root.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-hb]'); if (!btn) return;
      var card = btn.closest('.hb-card'), blot = card && Quill.find(card); if (!blot) return;
      if (btn.getAttribute('data-hb') === 'remove') { if (confirm('Remove this HTML block from the article?')) { quill.deleteText(quill.getIndex(blot), 1, 'user'); } }
      else openBlockDialog(blot);
    });
  }

  // ---- HTML code mode: the whole article as HTML with inline CSS, code on the left, sandboxed preview on the right ----
  var fullBusy = false;
  function fullSize() {
    var n = new Blob([fullCode.value]).size, el = $('fullSize');
    el.textContent = (n / 1024).toFixed(1) + ' / 100 KB'; el.className = n > 102400 ? 'over' : '';
  }
  function fullPreview() {
    if (fullBusy) return;
    var value = fullCode.value;
    if (!value.trim()) { showNotes('warn', [], 'Paste or write some HTML first.', 'fullNotes'); return; }
    fullBusy = true; $('fullPreview').disabled = true;
    var body = new URLSearchParams({ html: value, mode: 'full', _csrf: csrf });
    fetch('/admin/html-check', { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
      .then(function (r) { return r.json().catch(function () { throw new Error(r.status === 403 ? 'Your login expired. Copy your code, refresh the page and log in again.' : 'The server sent an unexpected answer. Try again.'); }); })
      .then(function (j) {
        $('fullHtml').value = value; $('fullEmpty').hidden = true; $('fullForm').submit();
        if (!j.ok) { showNotes('warn', [], j.error || 'Could not check this HTML.', 'fullNotes'); return; }
        if (j.removed && j.removed.length) showNotes('warn', j.removed, 'Shown on the right as it will appear. We changed your code to keep the page safe and the layout intact:', 'fullNotes');
        else showNotes('good', [], 'Looks good. Nothing was removed.', 'fullNotes');
      })
      .catch(function (e) { showNotes('warn', [], e && e.message ? e.message : 'Could not reach the server. Check your connection and try again.', 'fullNotes'); })
      .then(function () { fullBusy = false; $('fullPreview').disabled = false; });
  }
  function visualToCode() {
    var hasImg = quill.root.querySelector('img, .hb-card');
    var html = (quill.getText().trim() === '' && !hasImg) ? '' : quill.getSemanticHTML();
    return html.replace(/<!--hb-->([\s\S]*?)<!--\/hb-->/g, '$1').replace(/&nbsp;/g, ' '); // blocks become plain parts of the article
  }
  function setMode(next) {
    if (next === mode) return;
    if (next === 'html') {
      fullCode.value = visualToCode();
    } else {
      if (fullCode.value.trim() && !confirm('Switch to the visual editor? It cannot hold custom CSS (styled tables, coloured boxes), so that styling is lost. Text, headings, lists, links and images are kept.')) return;
      quill.setContents(quill.clipboard.convert({ html: fullCode.value }), 'silent');
    }
    mode = next; modeInput.value = next; dirty = true;
    $('visualWrap').hidden = next !== 'visual'; $('htmlWrap').hidden = next !== 'html';
    $('modeVisual').setAttribute('aria-pressed', String(next === 'visual')); $('modeHtml').setAttribute('aria-pressed', String(next === 'html'));
    if (next === 'html') { fullSize(); if (fullCode.value.trim()) fullPreview(); }
  }
  $('modeVisual').addEventListener('click', function () { setMode('visual'); });
  $('modeHtml').addEventListener('click', function () { setMode('html'); });
  $('fullPreview').addEventListener('click', fullPreview);
  fullCode.addEventListener('input', fullSize);
  fullCode.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); fullPreview(); } });
  Array.prototype.forEach.call($('fullSeg').querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () {
      $('fullFrameWrap').classList.toggle('mobile', b.getAttribute('data-w') === 'mobile');
      Array.prototype.forEach.call($('fullSeg').querySelectorAll('button'), function (o) { o.setAttribute('aria-pressed', String(o === b)); });
    });
  });
  if (mode === 'html') { fullCode.value = initial; fullSize(); if (initial.trim()) fullPreview(); }

  // ---- Slug ----
  var title = $('title'), slug = $('slug'), hint = $('slugHint').querySelector('b');
  var slugTouched = !!slug.value;
  slug.addEventListener('input', function () { slugTouched = true; hint.textContent = slugify(slug.value) || 'your-title'; serp(); });
  title.addEventListener('input', function () { if (!slugTouched) { slug.value = slugify(title.value); hint.textContent = slug.value || 'your-title'; } serp(); });

  // ---- Counters + search-result preview ----
  var ex = $('excerpt'), st = $('seoTitle'), sd = $('seoDesc');
  function count(el, out, ideal) { var n = el.value.length; out.textContent = n + ' / ' + ideal; out.className = 'count' + (n > ideal ? ' over' : ''); }
  function serp() {
    count(ex, $('exCount'), 160); count(st, $('stCount'), 60); count(sd, $('sdCount'), 160);
    $('serpTitle').textContent = (st.value || title.value || 'Post title') + ' | Maalbecho';
    $('serpDesc').textContent = (sd.value || ex.value || 'Short summary appears here.').slice(0, 160);
    $('serpSlug').textContent = slugify(slug.value) || slugify(title.value) || 'your-title';
  }
  [ex, st, sd].forEach(function (el) { el.addEventListener('input', serp); });
  serp();

  // ---- Cover image ----
  var coverPath = $('coverPath'), coverBox = $('coverBox'), coverImg = $('coverImg'), coverFile = $('coverFile');
  coverFile.addEventListener('change', function () {
    var f = coverFile.files[0]; if (!f) return;
    upload(f).then(function (j) { coverPath.value = j.src; coverImg.src = j.src; coverBox.hidden = false; dirty = true; })
      .catch(function (e) { alert(e.message); }).then(function () { coverFile.value = ''; });
  });
  $('coverRemove').addEventListener('click', function () { coverPath.value = ''; coverBox.hidden = true; dirty = true; });

  // ---- Submit ----
  form.addEventListener('submit', function () {
    dirty = false;
    if (mode === 'html') { $('bodyHtml').value = fullCode.value; return; } // whole article as code: the server sanitises it
    var hasImg = quill.root.querySelector('img, .hb-card');
    $('bodyHtml').value = (quill.getText().trim() === '' && !hasImg) ? '' : quill.getSemanticHTML();
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
