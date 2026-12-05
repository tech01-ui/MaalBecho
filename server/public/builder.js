// Page builder: add, fill in, drag and reorder article sections with buttons and forms (no code).
// State is a list of { type, data }. The server (build/lib/sections.mjs) validates and turns it into the final HTML.
(function () {
  'use strict';
  var wrap = document.getElementById('builderWrap'), schemaEl = document.getElementById('sectionSchema');
  if (!wrap || !schemaEl || !window.MBAdmin) return;
  var TYPES = JSON.parse(schemaEl.textContent), BY = {};
  TYPES.forEach(function (t) { BY[t.id] = t; });
  var items = []; try { items = JSON.parse(document.getElementById('sectionsInit').textContent) || []; } catch (e) { items = []; }
  var list = document.getElementById('bldList'), pal = document.getElementById('bldPal'), note = document.getElementById('bldNote');
  var uid = 0, drag = null;

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function changed() { window.MBAdmin.markDirty(); checkSoon(); }
  var timer = null;
  function checkSoon() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      var b = new URLSearchParams({ body_json: JSON.stringify(api.get()), _csrf: window.MBAdmin.csrf });
      fetch('/admin/sections-check', { method: 'POST', body: b, credentials: 'same-origin' }).then(function (r) { return r.json(); })
        .then(function (j) { var m = (j.errors || []).concat(j.notes || []); note.textContent = m.join(' '); note.hidden = !m.length; }).catch(function () {});
    }, 700);
  }

  // ---------- field editors ----------
  function label(text, control, help) {
    var l = el('label', 'bld-f'); l.appendChild(el('span', 'bld-l', text)); l.appendChild(control);
    if (help) l.appendChild(el('small', 'muted', help)); return l;
  }
  function input(obj, f, tag) {
    var c = el(tag || 'input'); if (!tag) c.type = f.k === 'link' ? 'text' : 'text';
    if (f.max) c.maxLength = f.max; if (f.rows) c.rows = f.rows;
    if (f.k === 'link') c.placeholder = 'https://… or /page/'; if (f.k === 'video') c.placeholder = 'https://www.youtube.com/watch?v=…';
    c.value = obj[f.name] || '';
    c.addEventListener('input', function () { obj[f.name] = c.value; changed(); });
    return c;
  }
  function selectEl(obj, f) {
    var c = el('select');
    f.options.forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; c.appendChild(op); });
    c.value = obj[f.name] || f.options[0][0];
    c.addEventListener('change', function () { obj[f.name] = c.value; changed(); });
    return c;
  }
  function richEl(obj, f) {
    var box = el('div', 'bld-rich'), bar = el('div', 'bld-rbar'), ed = el('div', 'bld-redit');
    ed.contentEditable = 'true'; ed.setAttribute('role', 'textbox'); ed.setAttribute('aria-multiline', 'true');
    ed.innerHTML = obj[f.name] || ''; // the value is our own sanitised-on-save HTML, edited by the same signed-in writer
    [['B', 'bold', 'Bold'], ['I', 'italic', 'Italic'], ['H2', 'h2', 'Big heading'], ['H3', 'h3', 'Small heading'], ['¶', 'p', 'Normal text'], ['• List', 'ul', 'Bullet list'], ['1. List', 'ol', 'Numbered list'], ['Link', 'link', 'Add a link'], ['Clear', 'clear', 'Remove formatting']].forEach(function (b) {
      var btn = el('button', null, b[0]); btn.type = 'button'; btn.title = b[2];
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () {
        ed.focus();
        if (b[1] === 'bold' || b[1] === 'italic') document.execCommand(b[1]);
        else if (b[1] === 'ul') document.execCommand('insertUnorderedList');
        else if (b[1] === 'ol') document.execCommand('insertOrderedList');
        else if (b[1] === 'clear') document.execCommand('removeFormat');
        else if (b[1] === 'link') { var u = prompt('Link address (https://… or /page/):'); if (u && /^(https?:\/\/|\/|mailto:)/i.test(u.trim())) document.execCommand('createLink', false, u.trim()); }
        else document.execCommand('formatBlock', false, b[1]);
        sync();
      });
      bar.appendChild(btn);
    });
    function sync() { obj[f.name] = ed.innerHTML.replace(/&nbsp;/g, ' ').slice(0, f.max || 30000); changed(); }
    ed.addEventListener('input', sync);
    ed.addEventListener('paste', function (e) { // paste as plain text so no foreign styling comes in
      e.preventDefault(); var t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t);
    });
    box.appendChild(bar); box.appendChild(ed); return box;
  }
  function imageEl(obj, f) {
    var box = el('div', 'bld-img'), prev = el('img'), pick = el('button', 'btn ghost', obj[f.name] ? 'Change picture' : 'Choose a picture'), file = el('input'), msg = el('small', 'muted');
    file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp,image/gif'; file.hidden = true; pick.type = 'button';
    prev.alt = ''; prev.hidden = !obj[f.name]; prev.src = obj[f.name] || '';
    pick.addEventListener('click', function () { file.click(); });
    file.addEventListener('change', function () {
      var fl = file.files[0]; if (!fl) return; msg.textContent = 'Uploading…'; pick.disabled = true;
      window.MBAdmin.upload(fl).then(function (j) { obj[f.name] = j.src; prev.src = j.src; prev.hidden = false; pick.textContent = 'Change picture'; msg.textContent = ''; changed(); })
        .catch(function (e) { msg.textContent = e.message || 'Upload failed.'; }).then(function () { pick.disabled = false; file.value = ''; });
    });
    var alt = el('input'); alt.maxLength = 160; alt.placeholder = 'Describe the picture in a few words'; alt.value = obj[f.altName] || '';
    alt.addEventListener('input', function () { obj[f.altName] = alt.value; changed(); });
    box.appendChild(prev); var row = el('div', 'bld-row'); row.appendChild(pick); row.appendChild(msg); box.appendChild(row); box.appendChild(file);
    box.appendChild(label('Picture description (for Google and screen readers)', alt)); return box;
  }
  function gridEl(obj, f) {
    var box = el('div', 'bld-grid'), tbl = el('table'), tools = el('div', 'bld-row');
    if (!Array.isArray(obj[f.name]) || !obj[f.name].length) obj[f.name] = [['', ''], ['', '']];
    function draw() {
      var rows = obj[f.name]; tbl.textContent = '';
      rows.forEach(function (r, ri) {
        var tr = el('tr');
        r.forEach(function (c, ci) {
          var td = el(ri ? 'td' : 'th'), i = el('input'); i.value = c; i.maxLength = 300; i.setAttribute('aria-label', (ri ? 'Row ' + ri : 'Heading') + ', column ' + (ci + 1));
          i.addEventListener('input', function () { rows[ri][ci] = i.value; changed(); }); td.appendChild(i); tr.appendChild(td);
        });
        tbl.appendChild(tr);
      });
    }
    function btn(text, fn) { var b = el('button', 'btn ghost sm', text); b.type = 'button'; b.addEventListener('click', function () { fn(); draw(); changed(); }); tools.appendChild(b); }
    btn('+ Row', function () { var r = obj[f.name]; if (r.length < f.maxRows) r.push(r[0].map(function () { return ''; })); });
    btn('− Row', function () { var r = obj[f.name]; if (r.length > 2) r.pop(); });
    btn('+ Column', function () { var r = obj[f.name]; if (r[0].length < f.maxCols) r.forEach(function (x) { x.push(''); }); });
    btn('− Column', function () { var r = obj[f.name]; if (r[0].length > 1) r.forEach(function (x) { x.pop(); }); });
    draw(); box.appendChild(el('div', 'bld-scroll')).appendChild(tbl); box.appendChild(tools); return box;
  }
  function listEl(obj, f) {
    var box = el('div', 'bld-list-f'), rows = el('div'), add = el('button', 'btn ghost sm', '+ Add ' + f.itemLabel.toLowerCase());
    add.type = 'button'; if (!Array.isArray(obj[f.name])) obj[f.name] = [];
    function draw() {
      rows.textContent = ''; var arr = obj[f.name];
      arr.forEach(function (it, i) {
        var card = el('div', 'bld-item'), head = el('div', 'bld-ihead'); head.appendChild(el('b', null, f.itemLabel + ' ' + (i + 1)));
        function mini(t, title, fn, off) { var b = el('button', 'bld-mini', t); b.type = 'button'; b.title = title; b.disabled = !!off; b.addEventListener('click', function () { fn(); draw(); changed(); }); head.appendChild(b); }
        mini('↑', 'Move up', function () { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); }, i === 0);
        mini('↓', 'Move down', function () { arr.splice(i + 1, 0, arr.splice(i, 1)[0]); }, i === arr.length - 1);
        mini('✕', 'Remove', function () { arr.splice(i, 1); }, arr.length <= (f.min || 0));
        card.appendChild(head);
        f.fields.forEach(function (sf) { card.appendChild(label(sf.label, input(it, sf, sf.k === 'textarea' ? 'textarea' : null))); });
        rows.appendChild(card);
      });
      add.disabled = arr.length >= f.max;
    }
    add.addEventListener('click', function () { obj[f.name].push(copy(f.sampleItem)); draw(); changed(); });
    box.appendChild(rows); box.appendChild(add); draw(); return box;
  }
  function field(obj, f) {
    switch (f.k) {
      case 'text': case 'link': case 'video': return label(f.label, input(obj, f), f.help);
      case 'textarea': return label(f.label, input(obj, f, 'textarea'), f.help);
      case 'select': return label(f.label, selectEl(obj, f));
      case 'rich': { var w = el('div', 'bld-f'); w.appendChild(el('span', 'bld-l', f.label)); w.appendChild(richEl(obj, f)); return w; }
      case 'image': return imageEl(obj, f);
      case 'grid': { var g = el('div', 'bld-f'); g.appendChild(el('span', 'bld-l', f.label)); g.appendChild(gridEl(obj, f)); return g; }
      case 'list': { var l = el('div', 'bld-f'); l.appendChild(el('span', 'bld-l', f.label)); l.appendChild(listEl(obj, f)); return l; }
      case 'code': { var t = input(obj, f, 'textarea'); t.className = 'bld-code'; t.spellcheck = false; t.rows = 10; t.placeholder = 'HTML with inline style="…". No scripts.'; return label(f.label, t, 'The server removes anything unsafe, so it never breaks the page.'); }
    }
    return el('span');
  }

  // ---------- cards ----------
  function summary(s) {
    var d = s.data, v = d.heading || d.title || d.label || d.caption || d.text || d.author || d.url || (d.items && d.items[0] && (d.items[0].q || d.items[0].title || d.items[0].number)) || '';
    if (!v && d.html) v = d.html.replace(/<[^>]+>/g, ' ');
    if (!v && d.code) v = d.code.replace(/<[^>]+>/g, ' ');
    return String(v).replace(/\s+/g, ' ').trim().slice(0, 70);
  }
  var open = {};
  function card(s, i) {
    var t = BY[s.type]; s.id = s.id || ++uid;
    var c = el('div', 'bld-card'); c.setAttribute('data-id', s.id); c.draggable = false;
    var head = el('div', 'bld-head'), grip = el('span', 'bld-grip', '⠿'); grip.title = 'Drag to move'; grip.setAttribute('aria-hidden', 'true');
    grip.addEventListener('mousedown', function () { c.draggable = true; }); grip.addEventListener('touchstart', function () {}, { passive: true });
    c.addEventListener('dragend', function () { c.draggable = false; c.classList.remove('dragging'); clearMarks(); drag = null; });
    c.addEventListener('dragstart', function (e) { drag = { from: i }; c.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', 'section'); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} });
    head.appendChild(grip); head.appendChild(el('span', 'bld-ic', t.icon)); head.appendChild(el('b', 'bld-t', t.label)); head.appendChild(el('span', 'bld-sum', summary(s)));
    function mini(txt, title, fn, off) { var b = el('button', 'bld-mini', txt); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.disabled = !!off; b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); head.appendChild(b); }
    mini('↑', 'Move section up', function () { move(i, i - 1); }, i === 0);
    mini('↓', 'Move section down', function () { move(i, i + 1); }, i === items.length - 1);
    mini('⧉', 'Duplicate section', function () { var n = copy(s); n.id = ++uid; items.splice(i + 1, 0, n); open[n.id] = true; draw(); changed(); });
    mini('✕', 'Delete section', function () { if (confirm('Delete this ' + t.label.toLowerCase() + ' section?')) { items.splice(i, 1); draw(); changed(); } });
    var body = el('div', 'bld-body'); body.hidden = !open[s.id];
    head.addEventListener('click', function () { open[s.id] = body.hidden; body.hidden = !body.hidden; });
    if (!t.fields.length) body.appendChild(el('p', 'muted', 'This is just a thin line. Nothing to fill in.'));
    t.fields.forEach(function (f) { body.appendChild(field(s.data, f)); });
    c.appendChild(head); c.appendChild(body);
    c.addEventListener('dragover', function (e) { if (!drag) return; e.preventDefault(); var r = c.getBoundingClientRect(); markAt(c, e.clientY < r.top + r.height / 2 ? 'before' : 'after'); });
    c.addEventListener('drop', function (e) { if (!drag) return; e.preventDefault(); var r = c.getBoundingClientRect(), idx = e.clientY < r.top + r.height / 2 ? i : i + 1; dropAt(idx); });
    return c;
  }
  function clearMarks() { Array.prototype.forEach.call(list.querySelectorAll('.mark-before,.mark-after'), function (n) { n.classList.remove('mark-before', 'mark-after'); }); list.classList.remove('over'); }
  function markAt(c, where) { clearMarks(); c.classList.add('mark-' + where); }
  function move(from, to) { if (to < 0 || to >= items.length) return; items.splice(to, 0, items.splice(from, 1)[0]); draw(); changed(); }
  function dropAt(idx) {
    if (!drag) return;
    if (drag.type) { addAt(drag.type, idx); }
    else { var from = drag.from; if (from < idx) idx--; if (from !== idx) { items.splice(idx, 0, items.splice(from, 1)[0]); draw(); changed(); } }
    clearMarks(); drag = null;
  }
  function addAt(type, idx) {
    var t = BY[type]; if (!t) return;
    if (items.length >= 60) return alert('An article can have at most 60 sections.');
    var s = { id: ++uid, type: type, data: copy(t.sample) }; items.splice(idx == null ? items.length : idx, 0, s); open[s.id] = true; draw(); changed();
    var n = list.querySelector('[data-id="' + s.id + '"]'); if (n) n.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  list.addEventListener('dragover', function (e) { if (!drag) return; e.preventDefault(); if (!items.length || e.target === list) list.classList.add('over'); });
  list.addEventListener('drop', function (e) { if (drag && (e.target === list || !items.length)) { e.preventDefault(); dropAt(items.length); } });

  function starter() {
    ['text', 'image', 'text', 'faq', 'cta'].forEach(function (t) { addAt(t); });
    items[0].data.html = '<p>Start with a short introduction that tells the reader what they will learn.</p>';
    items[2].data.html = '<h2>Your first heading</h2><p>Write the main part of your article here.</p>';
    open = {}; draw(); changed();
  }
  function draw() {
    list.textContent = '';
    if (!items.length) {
      var e = el('div', 'bld-empty'); e.appendChild(el('p', null, 'Your page is empty. Click a section on the left (or drag it here) to add it.'));
      var b = el('button', 'btn', 'Start with an example layout'); b.type = 'button'; b.addEventListener('click', starter); e.appendChild(b); list.appendChild(e); return;
    }
    items.forEach(function (s, i) { list.appendChild(card(s, i)); });
  }

  // ---------- palette ----------
  pal.appendChild(el('h3', null, 'Add a section'));
  pal.appendChild(el('p', 'muted', 'Click, or drag into the page.'));
  TYPES.forEach(function (t) {
    var b = el('button', 'bld-pbtn'); b.type = 'button'; b.draggable = true; b.title = t.desc;
    b.appendChild(el('span', 'bld-ic', t.icon)); var tx = el('span'); tx.appendChild(el('b', null, t.label)); tx.appendChild(el('small', null, t.desc)); b.appendChild(tx);
    b.addEventListener('click', function () { addAt(t.id); });
    b.addEventListener('dragstart', function (e) { drag = { type: t.id }; try { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'copy'; } catch (x) {} });
    b.addEventListener('dragend', function () { clearMarks(); drag = null; });
    pal.appendChild(b);
  });

  var api = {
    get: function () { return items.map(function (s) { return { type: s.type, data: s.data }; }); },
    addCustom: function (html, isRich) { // used when switching from the visual editor / HTML code
      var s = { id: ++uid, type: isRich ? 'text' : 'html', data: copy(BY[isRich ? 'text' : 'html'].sample) };
      if (isRich) s.data.html = html; else s.data.code = html;
      items.unshift(s); open[s.id] = false; draw(); changed();
    },
  };
  window.MBBuilder = api;
  note.hidden = true; draw();
})();
