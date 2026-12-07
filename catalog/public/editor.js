// Digital Catalog editor (full screen): side panel (Sections / Design / Details) + big live preview.
// The preview is a sandboxed frame that we talk to with postMessage: changes show at once without reloading it, and a click on
// text or a picture in the preview edits that value. Everything is autosaved (with a revision check) and can be undone.
(function () {
  'use strict';
  var root = document.getElementById('editor');
  if (!root) return;
  var BASE = '/tools/catalog';
  var csrf = root.getAttribute('data-csrf'), rev = Number(root.getAttribute('data-rev'));
  var schema = JSON.parse(document.getElementById('edSchema').textContent);
  var page = JSON.parse(document.getElementById('edPage').textContent);
  var TYPES = {}; schema.sections.forEach(function (t) { TYPES[t.id] = t; });
  var I = window.MBImg;
  var left = document.getElementById('edLeft'), stateEl = document.getElementById('saveState');
  var frame = document.getElementById('pvFrame'), stage = document.getElementById('pvStage'), wrap = document.getElementById('pvWrap');
  var tab = 'sections';
  var open = { brand: !page.brand.logo, contact: false, seo: false };
  page.sections.forEach(function (s, i) { open['s:' + s.type] = i < 1; });
  var listNotes = {};

  // ---------------------------------------------------------------- helpers
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function newId() { var a = new Uint8Array(5); (window.crypto || window.msCrypto).getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function btn(text, title, onClick, cls) { var b = el('button', cls || 'mini', text); b.type = 'button'; if (title) { b.title = title; b.setAttribute('aria-label', title); } b.addEventListener('click', onClick); return b; }
  var CHECK = {
    phone: function (v) { var d = v.replace(/[^\d]/g, ''); return !v || (d.length >= 8 && d.length <= 15) ? '' : 'This does not look like a phone number.'; },
    email: function (v) { return !v || /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v.trim()) ? '' : 'This does not look like an email address.'; },
    url: function (v) { return !v || /^https?:\/\/\S{3,}$/i.test(v.trim()) ? '' : 'Paste the full link, starting with https://'; },
  };
  function esc(s) { return String(s).replace(/"/g, ''); }

  // Find the value behind a path like "sections.2.data.items.1.name" or "contact.phone".
  function resolve(path) {
    var t = String(path).split('.'), obj, fields, i;
    if (t[0] === 'sections') { var s = page.sections[Number(t[1])]; if (!s) return null; obj = s.data; fields = TYPES[s.type].fields; i = 3; }
    else { var g = schema.groups.filter(function (x) { return x.id === t[0]; })[0]; if (!g || !page[t[0]]) return null; obj = page[t[0]]; fields = g.fields; i = 1; }
    while (i < t.length - 1) {
      var lf = fields.filter(function (f) { return f.k === 'list' && f.name === t[i]; })[0];
      if (!lf || !obj[lf.name]) return null;
      obj = obj[lf.name][Number(t[i + 1])]; if (!obj) return null;
      fields = lf.fields; i += 2;
    }
    var f = fields.filter(function (x) { return x.name === t[i]; })[0];
    return f ? { obj: obj, f: f, name: f.name } : null;
  }

  // ---------------------------------------------------------------- history (undo / redo)
  var undo = [], redo = [], burst = null;
  function snapshot() {
    if (!burst) { undo.push(JSON.stringify(page)); if (undo.length > 100) undo.shift(); redo = []; }
    clearTimeout(burst); burst = setTimeout(function () { burst = null; }, 800);
    updateUndo();
  }
  function updateUndo() { document.getElementById('undoBtn').disabled = !undo.length; document.getElementById('redoBtn').disabled = !redo.length; }
  function restore(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(page)); page = JSON.parse(from.pop()); burst = null;
    render(); dirty(); syncLook(); refreshSoon(150); updateUndo();
  }
  document.getElementById('undoBtn').addEventListener('click', function () { restore(undo, redo); });
  document.getElementById('redoBtn').addEventListener('click', function () { restore(redo, undo); });
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;   // typing boxes keep their own undo
    var k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); restore(undo, redo); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); restore(redo, undo); }
  });

  // ---------------------------------------------------------------- saving
  var isDirty = false, saving = null, saveTimer = null, savedAt = 0, conflict = false;
  function setState(t, cls) { stateEl.textContent = t; stateEl.className = 'save-state' + (cls ? ' ' + cls : ''); }
  function dirty() {
    isDirty = true; setState('Saving…');
    clearTimeout(saveTimer); saveTimer = setTimeout(save, 1200);
    if (root.getAttribute('data-unlive') !== '1') { root.setAttribute('data-unlive', '1'); chip(); }
  }
  function save() {
    if (conflict) return Promise.resolve(false);
    if (saving) return saving.then(function () { return isDirty ? save() : true; });
    if (!isDirty) return Promise.resolve(true);
    isDirty = false;
    var sent = JSON.stringify({ rev: rev, page: page });
    saving = fetch(BASE + '/app/page', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: sent })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, j: j }; }, function () { return { status: r.status, j: {} }; }); })
      .then(function (res) {
        saving = null;
        if (res.status === 409) {
          conflict = true;
          setState('This page was changed in another window. ', 'err');
          stateEl.appendChild(btn('Reload', 'Reload the editor', function () { isDirty = false; location.reload(); }, 'btn sm'));
          return false;
        }
        if (res.status !== 200 || !res.j.ok) { isDirty = true; setState(res.j.error || 'Not saved. Retrying…', 'err'); clearTimeout(saveTimer); saveTimer = setTimeout(save, 5000); return false; }
        rev = res.j.rev; document.getElementById('deployRev').value = rev;
        savedAt = Date.now(); if (!isDirty) setState('Saved just now', 'ok');
        if (res.j.check) showCheck(res.j.check);
        if (res.j.errors && res.j.errors.length) setState(res.j.errors.join(' '), 'err');
        return isDirty ? save() : true;
      })
      .catch(function () { saving = null; isDirty = true; setState('No connection. Not saved yet. Retrying…', 'err'); clearTimeout(saveTimer); saveTimer = setTimeout(save, 5000); return false; });
    return saving;
  }
  setInterval(function () {
    if (!isDirty && !saving && savedAt && !conflict) {
      var m = Math.round((Date.now() - savedAt) / 60000);
      setState(m < 1 ? 'Saved just now' : 'Saved ' + m + ' min ago', 'ok');
    }
  }, 30000);
  window.addEventListener('beforeunload', function (e) { if ((isDirty || saving) && !conflict) { e.preventDefault(); e.returnValue = ''; } });

  // "Live" status chip: tells people whether buyers can see their latest changes.
  function chip() {
    var c = document.getElementById('liveChip'), st = root.getAttribute('data-status'), un = root.getAttribute('data-unlive') === '1';
    if (st === 'stopped') { c.textContent = 'Stopped by Maalbecho'; c.className = 'fe-chip stopped'; }
    else if (st === 'live' && !un) { c.textContent = 'Live · up to date'; c.className = 'fe-chip live'; }
    else if (st === 'live') { c.textContent = 'Changes not live yet. Press Deploy.'; c.className = 'fe-chip changes'; }
    else { c.textContent = 'Not live yet'; c.className = 'fe-chip'; }
  }
  function showCheck(c) {
    var box = document.getElementById('edCheck');
    box.querySelector('.meter span').style.width = c.percent + '%';
    var ok = 0; c.items.forEach(function (i) { var li = box.querySelector('[data-key="' + i.key + '"]'); if (li) li.classList.toggle('ok', i.ok); if (i.ok) ok++; });
    box.querySelector('.ck-count').textContent = ok + ' of ' + c.items.length;
    box.classList.toggle('ready', c.ready);
    document.getElementById('deployBtn').disabled = !c.ready || root.getAttribute('data-stopped') === '1';
  }
  var deployForm = document.getElementById('deployForm');
  deployForm.addEventListener('submit', function (e) {
    if (!isDirty && !saving) return;
    e.preventDefault();
    clearTimeout(saveTimer);
    setState('Saving before deploy…');
    save().then(function (ok) { if (ok) { isDirty = false; deployForm.submit(); } });
  });
  // "Back to live version" throws the draft away anyway, so do not warn about unsaved changes for it.
  document.addEventListener('submit', function (e) { if (/\/app\/revert$/.test(e.target.getAttribute('action') || '')) { isDirty = false; clearTimeout(saveTimer); } }, true);

  // ---------------------------------------------------------------- top bar menus
  document.addEventListener('click', function (e) {
    document.querySelectorAll('.fe-menu[open]').forEach(function (d) { if (!d.contains(e.target)) d.open = false; });
    if (!e.target.closest('#imgMenu')) hideImgMenu();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { document.querySelectorAll('.fe-menu[open]').forEach(function (d) { d.open = false; }); hideImgMenu(); } });
  document.getElementById('pvFormTab').addEventListener('submit', function () { document.getElementById('pvPageTab').value = JSON.stringify(page); document.querySelectorAll('.fe-menu[open]').forEach(function (d) { d.open = false; }); });

  // ---------------------------------------------------------------- preview frame
  var ready = false, seq = 0, refreshTimer = null, dev = 'desktop';
  function toFrame(m) { if (ready && frame.contentWindow) { m.mb = 1; frame.contentWindow.postMessage(m, '*'); } }
  // The preview HTML comes from the server (it is cleaned there). The first view is put into the frame with srcdoc; later
  // changes are sent into the running frame so it never reloads and keeps its scroll position.
  function fetchPreview() {
    return fetch(BASE + '/app/preview', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ page: page }) })
      .then(function (r) { if (!r.ok) throw new Error('preview'); return r.text(); });
  }
  function loadFrame() {
    ready = false; var my = ++seq;
    fetchPreview().then(function (html) { if (my === seq) frame.srcdoc = html; })
      .catch(function () { setTimeout(loadFrame, 4000); });
  }
  function refreshNow() {
    if (!ready) { loadFrame(); return; }
    var my = ++seq;
    fetchPreview().then(function (html) { if (my === seq) toFrame({ t: 'html', html: html }); })
      .catch(function () { /* the next change tries again */ });
  }
  function refreshSoon(ms) { clearTimeout(refreshTimer); refreshTimer = setTimeout(refreshNow, ms == null ? 700 : ms); }
  // The colour of the page: a preset, or the person's own hex when accent is "custom" (same rule as the server)
  function lum(hex) { var c = [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16) / 255; }).map(function (v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function accentInfo() {
    var hex = page.look.accent === 'custom' && /^#[0-9a-f]{6}$/.test(page.look.custom || '') ? page.look.custom : '';
    if (hex) { var l = lum(hex); return { hex: hex, custom: true, on: l > 0.35 ? '#12283d' : '#ffffff', dark: l < 0.12 }; }
    var a = schema.accents.filter(function (x) { return x[0] === page.look.accent; })[0] || schema.accents[0];
    return { hex: a[2], custom: false, dark: a[0] === 'navy' };
  }
  function syncLook() { var a = accentInfo(); toFrame({ t: 'look', theme: page.look.theme, accent: page.look.accent, custom: a.custom, color: a.hex, on: a.on || '', dark: a.dark }); }

  // device size: the frame has the real width of the device and is scaled down to fit, so it looks like the real page
  var SIZES = { mobile: [390, 844], tablet: [820, 1100], desktop: [1280, 0] };
  function fit() {
    var sw = stage.clientWidth - 36, sh = stage.clientHeight - 36 - (dev === 'mobile' ? 24 : 0);
    if (sw < 50 || sh < 50) return;
    var W = SIZES[dev][0], scale = Math.min(1, sw / W), H = SIZES[dev][1] ? Math.min(SIZES[dev][1], sh / scale) : sh / scale;
    frame.style.width = W + 'px'; frame.style.height = Math.round(H) + 'px'; frame.style.transform = 'scale(' + scale + ')';
    wrap.style.width = Math.round(W * scale) + 'px'; wrap.style.height = Math.round(H * scale) + 'px';
    wrap.className = 'pv-dev ' + dev;
  }
  function setDevice(d, remember) {
    dev = d; if (remember) { try { localStorage.setItem('mb_dev', d); } catch (x) { /* private mode */ } }
    document.querySelectorAll('#devSeg [data-w]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-w') === d ? 'true' : 'false'); });
    fit();
  }
  document.querySelectorAll('#devSeg [data-w]').forEach(function (b) { b.addEventListener('click', function () { setDevice(b.getAttribute('data-w'), true); }); });
  if (window.ResizeObserver) new ResizeObserver(fit).observe(stage); else window.addEventListener('resize', fit);
  document.getElementById('foldBtn').addEventListener('click', function () { root.classList.toggle('folded'); setTimeout(fit, 0); });
  document.querySelectorAll('#viewSeg [data-v]').forEach(function (b) {
    b.addEventListener('click', function () {
      root.setAttribute('data-view', b.getAttribute('data-v'));
      document.querySelectorAll('#viewSeg [data-v]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      setTimeout(fit, 0);
    });
  });

  // ---------------------------------------------------------------- pictures
  function uploadFile(file) {
    return I.shrink(file).then(function (f) {
      if (f.size > I.MAX_BYTES) throw new Error(file.name + ' is over 10 MB.');
      var fd = new FormData(); fd.append('image', f, f.name);
      return fetch(BASE + '/app/upload', { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf }, body: fd })
        .then(function (r) { return r.json().catch(function () { return { error: 'Upload failed.' }; }); })
        .then(function (j) { if (j.error) throw new Error(j.error); return j.src; });
    });
  }
  function imageField(obj, f, path) {
    var box = el('div', 'imgf'), pic = el('div', 'imgf-pic'), tools = el('div', 'imgf-tools'), note = el('small', 'imgf-note');
    box.setAttribute('data-path', path);
    var file = el('input'); file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp,image/gif'; file.hidden = true;
    function draw() {
      pic.innerHTML = '';
      if (obj[f.name]) { var im = el('img'); im.src = obj[f.name]; im.alt = ''; pic.appendChild(im); } else pic.appendChild(el('span', null, 'No picture'));
      rm.hidden = !obj[f.name]; alt.hidden = !obj[f.name];
    }
    var pick = btn(obj[f.name] ? 'Change picture' : 'Upload picture', null, function () { file.click(); }, 'btn ghost sm');
    var rm = btn('Remove', null, function () { snapshot(); obj[f.name] = ''; obj[f.altName] = ''; draw(); dirty(); refreshSoon(150); }, 'linklike danger');
    var alt = el('input'); alt.type = 'text'; alt.placeholder = 'Describe the picture (helps Google)'; alt.maxLength = 140; alt.value = obj[f.altName] || '';
    alt.addEventListener('input', function () { obj[f.altName] = alt.value; snapshot(); dirty(); refreshSoon(); });
    file.addEventListener('change', function () {
      if (!file.files[0]) return;
      note.textContent = 'Uploading…'; pick.disabled = true;
      uploadFile(file.files[0]).then(function (src) { snapshot(); obj[f.name] = src; note.textContent = ''; pick.textContent = 'Change picture'; draw(); dirty(); refreshSoon(100); })
        .catch(function (e) { note.textContent = e.message; })
        .then(function () { pick.disabled = false; file.value = ''; });
    });
    tools.appendChild(pick); tools.appendChild(rm); tools.appendChild(file);
    box.appendChild(pic); box.appendChild(tools); box.appendChild(alt); box.appendChild(note);
    draw();
    return box;
  }

  // Replace / remove a picture straight from the preview
  var imgTarget = null, imgMenu = document.getElementById('imgMenu'), pickOne = document.getElementById('pickOne');
  function hideImgMenu() { imgMenu.hidden = true; imgTarget = null; }
  function showImgMenu(path, r) {
    var t = resolve(path); if (!t || t.f.k !== 'image') return;
    imgTarget = t;
    var fr = frame.getBoundingClientRect(), host = imgMenu.parentNode.getBoundingClientRect(), k = frame.offsetWidth ? fr.width / frame.offsetWidth : 1;
    var x = fr.left - host.left + (r.l + r.w / 2) * k - 150, y = fr.top - host.top + (r.t + Math.min(r.h, 160)) * k + 8;
    imgMenu.hidden = false;
    x = Math.max(8, Math.min(x, host.width - imgMenu.offsetWidth - 8)); y = Math.max(8, Math.min(y, host.height - imgMenu.offsetHeight - 8));
    imgMenu.style.left = x + 'px'; imgMenu.style.top = y + 'px';
    document.getElementById('imgRemove').hidden = !t.obj[t.name];
    document.getElementById('imgReplace').textContent = t.obj[t.name] ? 'Replace picture' : 'Add picture';
  }
  document.getElementById('imgReplace').addEventListener('click', function () { if (imgTarget) pickOne.click(); });
  document.getElementById('imgClose').addEventListener('click', hideImgMenu);
  document.getElementById('imgRemove').addEventListener('click', function () {
    var t = imgTarget; if (!t) return;
    snapshot(); t.obj[t.name] = ''; if (t.f.altName) t.obj[t.f.altName] = '';
    hideImgMenu(); render(); dirty(); refreshSoon(100);
  });
  pickOne.addEventListener('change', function () {
    var t = imgTarget, f = pickOne.files[0]; pickOne.value = '';
    if (!t || !f) return;
    imgMenu.hidden = true; setState('Uploading picture…');
    uploadFile(f).then(function (src) { snapshot(); t.obj[t.name] = src; imgTarget = null; render(); dirty(); refreshSoon(100); })
      .catch(function (e) { setState(e.message, 'err'); });
  });

  // Several pictures at once: one new item per picture (products are named from the file name)
  function addMany(obj, f, key, fileList, box) {
    var imgF = f.fields.filter(function (x) { return x.k === 'image'; })[0];
    var files = Array.prototype.filter.call(fileList, function (x) { return /^image\//.test(x.type); });
    var nk = key + ':' + f.name;
    if (!files.length) return;
    var room = f.max - obj[f.name].length;
    if (room <= 0) { listNotes[nk] = { err: true, text: 'This list is full (' + f.max + ').' }; render(); return; }
    var skipped = Math.max(0, files.length - room); files = files.slice(0, room);
    var prog = el('div', 'upl'), meter = el('div', 'meter'), bar = el('span'); meter.appendChild(bar);
    prog.appendChild(el('span', null, 'Uploading ' + files.length + ' picture' + (files.length > 1 ? 's' : '') + '…')); prog.appendChild(meter); box.appendChild(prog);
    var named = f.ids && f.fields.some(function (x) { return x.name === 'name'; });
    I.pool(files, 3, uploadFile, function (done, total) { bar.style.width = Math.round(done / total * 100) + '%'; prog.firstChild.textContent = 'Uploaded ' + done + ' of ' + total + '…'; })
      .then(function (res) {
        snapshot();
        var added = 0, fails = [];
        res.forEach(function (r, i) {
          if (!r.ok) { fails.push(r.error); return; }
          var n = copy(f.sampleItem); if (f.ids) n.id = newId();
          n[imgF.name] = r.value;
          var nm = I.nameFrom(files[i]);
          if (named) n.name = nm || 'Product ' + (obj[f.name].length + 1);
          if (imgF.altName) n[imgF.altName] = nm || '';
          obj[f.name].push(n); added++;
        });
        var parts = [added + ' picture' + (added === 1 ? '' : 's') + ' added.'];
        if (skipped) parts.push(skipped + ' skipped: this list holds at most ' + f.max + '.');
        if (fails.length) parts.push(fails.length + ' failed: ' + fails.slice(0, 2).join(' '));
        listNotes[nk] = { err: !!(fails.length || skipped), text: parts.join(' ') };
        render(); dirty(); refreshSoon(150);
      });
  }

  // ---------------------------------------------------------------- fields
  function textKind(f) { return f.k === 'textarea' ? 'm' : 't'; }
  function field(obj, f, path) {
    var wrap2 = el('label', 'f'); wrap2.appendChild(el('span', 'f-l', f.label));
    var c;
    if (f.k === 'image') { var d = el('div', 'f'); d.appendChild(el('span', 'f-l', f.label)); d.appendChild(imageField(obj, f, path)); if (f.help) d.appendChild(el('small', 'muted', f.help)); return d; }
    if (f.k === 'select') {
      c = el('select'); c.setAttribute('data-path', path);
      f.options.forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; c.appendChild(op); });
      c.value = obj[f.name] || f.options[0][0];
      c.addEventListener('change', function () { snapshot(); obj[f.name] = c.value; dirty(); refreshSoon(300); });
    } else {
      c = el(f.k === 'textarea' ? 'textarea' : 'input'); c.setAttribute('data-path', path);
      if (f.k === 'textarea') c.rows = f.rows || 3;
      else c.type = { phone: 'tel', email: 'email', url: 'url' }[f.k] || 'text';
      if (f.max) c.maxLength = f.max;
      if (f.k === 'url') c.placeholder = 'https://…';
      // Easier typing on phones: the right keyboard, no auto-capital on email / web addresses, Enter goes to the next field.
      if (f.k === 'phone') { c.inputMode = 'tel'; c.autocomplete = 'tel'; c.placeholder = '98765 43210'; }
      if (f.k === 'email') { c.inputMode = 'email'; c.autocapitalize = 'none'; c.spellcheck = false; c.placeholder = 'name@company.com'; }
      if (f.k === 'url') { c.inputMode = 'url'; c.autocapitalize = 'none'; c.spellcheck = false; }
      if (f.k !== 'textarea') c.enterKeyHint = 'next';
      c.value = obj[f.name] || '';
      var warn = el('small', 'f-warn'); warn.hidden = true;
      var count = el('small', 'f-count'); count.hidden = true;
      function counter() { if (!f.max) return; var n = c.value.length; count.hidden = n < f.max * 0.7; count.textContent = n + ' of ' + f.max + ' letters'; count.classList.toggle('full', n >= f.max); }
      c.addEventListener('input', function () {
        obj[f.name] = c.value; snapshot(); dirty(); counter();
        if (path && (f.k === 'text' || f.k === 'textarea')) toFrame({ t: 'text', path: path, kind: textKind(f), value: c.value });
        refreshSoon(f.k === 'text' || f.k === 'textarea' ? 900 : 500);
        if (CHECK[f.k]) { var w = CHECK[f.k](c.value); warn.textContent = w; warn.hidden = !w; }
      });
      if (CHECK[f.k]) { var w0 = CHECK[f.k](c.value); warn.textContent = w0; warn.hidden = !w0; }
      counter();
      wrap2.appendChild(c); if (f.help) wrap2.appendChild(el('small', 'muted', f.help)); wrap2.appendChild(count); wrap2.appendChild(warn);
      return wrap2;
    }
    wrap2.appendChild(c); if (f.help) wrap2.appendChild(el('small', 'muted', f.help));
    return wrap2;
  }
  function listField(obj, f, key, path) {
    var box = el('div', 'lst'); box.appendChild(el('span', 'f-l', f.label + ' (' + obj[f.name].length + (f.max ? ' of ' + f.max : '') + ')'));
    var imgF = f.fields.filter(function (x) { return x.k === 'image'; })[0];
    var nk = key + ':' + f.name;
    obj[f.name].forEach(function (it, i) {
      var k = nk + ':' + (it.id || i), ip = path + '.' + f.name + '.' + i;
      var item = el('details', 'lst-item'); item.open = !!open[k];
      item.addEventListener('toggle', function () { open[k] = item.open; });
      var sum = el('summary'), first = f.fields.find(function (x) { return x.k === 'text' || x.k === 'textarea'; });
      if (imgF && it[imgF.name]) { var th = el('img', 'lst-th'); th.src = it[imgF.name]; th.alt = ''; sum.appendChild(th); }
      sum.appendChild(el('span', 'lst-t', (first && it[first.name]) || f.itemLabel + ' ' + (i + 1)));
      var tools = el('span', 'lst-tools');
      tools.appendChild(btn('↑', 'Move up', function (e) { e.preventDefault(); if (i < 1) return; snapshot(); var a = obj[f.name]; a.splice(i - 1, 0, a.splice(i, 1)[0]); render(); dirty(); refreshSoon(150); }));
      tools.appendChild(btn('↓', 'Move down', function (e) { e.preventDefault(); var a = obj[f.name]; if (i >= a.length - 1) return; snapshot(); a.splice(i + 1, 0, a.splice(i, 1)[0]); render(); dirty(); refreshSoon(150); }));
      tools.appendChild(btn('✕', 'Remove ' + f.itemLabel.toLowerCase(), function (e) { e.preventDefault(); snapshot(); obj[f.name].splice(i, 1); render(); dirty(); refreshSoon(150); }, 'mini danger'));
      sum.appendChild(tools); item.appendChild(sum);
      var inner = el('div', 'lst-body');
      f.fields.forEach(function (sf) { inner.appendChild(sf.k === 'list' ? listField(it, sf, k, ip) : field(it, sf, ip + '.' + sf.name)); });
      item.appendChild(inner); box.appendChild(item);
    });
    var note = listNotes[nk];
    if (note) { box.appendChild(el('div', 'upl' + (note.err ? ' err' : ''), note.text)); delete listNotes[nk]; }
    var adds = el('div', 'lst-add');
    if (obj[f.name].length < f.max) adds.appendChild(btn('+ Add ' + f.itemLabel.toLowerCase(), null, function () {
      snapshot(); var n = copy(f.sampleItem); if (f.ids) n.id = newId();
      obj[f.name].push(n); open[nk + ':' + (n.id || obj[f.name].length - 1)] = true; render(); dirty(); refreshSoon(150);
    }, 'btn ghost sm add'));
    if (imgF && f.max > 1 && obj[f.name].length < f.max) {
      var multi = el('input'); multi.type = 'file'; multi.multiple = true; multi.hidden = true; multi.accept = 'image/jpeg,image/png,image/webp,image/gif';
      multi.addEventListener('change', function () { addMany(obj, f, key, multi.files, box); multi.value = ''; });
      adds.appendChild(btn('+ Add several pictures', 'Choose many pictures at once', function () { multi.click(); }, 'btn ghost sm add'));
      adds.appendChild(multi);
      // drop files onto the list
      function hasFiles(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
      box.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); box.classList.add('dz'); } });
      box.addEventListener('dragleave', function (e) { if (!box.contains(e.relatedTarget)) box.classList.remove('dz'); });
      box.addEventListener('drop', function (e) { if (!hasFiles(e)) return; e.preventDefault(); box.classList.remove('dz'); addMany(obj, f, key, e.dataTransfer.files, box); });
    }
    box.appendChild(adds);
    return box;
  }
  function fieldsInto(container, obj, fields, key, path) {
    fields.forEach(function (f) { container.appendChild(f.k === 'list' ? listField(obj, f, key, path) : field(obj, f, path + '.' + f.name)); });
  }

  // ---------------------------------------------------------------- panels
  function panel(key, title, desc, buildBody, head, grip, attrs) {
    var d = el('details', 'pn'); d.open = !!open[key];
    if (attrs) Object.keys(attrs).forEach(function (a) { d.setAttribute(a, attrs[a]); });
    d.addEventListener('toggle', function () { open[key] = d.open; if (d.open && key.indexOf('s:') === 0) toFrame({ t: 'reveal', path: key.slice(2) }); });
    var s = el('summary'); if (grip) s.appendChild(grip);
    var t = el('span', 'pn-t'); t.appendChild(el('b', null, title)); if (desc) t.appendChild(el('small', null, desc));
    s.appendChild(t); if (head) s.appendChild(head); d.appendChild(s);
    var b = el('div', 'pn-b'); buildBody(b); d.appendChild(b);
    return d;
  }
  var dragIdx = -1;
  function moveSection(from, to) {
    if (from === to || from < 0 || to < 0 || to >= page.sections.length) return;
    snapshot(); page.sections.splice(to, 0, page.sections.splice(from, 1)[0]); render(); dirty(); refreshSoon(150);
  }
  function sectionsTab() {
    left.appendChild(el('p', 'muted ed-intro', 'Drag the dots (or use the arrows) to move a part. Turn parts on or off. The top bar and footer are always shown. You can also click any text or picture in the preview to change it.'));
    page.sections.forEach(function (s, i) {
      var t = TYPES[s.type];
      var head = el('span', 'pn-tools');
      var sw = el('label', 'switch'); var cb = el('input'); cb.type = 'checkbox'; cb.checked = s.on; cb.setAttribute('aria-label', 'Show ' + t.label);
      cb.addEventListener('click', function (e) { e.stopPropagation(); });
      cb.addEventListener('change', function () { snapshot(); s.on = cb.checked; render(); dirty(); refreshSoon(150); });
      sw.appendChild(cb); sw.appendChild(el('span', 'sl')); sw.addEventListener('click', function (e) { e.stopPropagation(); });
      head.appendChild(btn('↑', 'Move ' + t.label + ' up', function (e) { e.preventDefault(); moveSection(i, i - 1); }));
      head.appendChild(btn('↓', 'Move ' + t.label + ' down', function (e) { e.preventDefault(); moveSection(i, i + 1); }));
      head.appendChild(sw);
      var grip = el('span', 'grip', '⠿'); grip.title = 'Drag to move'; grip.draggable = true;
      grip.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); });
      var p = panel('s:' + s.type, t.label, s.on ? t.desc : 'Hidden', function (b) { fieldsInto(b, s.data, t.fields, 's:' + s.type, 'sections.' + i + '.data'); }, head, grip, { 'data-sec': s.type });
      grip.addEventListener('dragstart', function (e) { dragIdx = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'section'); if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(p.firstChild, 12, 12); });
      grip.addEventListener('dragend', function () { dragIdx = -1; left.querySelectorAll('.drop-before').forEach(function (x) { x.classList.remove('drop-before'); }); });
      p.addEventListener('dragover', function (e) { if (dragIdx < 0) return; e.preventDefault(); left.querySelectorAll('.drop-before').forEach(function (x) { x.classList.remove('drop-before'); }); p.classList.add('drop-before'); });
      p.addEventListener('drop', function (e) { if (dragIdx < 0) return; e.preventDefault(); var from = dragIdx; dragIdx = -1; moveSection(from, from < i ? i - 1 : i); });
      if (!s.on) p.classList.add('off');
      left.appendChild(p);
    });
  }
  function designTab() {
    var cur = accentInfo(), cp = null;
    var look = el('div', 'dz-box dz-look'); look.appendChild(el('h3', null, 'Look'));
    var looks = el('div', 'looks'); looks.style.setProperty('--demo-accent', cur.hex);
    schema.themes.forEach(function (t) {
      var lab = el('label', 'look-opt'), r = el('input'); r.type = 'radio'; r.name = 'theme'; r.value = t[0]; r.checked = page.look.theme === t[0];
      r.addEventListener('change', function () { snapshot(); page.look.theme = t[0]; syncLook(); dirty(); });
      var demo = el('span', 'look-demo look-' + t[0]); demo.appendChild(el('i')); demo.appendChild(el('i')); demo.appendChild(el('i')); demo.appendChild(el('em', 'demo-btn'));
      lab.appendChild(r); lab.appendChild(demo); lab.appendChild(document.createTextNode(t[1])); looks.appendChild(lab);
    });
    look.appendChild(looks); left.appendChild(look);
    var col = el('div', 'dz-box'); col.appendChild(el('h3', null, 'Colour'));
    var sws = el('div', 'swatches');
    schema.accents.forEach(function (a) {
      var lab = el('label', 'sw'), r = el('input'); r.type = 'radio'; r.name = 'accent'; r.value = a[0]; r.checked = page.look.accent === a[0]; lab.title = a[1];
      r.addEventListener('change', function () { snapshot(); page.look.accent = a[0]; looks.style.setProperty('--demo-accent', a[2]); if (cp) cp.set(a[2]); syncLook(); dirty(); });
      var dot = el('span'); dot.style.background = a[2];
      lab.appendChild(r); lab.appendChild(dot); lab.appendChild(document.createTextNode(a[1])); sws.appendChild(lab);
    });
    // your own colour: click or drag on the colour box, or type a code
    var cl = el('label', 'sw'), cr = el('input'); cr.type = 'radio'; cr.name = 'accent'; cr.value = 'custom'; cr.checked = page.look.accent === 'custom';
    var cdot = el('span', 'sw-rainbow'); if (page.look.custom) cdot.style.background = page.look.custom;
    cl.title = 'Pick any colour'; cl.appendChild(cr); cl.appendChild(cdot); cl.appendChild(document.createTextNode('Your own')); sws.appendChild(cl);
    col.appendChild(sws);
    col.appendChild(el('p', 'muted small cp-hint', 'Any colour: click or drag in the box, then slide the strip to change the shade.'));
    var cp = window.MBColor.create({ value: page.look.custom || cur.hex, onChange: function (hex) { useCustom(hex); } });
    function useCustom(hex) {
      snapshot(); page.look.custom = hex; page.look.accent = 'custom'; cr.checked = true; cdot.style.background = hex;
      looks.style.setProperty('--demo-accent', hex); syncLook(); dirty();
    }
    cr.addEventListener('change', function () { useCustom(/^#[0-9a-f]{6}$/.test(page.look.custom || '') ? page.look.custom : cp.value()); });
    col.appendChild(cp.el); left.appendChild(col);
    var lang = el('div', 'dz-box'); lang.appendChild(el('h3', null, 'Language'));
    var lg = schema.groups.filter(function (g) { return g.id === 'look'; })[0].fields.filter(function (f) { return f.name === 'lang'; })[0];
    lang.appendChild(field(page.look, lg, 'look.lang')); left.appendChild(lang);
  }
  function detailsTab() {
    schema.groups.forEach(function (g) {
      if (g.id === 'look') return;
      left.appendChild(panel(g.id, g.label, null, function (b) { fieldsInto(b, page[g.id], g.fields, g.id, g.id); }));
    });
  }
  function render() {
    var lt = left.scrollTop;
    left.innerHTML = '';
    document.querySelectorAll('.fe-tabs [data-tab]').forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === tab ? 'true' : 'false'); });
    if (tab === 'sections') sectionsTab(); else if (tab === 'design') designTab(); else detailsTab();
    left.scrollTop = lt;
  }
  document.querySelectorAll('.fe-tabs [data-tab]').forEach(function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-tab'); render(); left.scrollTop = 0; }); });

  // Open a field (or a whole part) in the side panel and point at it
  function hit(node) { if (!node) return; node.classList.add('hit'); setTimeout(function () { node.classList.remove('hit'); }, 1600); }
  function showPanel() { if (root.classList.contains('folded')) { root.classList.remove('folded'); setTimeout(fit, 0); } if (root.getAttribute('data-view') === 'preview') document.querySelector('#viewSeg [data-v=edit]').click(); }
  function openField(path) {
    var t = String(path).split('.');
    showPanel();
    if (t[0] === 'sections') { var s = page.sections[Number(t[1])]; if (!s) return; tab = 'sections'; open['s:' + s.type] = true; }
    else if (t[0] === 'look') tab = 'design';
    else { tab = 'details'; open[t[0]] = true; }
    render();
    var inp = left.querySelector('[data-path="' + esc(path) + '"]');
    if (!inp) return;
    var d = inp.closest('details');
    while (d) { d.open = true; d = d.parentElement ? d.parentElement.closest('details') : null; }
    inp.scrollIntoView({ block: 'center' });
    if (inp.focus && inp.tagName !== 'DIV') try { inp.focus({ preventScroll: true }); } catch (x) { /* ignore */ }
    hit(inp.closest('.f') || inp);
  }
  function openSection(type) {
    showPanel(); tab = 'sections'; open['s:' + type] = true; render();
    var p = left.querySelector('[data-sec="' + type + '"]');
    if (p) { p.scrollIntoView({ block: 'start' }); hit(p); }
  }
  function sectionOp(type, op) {
    var i = page.sections.findIndex(function (s) { return s.type === type; });
    if (i < 0) return;
    if (op === 'edit') openSection(type);
    else if (op === 'up') moveSection(i, i - 1);
    else if (op === 'down') moveSection(i, i + 1);
    else if (op === 'hide') { snapshot(); page.sections[i].on = false; render(); dirty(); refreshSoon(100); setState('Part hidden. Turn it back on under Sections.', 'ok'); }
  }
  // When someone clicks into a field in the panel, show that spot in the preview
  left.addEventListener('focusin', function (e) { var p = e.target.getAttribute && e.target.getAttribute('data-path'); if (p) toFrame({ t: 'reveal', path: p }); });

  // ---------------------------------------------------------------- messages from the preview
  var hint = document.getElementById('pvHint');
  function hideHint() { if (hint) hint.classList.add('gone'); }
  setTimeout(hideHint, 9000);
  window.addEventListener('message', function (e) {
    if (e.source !== frame.contentWindow || !e.data || e.data.mb !== 1) return;   // only our own preview frame
    var d = e.data;
    if (d.t === 'ready') { ready = true; syncLook(); return; }
    hideHint();
    if (d.t === 'edit') {
      var r = resolve(d.path);
      if (!r || (r.f.k !== 'text' && r.f.k !== 'textarea' && r.f.k !== 'phone' && r.f.k !== 'email')) return;
      var v = String(d.value == null ? '' : d.value);
      if (r.f.k !== 'textarea') v = v.replace(/\s*[\r\n]+\s*/g, ' ');
      if (r.f.max) v = v.slice(0, r.f.max);
      snapshot(); r.obj[r.name] = v;
      var inp = left.querySelector('[data-path="' + esc(d.path) + '"]'); if (inp) inp.value = v;
      dirty(); refreshSoon(1200);
    } else if (d.t === 'blur') refreshSoon(100);
    else if (d.t === 'img' && d.rect) showImgMenu(d.path, d.rect);
    else if (d.t === 'field') { hideImgMenu(); openField(d.path); }
    else if (d.t === 'sec') { hideImgMenu(); sectionOp(String(d.type), String(d.op)); }
    if (d.t !== 'img') hideImgMenu();
  });

  // ---------------------------------------------------------------- go
  var saved = ''; try { saved = localStorage.getItem('mb_dev') || ''; } catch (x) { /* ignore */ }
  render(); updateUndo(); chip();
  setDevice(window.innerWidth <= 900 ? 'mobile' : (SIZES[saved] ? saved : (window.innerWidth >= 1100 ? 'desktop' : 'tablet')));
  loadFrame();
})();
