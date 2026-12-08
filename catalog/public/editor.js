// Page editor: forms are built from the section list the server sends (boot.schema). No libraries.
// Every change is saved automatically a moment later (draft only), and the live preview is refreshed from the saved page.
(function () {
  'use strict';
  var bootEl = document.getElementById('boot'); if (!bootEl) return;
  var boot = JSON.parse(bootEl.textContent);
  var doc = boot.doc, S = boot.schema, csrf = boot.csrf;
  var TYPES = {}; S.types.forEach(function (t) { TYPES[t.id] = t; });
  var CONTROLLERS = {}; S.types.forEach(function (t) { t.fields.forEach(function (f) { if (f.showIf) CONTROLLERS[f.showIf[0]] = true; }); });
  var isHex = function (v) { return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v); };
  var fullHex = function (v) { v = v.toLowerCase(); return v.length === 4 ? '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3] : v; };
  var $ = function (id) { return document.getElementById(id); };
  var panel = $('edPanel'), frame = $('edFrame'), statusEl = $('edStatus'), root = $('ed');
  var state = { tab: 'sections', open: null, dirty: false, saving: false, queued: false, timer: null, stopped: false, savedAt: boot.savedAt || null };

  // ---------------------------------------------------------------- tiny helpers
  function h(tag, attrs, kids) {
    var e = document.createElement(tag), k, v;
    for (k in (attrs || {})) {
      v = attrs[k]; if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c == null || c === false) return; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  function getv(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? '' : a[k]; }, o); }
  function setv(o, path, v) { var p = path.split('.'), last = p.pop(); p.forEach(function (k) { o = o[k] = o[k] || {}; }); o[last] = v; }
  function rid() { var a = new Uint8Array(4); crypto.getRandomValues(a); return [].map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function btn(label, onclick, cls, title) { return h('button', { type: 'button', class: cls || 'ed-ibtn', text: label, onclick: onclick, title: title, 'aria-label': title || label }); }
  function setStatus(t, bad) { statusEl.textContent = t; statusEl.className = 'ed-status' + (bad ? ' bad' : ''); }

  // ---------------------------------------------------------------- saving
  // A copy of unsaved work is kept in this browser, so nothing is lost when the login ends, the internet goes or the phone closes the tab.
  var BACKUP = 'mb-editor-' + boot.company.slug;
  function backup() { try { localStorage.setItem(BACKUP, JSON.stringify({ at: Date.now(), base: state.savedAt, doc: doc })); } catch (e) { /* storage full or blocked */ } }
  function dropBackup() { try { localStorage.removeItem(BACKUP); } catch (e) { /* ignore */ } }
  function stopWith(text, linkText, href) { // saving cannot go on: say why and what to do
    state.stopped = true; state.dirty = true; backup(); clearTimeout(state.timer);
    statusEl.textContent = text + ' '; statusEl.className = 'ed-status bad';
    if (linkText) statusEl.appendChild(h('a', { href: href, text: linkText }));
  }
  function changed() {
    if (state.stopped) return;
    state.dirty = true; setStatus('Unsaved changes…');
    if (state.tab === 'seo' && state.seoRefresh) state.seoRefresh(); // the score and previews follow every change
    clearTimeout(state.timer); state.timer = setTimeout(save, 1200);
  }
  function save() {
    if (state.stopped) return;
    if (state.saving) { state.queued = true; return; }
    state.saving = true; state.dirty = false; setStatus('Saving…');
    fetch('/tools/api/draft', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ doc: doc, base: state.savedAt }), credentials: 'same-origin' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) {
        state.saving = false;
        var st = x.r.status;
        if (st === 401 || st === 403) return stopWith('Your login has ended, so your last changes are not saved yet. They are kept in this browser.', 'Log in again', '/tools/login?next=editor');
        if (st === 409 && x.j.conflict) return stopWith(x.j.error, 'Reload', location.pathname);
        if (st === 429 || st >= 500) throw new Error('retry');
        if (!x.r.ok || !x.j.ok) { state.dirty = true; backup(); setStatus(x.j.error || 'Could not save. Please change something and try again.', true); return; } // a problem with the page itself: retrying will not help
        state.savedAt = x.j.savedAt; dropBackup();
        showPreview(x.j.html); updateCheck(x.j.checklist); if (x.j.deploy) updateDeploy(x.j.deploy); refreshBadges();
        setStatus(state.dirty ? 'Unsaved changes…' : 'Saved just now');
        if (x.j.notes && x.j.notes.length) setStatus(x.j.notes[0], true);
        if (state.queued) { state.queued = false; save(); }
      })
      .catch(function () { // no internet, or the server is busy: try again by itself
        state.saving = false; if (state.stopped) return;
        state.dirty = true; backup(); setStatus('Could not save (no internet?). Trying again…', true);
        clearTimeout(state.timer); state.timer = setTimeout(save, 4000);
      });
  }
  window.addEventListener('beforeunload', function (e) { if (state.dirty || state.saving) { backup(); e.preventDefault(); e.returnValue = ''; } });
  // Phones often close a tab without asking: keep a copy and send the save at once.
  function leaving() {
    if (!state.dirty || state.stopped) return;
    backup(); clearTimeout(state.timer);
    var body = JSON.stringify({ doc: doc, base: state.savedAt });
    if (body.length < 60000) try { fetch('/tools/api/draft', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: body, credentials: 'same-origin' }); } catch (e) { /* ignore */ }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leaving(); });
  window.addEventListener('pagehide', leaving);
  // Unsaved work from last time (login ended, phone closed the tab...): offer to bring it back.
  function offerRestore() {
    var b = null; try { b = JSON.parse(localStorage.getItem(BACKUP) || 'null'); } catch (e) { /* ignore */ }
    if (!b || !b.doc) return;
    if (JSON.stringify(b.doc) === JSON.stringify(doc) || Date.now() - b.at > 14 * 864e5) { dropBackup(); return; }
    var bar = h('div', { class: 'ed-restore', role: 'alert' }, [h('span', { text: 'We found changes you made that were not saved (' + new Date(b.at).toLocaleString() + ').' }),
      h('button', { type: 'button', class: 'btn sm', text: 'Bring them back', onclick: function () { doc = b.doc; bar.remove(); draw(); changed(); } }),
      h('button', { type: 'button', class: 'linklike', text: 'No, throw them away', onclick: function () { dropBackup(); bar.remove(); } })]);
    root.insertBefore(bar, root.children[1] || null);
  }

  // ---------------------------------------------------------------- preview and checklist
  function showPreview(html) {
    var y = 0; try { y = frame.contentWindow.scrollY || 0; } catch (e) { /* not readable yet */ }
    frame.onload = function () { try { frame.contentWindow.scrollTo(0, y); } catch (e) { /* ignore */ } };
    frame.srcdoc = html;
  }
  function updateCheck(c) {
    boot.checklist = c;
    $('edMeter').style.width = c.percent + '%'; $('edPct').textContent = c.percent + '%';
    var box = $('edTodo'); box.textContent = '';
    box.appendChild(h('strong', { text: 'Your page is ' + c.percent + '% ready' }));
    box.appendChild(h('button', { type: 'button', class: 'ed-todox', 'aria-label': 'Close', text: '×', onclick: function () { box.hidden = true; $('edCheck').setAttribute('aria-expanded', 'false'); } }));
    var ul = h('ul', { class: 'todo' });
    c.items.forEach(function (i) {
      ul.appendChild(h('li', { class: i.done ? 'done' : '' }, [i.label, i.done ? null : h('em', { class: 'tag ' + (i.required ? 'need' : 'opt'), text: i.required ? 'Needed' : 'Optional' }), i.done ? null : h('small', { text: ' ' + i.hint }),
        !i.done && i.key === 'verified' ? resendBox() : null]));
    });
    box.appendChild(ul);
    box.appendChild(h('a', { class: 'ed-todohelp', href: '/tools/help#deploy', target: '_blank', rel: 'noopener', text: 'How do I finish these steps? Read the guide' }));
  }
  function resendBox() { // "Send the link again" right where it is needed
    var msg = h('span', { class: 'ed-resendmsg', role: 'status' });
    var b = h('button', { type: 'button', class: 'linklike', text: 'Send the link again', onclick: function () {
      b.disabled = true; msg.textContent = 'Sending…';
      fetch('/tools/resend', { method: 'POST', headers: { 'X-CSRF-Token': csrf, Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) { return r.json(); }).then(function (j) { msg.textContent = j.text || j.error || ''; b.disabled = false; })
        .catch(function () { msg.textContent = 'Could not send. Check your internet.'; b.disabled = false; });
    } });
    return h('span', { class: 'ed-resend' }, [b, ' · ', h('a', { href: '/tools/profile#email', text: 'Wrong email (' + (boot.email || '') + ')? Change it' }), msg]);
  }
  $('edCheck').addEventListener('click', function () { var box = $('edTodo'); box.hidden = !box.hidden; this.setAttribute('aria-expanded', String(!box.hidden)); });
  [].forEach.call(root.querySelectorAll('.ed-seg button'), function (b) {
    b.addEventListener('click', function () {
      [].forEach.call(root.querySelectorAll('.ed-seg button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      $('edFrameWrap').className = 'ed-frame' + (b.getAttribute('data-w') === 'mobile' ? ' mobile' : '');
    });
  });
  [].forEach.call(root.querySelectorAll('.ed-tabs button'), function (b) {
    b.addEventListener('click', function () {
      [].forEach.call(root.querySelectorAll('.ed-tabs button'), function (x) { x.setAttribute('aria-selected', String(x === b)); });
      root.setAttribute('data-mode', b.getAttribute('data-m'));
    });
  });

  // ---------------------------------------------------------------- fields
  function field(f, obj) {
    switch (f.k) {
      case 'text': return h('label', { class: 'ed-f' }, [h('span', { text: f.label }), f.help ? h('small', { text: f.help }) : null,
        h('input', { type: 'text', value: getv(obj, f.name) || '', maxlength: f.max, autocomplete: 'off', oninput: function () { setv(obj, f.name, this.value); changed(); } })]);
      case 'textarea': { var t = h('textarea', { rows: f.rows || 3, maxlength: f.max, oninput: function () { setv(obj, f.name, this.value); changed(); } }); t.value = getv(obj, f.name) || '';
        return h('label', { class: 'ed-f' }, [h('span', { text: f.label }), f.help ? h('small', { text: f.help }) : null, t]); }
      case 'select': { var s = h('select', { onchange: function () { setv(obj, f.name, this.value); changed(); if (CONTROLLERS[f.name]) draw(); } }, f.options.map(function (o) { return h('option', { value: o[0], text: o[1] }); })); s.value = getv(obj, f.name); return h('label', { class: 'ed-f' }, [h('span', { text: f.label }), s]); }
      case 'image': return imageField(f, obj);
      case 'list': return listField(f, obj);
    }
    return h('div');
  }

  function imageField(f, obj) {
    var wrap = h('div', { class: 'ed-f ed-img' }), msg = h('span', { class: 'ed-msg', role: 'status' });
    var thumb = h('img', { alt: '', class: 'ed-thumb' }), file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', hidden: true });
    var pick = btn('', function () { file.click(); }, 'btn secondary sm'), del = btn('Remove', function () { setv(obj, f.name, ''); if (f.altName) obj[f.altName] = ''; draw(); changed(); }, 'linklike');
    function draw() {
      var v = getv(obj, f.name); thumb.hidden = !v; if (v) thumb.src = v; del.hidden = !v; pick.textContent = v ? 'Change photo' : 'Choose a photo';
    }
    file.addEventListener('change', function () {
      var fl = file.files[0]; file.value = ''; if (!fl) return;
      if (fl.size > 10 * 1024 * 1024) { msg.textContent = 'The photo must be under 10 MB.'; return; }
      msg.textContent = 'Uploading… 0%'; pick.disabled = true; var fd = new FormData(); fd.append('image', fl);
      var x = new XMLHttpRequest(); x.open('POST', '/tools/api/upload'); x.setRequestHeader('X-CSRF-Token', csrf);
      x.upload.onprogress = function (e) { if (e.lengthComputable) msg.textContent = 'Uploading… ' + Math.round(e.loaded / e.total * 100) + '%'; };
      x.onload = function () {
        pick.disabled = false; var j; try { j = JSON.parse(x.responseText); } catch (e) { j = { error: 'Upload failed. Please try again.' }; }
        if (j.error) { msg.textContent = j.error; return; }
        msg.textContent = ''; setv(obj, f.name, j.src); draw(); changed();
      };
      x.onerror = function () { pick.disabled = false; msg.textContent = 'Upload failed. Check your internet and try again.'; };
      x.send(fd);
    });
    wrap.appendChild(h('span', { class: 'ed-lab', text: f.label }));
    wrap.appendChild(h('div', { class: 'ed-imgrow' }, [thumb, pick, del, file, msg]));
    if (f.altName) wrap.appendChild(h('label', { class: 'ed-alt' }, [h('span', { text: 'Describe the photo in a few words (helps search engines)' }),
      h('input', { type: 'text', maxlength: 160, value: obj[f.altName] || '', oninput: function () { obj[f.altName] = this.value; changed(); } })]));
    draw(); return wrap;
  }

  function listField(f, obj) {
    var wrap = h('div', { class: 'ed-list' });
    function draw() {
      wrap.textContent = '';
      var items = obj[f.name] = obj[f.name] || [];
      wrap.appendChild(h('div', { class: 'ed-lab', text: f.label + ' (' + items.length + ')' }));
      items.forEach(function (it, i) {
        var box = h('div', { class: 'ed-item' }), head = h('div', { class: 'ed-item-h' }, [h('b', { text: f.itemLabel + ' ' + (i + 1) }),
          h('span', { class: 'ed-grow' }),
          i > 0 ? btn('↑', function () { items.splice(i - 1, 0, items.splice(i, 1)[0]); changed(); draw(); }, 'ed-ibtn', 'Move up') : null,
          i < items.length - 1 ? btn('↓', function () { items.splice(i + 1, 0, items.splice(i, 1)[0]); changed(); draw(); }, 'ed-ibtn', 'Move down') : null,
          btn('Remove', function () { if (confirm('Remove this ' + f.itemLabel.toLowerCase() + '?')) { items.splice(i, 1); changed(); draw(); } }, 'linklike danger')]);
        box.appendChild(head); f.fields.forEach(function (sf) { box.appendChild(field(sf, it)); }); wrap.appendChild(box);
      });
      var add = btn('+ Add ' + f.itemLabel.toLowerCase(), function () { items.push(clone(f.sampleItem)); changed(); draw(); }, 'btn secondary sm');
      if (items.length >= f.max) { add.disabled = true; add.title = 'You can add up to ' + f.max; }
      wrap.appendChild(add);
    }
    draw(); return wrap;
  }

  // ---------------------------------------------------------------- tabs
  function summary(s) {
    var d = s.data, t = TYPES[s.type];
    if (d.items && d.items.length) return d.items.length + (d.items.length === 1 ? ' item' : ' items');
    return d.headline || d.title || (d.text ? d.text.slice(0, 40) : '') || '';
  }
  function sectionCard(s, i, total) {
    var t = TYPES[s.type], open = state.open === s.id;
    var card = h('div', { class: 'ed-sec' + (s.hidden ? ' off' : '') + (open ? ' open' : ''), 'data-sid': s.id });
    var toggle = h('button', { type: 'button', class: 'ed-sec-t', 'aria-expanded': String(open), onclick: function () { state.open = open ? null : s.id; draw(); } },
      [h('span', { class: 'ed-caret', text: open ? '▾' : '▸' }), h('span', {}, [h('b', { text: t.label }), h('small', { text: s.hidden ? 'Off. Switch it on to show it.' : summary(s) }),
        !s.hidden && hasSample(s) ? h('em', { class: 'ed-sample', text: 'Example text: write your own' }) : null])]);
    var sw = h('label', { class: 'ed-switch', title: s.hidden ? 'Turn on' : 'Turn off' }, [h('input', { type: 'checkbox', checked: !s.hidden, 'aria-label': 'Show ' + t.label + ' on the page',
      onchange: function () { s.hidden = !this.checked; changed(); draw(); } }), h('span')]);
    card.appendChild(h('div', { class: 'ed-sec-h' }, [toggle, i > 0 ? btn('↑', function () { move(i, -1); }, 'ed-ibtn', 'Move up') : h('span', { class: 'ed-ibtn ph' }),
      i < total - 1 ? btn('↓', function () { move(i, 1); }, 'ed-ibtn', 'Move down') : h('span', { class: 'ed-ibtn ph' }), sw]));
    if (open) {
      var body = h('div', { class: 'ed-sec-b' });
      if (s.hidden) body.appendChild(h('div', { class: 'ed-offnote' }, [h('span', { text: 'This section is switched off. Buyers cannot see it.' }), btn('Switch it on', function () { s.hidden = false; changed(); draw(); }, 'btn sm secondary')]));
      t.fields.forEach(function (f) { if (!f.showIf || f.showIf[1].indexOf(s.data[f.showIf[0]]) >= 0) body.appendChild(field(f, s.data)); });
      body.appendChild(field({ k: 'select', name: 'bg', label: 'Section background', options: S.bgs }, s));
      body.appendChild(btn('Delete this section', function () {
        if ((t.id === 'hero' || t.id === 'contact') && !s.hidden) { // these two matter most: offer to switch off instead
          if (!confirm(t.id === 'contact' ? 'Without this section buyers cannot send you enquiries from your page.\n\nPress OK to switch it OFF instead (you can switch it on again), or Cancel to keep it.' : 'The top banner is the first thing buyers see.\n\nPress OK to switch it OFF instead (you can switch it on again), or Cancel to keep it.')) return;
          s.hidden = true; changed(); draw(); return;
        }
        if (confirm('Delete "' + t.label + '" and everything in it?')) { doc.sections.splice(i, 1); state.open = null; changed(); draw(); }
      }, 'linklike danger'));
      card.appendChild(body);
    }
    return card;
  }
  function refreshBadges() { // the "Example text" label follows what is typed (without redrawing the form you are typing in)
    doc.sections.forEach(function (s) {
      var card = panel.querySelector('[data-sid="' + s.id + '"] .ed-sec-t > span:last-child'); if (!card) return;
      var b = card.querySelector('.ed-sample'), want = !s.hidden && hasSample(s);
      if (b && !want) b.remove(); else if (!b && want) card.appendChild(h('em', { class: 'ed-sample', text: 'Example text: write your own' }));
    });
  }
  function hasSample(s) {
    var found = false;
    (function walk(o) { for (var k in o) { var v = o[k]; if (typeof v === 'string' && S.samples.indexOf(v.trim()) >= 0) found = true; else if (v && typeof v === 'object') walk(v); } })(s.data);
    if (s.type === 'numbers') s.data.items.forEach(function (i) { TYPES.numbers.sample.items.forEach(function (x) { if (x.number === i.number && x.label === i.label) found = true; }); });
    return found;
  }
  function move(i, d) { var a = doc.sections; a.splice(i + d, 0, a.splice(i, 1)[0]); changed(); draw(); }

  function tabSections() {
    var box = h('div', { class: 'ed-tab' }); box.appendChild(h('p', { class: 'ed-hint', text: 'Switch a section on or off. Use the arrows to move it up or down. Click its name to edit it.' }));
    var prod = doc.sections.filter(function (s) { return s.type === 'products'; })[0];
    var named = prod ? prod.data.items.filter(function (i) { return i.name; }).length : 0;
    if (!prod || prod.hidden || named < 3) box.appendChild(h('div', { class: 'ed-tip' }, [h('span', { text: !prod ? 'Your page has no products yet.' : prod.hidden ? 'Your Products section is switched off.' : named ? 'Buyers like to see 3 or more products.' : 'Add your products: buyers look for them first.' }),
      btn(prod && !prod.hidden ? '+ Add a product' : 'Show my products', function () {
        if (!prod) { prod = { id: rid(), type: 'products', hidden: false, data: clone(TYPES.products.sample) }; doc.sections.splice(Math.min(1, doc.sections.length), 0, prod); }
        prod.hidden = false; if (prod.data.items.length < 24) prod.data.items.push(clone(TYPES.products.fields.filter(function (f) { return f.k === 'list'; })[0].sampleItem));
        state.open = prod.id; changed(); draw();
      }, 'btn sm')]));
    doc.sections.forEach(function (s, i) { box.appendChild(sectionCard(s, i, doc.sections.length)); });
    box.appendChild(btn('+ Add a section', openAdd, 'btn secondary')); return box;
  }
  function tabCompany() {
    var box = h('div', { class: 'ed-tab' }); box.appendChild(h('p', { class: 'ed-hint', text: 'These details show in the top bar, the contact part and the footer of your page.' }));
    S.profile.forEach(function (f) { box.appendChild(field(f, doc.profile)); }); return box;
  }
  function tabLook() {
    var box = h('div', { class: 'ed-tab' });
    box.appendChild(h('div', { class: 'ed-lab', text: 'Look' }));
    S.templates.forEach(function (t) {
      box.appendChild(h('label', { class: 'ed-choice' }, [h('input', { type: 'radio', name: 'tpl', value: t[0], checked: doc.template === t[0], onchange: function () { doc.template = t[0]; changed(); } }), h('span', {}, [h('b', { text: t[1] }), h('small', { text: t[2] })])]));
    });
    box.appendChild(h('div', { class: 'ed-lab', text: 'Colour' }));
    var sw = h('div', { class: 'ed-swatches' });
    S.accents.forEach(function (a) {
      sw.appendChild(h('label', { class: 'ed-swatch', title: a[1] }, [h('input', { type: 'radio', name: 'acc', value: a[0], checked: doc.accent === a[0], 'aria-label': a[1], onchange: function () { doc.accent = a[0]; changed(); } }), h('span', { style: 'background:' + a[0] })]));
    });
    box.appendChild(sw);
    var presets = S.accents.map(function (a) { return a[0]; });
    var picker = h('input', { type: 'color', value: fullHex(doc.accent), 'aria-label': 'Pick your own colour' });
    var hex = h('input', { type: 'text', value: doc.accent, maxlength: 7, placeholder: '#1d5fa8', 'aria-label': 'Colour code', class: 'ed-hex' });
    function setAccent(v, from) {
      doc.accent = v; if (from !== 'picker') picker.value = v; if (from !== 'hex') hex.value = v;
      [].forEach.call(sw.querySelectorAll('input'), function (r) { r.checked = r.value === v; });
      changed();
    }
    [].forEach.call(sw.querySelectorAll('input'), function (r) { r.onchange = function () { setAccent(r.value, 'preset'); }; });
    picker.addEventListener('input', function () { setAccent(picker.value.toLowerCase(), 'picker'); });
    hex.addEventListener('input', function () { var v = hex.value.trim(); if (v && v[0] !== '#') v = '#' + v; if (isHex(v)) setAccent(fullHex(v), 'hex'); });
    box.appendChild(h('div', { class: 'ed-custom' }, [h('span', { text: 'Or use your own brand colour' }), h('div', { class: 'ed-customrow' }, [picker, hex])]));
    box.appendChild(field({ k: 'select', name: 'lang', label: 'Language of your page', options: S.langs }, doc));
    return box;
  }
  // ---------------------------------------------------------------- Search and share (SEO)
  var SAMPLE_ANSWER = 'Write your answer here.';
  function words(t) { return String(t || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []; }
  /** true when every main word (3+ letters) of the search words is in the text */
  function hasWords(text, key) {
    var need = words(key).filter(function (w) { return w.length > 2; }); if (!need.length) return false;
    var have = words(text); return need.every(function (w) { return have.some(function (x) { return x === w || x.indexOf(w) === 0 || w.indexOf(x) === 0 && x.length > 3; }); });
  }
  function on(type) { return doc.sections.filter(function (s) { return s.type === type && !s.hidden; })[0]; }
  function cutAt(t, n) { t = t.replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; t = t.slice(0, n + 1); return t.slice(0, t.lastIndexOf(' ') > n * 0.6 ? t.lastIndexOf(' ') : n).replace(/[\s,;:|.-]+$/, ''); }
  function cap(t) { return t ? t[0].toUpperCase() + t.slice(1) : t; }
  /** all the words a visitor can read on the page */
  function pageText() {
    var out = [];
    doc.sections.forEach(function (s) {
      if (s.hidden) return;
      (function walk(o) { for (var k in o) { var v = o[k]; if (typeof v === 'string' && !/^(\/uploads|https?:|#)/.test(v) && !/^(layout|align|imageSide|imageSize|overlay|height|whatsapp|columns|shape|style|brochure)$/.test(k)) out.push(v); else if (v && typeof v === 'object') walk(v); } })(s.data);
    });
    return out.join(' ');
  }
  function photos() {
    var all = [];
    doc.sections.forEach(function (s) {
      if (s.hidden) return; var d = s.data;
      if (d.image) all.push(d.imageAlt);
      (d.items || []).forEach(function (i) { if (i.image) all.push(i.imageAlt); if (i.src) all.push(i.alt); });
    });
    return { total: all.length, missing: all.filter(function (a) { return !String(a || '').trim(); }).length };
  }
  function suggestTitle() {
    var s = doc.seo, p = doc.profile, what = s.keyword || p.tagline || '';
    var city = p.city && !hasWords(what, p.city) ? ', ' + p.city : '';
    return cutAt(what ? cap(what) + city + ' | ' + p.name : p.name + city, 70);
  }
  function suggestDesc() {
    var s = doc.seo, p = doc.profile, prod = on('products'), names = prod ? prod.data.items.filter(function (i) { return i.name; }).slice(0, 3).map(function (i) { return i.name; }) : [];
    var t = p.name + (p.city ? ', ' + p.city : '') + ': ' + (s.keyword || p.tagline || 'products for businesses') + '.';
    if (names.length) t += ' ' + names.join(', ') + '.';
    t += ' Call or send an enquiry for a quick quote.';
    return cutAt(t, 160);
  }

  /** The search score: simple checks a company can fix itself. Each: [done, text, tip, points] */
  function seoChecks() {
    var s = doc.seo, p = doc.profile, key = s.keyword, hero = on('hero'), txt = pageText(), ph = photos(), wc = words(txt).length;
    var t = s.title || p.name, d = s.description || p.tagline || '';
    var c = [
      [!!key, 'Main search words are filled', 'Write what a buyer types in Google to find you.', 10],
      [t.length >= 30 && t.length <= 65, 'Page title has a good length (30 to 65 letters)', 'Now ' + t.length + ' letters.', 10],
      [!!key && hasWords(t, key), 'Page title has your main search words', 'Put your main search words in the page title.', 15],
      [hasWords(t, p.name), 'Page title has your company name', 'Add your company name to the page title.', 5],
      [d.length >= 70 && d.length <= 160, 'Description has a good length (70 to 160 letters)', 'Now ' + d.length + ' letters. Google cuts it after about 160.', 10],
      [!!key && hasWords(d, key), 'Description has your main search words', 'Use your main search words once in the description.', 10],
      [!!key && hero && hasWords(hero.data.headline + ' ' + hero.data.subline, key), 'Top banner has your main search words', 'Use them in the headline or the line under it.', 10],
      [wc >= 150, 'Enough words on the page (150 or more)', 'Now about ' + wc + '. Write more in About us, Products or Questions and answers.', 10],
      [ph.total > 0 && ph.missing === 0, 'Every photo has a description', ph.total ? ph.missing + ' of ' + ph.total + ' photos have no description. Open the photo in its section and describe it.' : 'Add some photos and describe each one.', 10],
      [!!(s.image || (hero && hero.data.image)), 'Share picture is set', 'Choose a share picture below, or add a photo to the top banner.', 5],
      [!p.city || hasWords(t + ' ' + d, p.city), 'Your city is in the title or description', 'Buyers often search with a city name, like "' + (p.city || 'Pune') + '".', 5],
    ];
    if (s.index === 'no') c.unshift([false, 'Your page is hidden from Google', 'Switch "Show my page on Google" to Yes at the bottom of this tab.', 0]);
    return c;
  }

  function tabSeo() {
    var s = doc.seo, p = doc.profile, url = (boot.deploy && boot.deploy.url) || '', refs = {};
    var box = h('div', { class: 'ed-tab ed-seo' });
    box.appendChild(h('p', { class: 'ed-hint', text: 'Help buyers find you on Google, and make your link look good when you share it. Changes go live when you press Deploy.' }));

    var score = h('div', { class: 'seo-score', 'aria-live': 'polite' }); box.appendChild(score);

    // the Google result
    var gTitle = h('div', { class: 'g-title' }), gDesc = h('div', { class: 'g-desc' });
    var crumbs = url.replace(/^https?:\/\//, '').replace(/\/$/, '').split('/').join(' › ');
    box.appendChild(h('div', { class: 'ed-lab', text: 'How your page can look on Google' }));
    box.appendChild(h('div', { class: 'seo-google' }, [h('div', { class: 'g-site' }, [h('span', { class: 'g-fav', text: 'm' }), h('span', {}, [h('b', { text: 'Maalbecho' }), h('small', { text: crumbs })])]), gTitle, gDesc]));

    function input(name, label, max, help, o) {
      o = o || {}; var id = 'seo-' + name;
      var el = o.multi ? h('textarea', { id: id, rows: o.rows || 3, maxlength: max }) : h('input', { id: id, type: 'text', maxlength: max, autocomplete: 'off', placeholder: o.ph || '' });
      el.value = s[name] || '';
      el.addEventListener('input', function () { s[name] = el.value; changed(); refresh(); });
      var count = o.good ? h('small', { class: 'seo-count' }) : null; refs[name] = { el: el, count: count, good: o.good, max: max };
      var head = h('div', { class: 'seo-fh' }, [h('label', { for: id, text: label }), o.suggest ? h('button', { type: 'button', class: 'linklike seo-sug', text: 'Write it for me', onclick: function () {
        if (el.value.trim() && !confirm('Replace what you wrote with a suggestion?')) return;
        el.value = o.suggest(); s[name] = el.value; changed(); refresh(); el.focus(); } }) : null]);
      return h('div', { class: 'ed-f seo-f' }, [head, help ? h('small', { text: help }) : null, el, count]);
    }
    box.appendChild(input('keyword', 'Main search words', 60, 'What would a buyer type in Google to find you? Use these words in your title, description and top banner.', { ph: 'Example: MS pipes manufacturer in Pune' }));
    box.appendChild(input('title', 'Page title', 70, 'The blue line on Google and the name of the browser tab. Put your main search words first, then your company name.', { good: [30, 65], suggest: suggestTitle }));
    box.appendChild(input('description', 'Short description', 200, 'The grey lines under the title on Google. Say what you make, where, and why buyers should call you.', { multi: true, good: [70, 160], suggest: suggestDesc }));
    box.appendChild(input('keywords', 'Other search words (optional)', 400, 'Other words buyers may use, with a comma between them. Example: GI pipes, SS tubes, hollow sections. Up to 10.', { multi: true, rows: 2 }));
    box.appendChild(field({ k: 'select', name: 'seo.area', label: 'Where do you sell?', options: S.areas }, doc));

    // the share picture and how a shared link looks
    box.appendChild(h('div', { class: 'ed-lab seo-sep', text: 'When your link is shared (WhatsApp, LinkedIn, Facebook)' }));
    var cardImg = h('div', { class: 'sh-img' }), cardTitle = h('b'), cardDesc = h('span');
    box.appendChild(h('div', { class: 'seo-share' }, [cardImg, h('div', { class: 'sh-body' }, [h('small', { text: 'maalbecho.com' }), cardTitle, cardDesc])]));
    var pic = imageField({ name: 'image', label: 'Share picture (optional)' }, s);
    pic.appendChild(h('small', { class: 'seo-note', text: 'Best size: 1200 x 630 px (wide). If you leave it empty we use your top banner photo, or make a card with your company name.' }));
    box.appendChild(pic);

    box.appendChild(h('div', { class: 'ed-lab seo-sep', text: 'Google' }));
    box.appendChild(field({ k: 'select', name: 'seo.index', label: 'Show my page on Google', options: S.index }, doc));
    box.appendChild(h('p', { class: 'ed-hint', text: 'Your page is added to Google by itself after you put it online. It can take a few days to show. Better words on the page and more links to it (from your website, social pages and WhatsApp) help it come higher.' }));

    function refresh() {
      var t = s.title || p.name || 'Your company', d = s.description || p.tagline || '';
      gTitle.textContent = cutAt(t, 60) + (t.length > 60 ? ' …' : ''); gDesc.textContent = d ? cutAt(d, 158) + (d.length > 158 ? ' …' : '') : 'Write a short description so Google shows your words here.';
      cardTitle.textContent = cutAt(t, 70); cardDesc.textContent = cutAt(d, 110);
      var hero = on('hero'), src = s.image || (hero && hero.data.image) || '';
      cardImg.textContent = ''; cardImg.className = 'sh-img' + (src ? '' : ' card');
      if (src) cardImg.appendChild(h('img', { src: src, alt: '' })); else cardImg.appendChild(h('span', { text: p.name || 'Your company' }));
      Object.keys(refs).forEach(function (k) {
        var r = refs[k]; if (!r.count) return; var n = r.el.value.trim().length;
        var ok = n >= r.good[0] && n <= r.good[1];
        r.count.className = 'seo-count ' + (n === 0 ? '' : ok ? 'ok' : 'warn');
        r.count.textContent = n + ' / ' + r.max + ' letters · ' + (n === 0 ? 'empty, we use your company details' : ok ? 'good length' : n < r.good[0] ? 'a little short, ' + r.good[0] + ' to ' + r.good[1] + ' is best' : 'long, Google may cut it after ' + r.good[1]);
      });
      var c = seoChecks(), max = 0, got = 0;
      c.forEach(function (x) { max += x[3]; if (x[0]) got += x[3]; });
      var pct = Math.round(got / (max || 1) * 100), level = pct >= 80 ? 'good' : pct >= 50 ? 'ok' : 'low';
      score.textContent = ''; score.className = 'seo-score ' + level;
      score.appendChild(h('div', { class: 'seo-sh' }, [h('span', { class: 'seo-ring', style: '--p:' + pct, text: String(pct) }), h('span', {}, [h('b', { text: 'Search score: ' + (level === 'good' ? 'Good' : level === 'ok' ? 'Can be better' : 'Needs work') }), h('small', { text: c.filter(function (x) { return x[0]; }).length + ' of ' + c.length + ' checks done' })])]));
      var ul = h('ul', { class: 'todo seo-todo' });
      c.forEach(function (x) { ul.appendChild(h('li', { class: x[0] ? 'done' : '' }, [x[1], x[0] ? null : h('small', { text: x[2] })])); });
      score.appendChild(ul);
    }
    refresh(); state.seoRefresh = refresh;
    return box;
  }
  var TABS = [['sections', 'Sections', tabSections], ['company', 'Company details', tabCompany], ['look', 'Look', tabLook], ['seo', 'Search and share', tabSeo]];

  function draw() {
    var keep = panel.scrollTop; panel.textContent = '';
    var tabs = h('div', { class: 'ed-ptabs', role: 'tablist' });
    TABS.forEach(function (t) { tabs.appendChild(h('button', { type: 'button', role: 'tab', 'aria-selected': String(state.tab === t[0]), text: t[1], onclick: function () { state.tab = t[0]; draw(); } })); });
    panel.appendChild(tabs); panel.appendChild(TABS.filter(function (t) { return t[0] === state.tab; })[0][2]()); panel.scrollTop = keep;
  }

  // ---------------------------------------------------------------- add a section
  var dlg = $('edAdd');
  function openAdd() {
    var list = $('edAddList'); list.textContent = '';
    S.types.forEach(function (t) {
      var used = t.single && doc.sections.some(function (s) { return s.type === t.id; });
      list.appendChild(h('button', { type: 'button', class: 'ed-addbtn', disabled: used, onclick: function () {
        var s = { id: rid(), type: t.id, hidden: false, data: clone(t.sample) };
        var ci = doc.sections.map(function (x) { return x.type; }).indexOf('contact'); // keep the enquiry form last
        if (ci >= 0 && t.id !== 'contact') doc.sections.splice(ci, 0, s); else doc.sections.push(s);
        state.tab = 'sections'; state.open = s.id; changed(); draw(); dlg.close();
      } }, [h('b', { text: t.label }), h('small', { text: used ? 'Already on your page' : t.desc })]));
    });
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  $('edAddClose').addEventListener('click', function () { dlg.close(); });

  // ---------------------------------------------------------------- deploy
  var dep = boot.deploy, deployBtn = $('edDeploy'), ddlg = $('edDeployDlg');
  function updateDeploy(d) {
    dep = d; var live = d.status === 'live';
    deployBtn.textContent = !live ? 'Put online' : d.changed ? 'Update live page' : 'Live ✓';
    deployBtn.disabled = live && !d.changed;
    deployBtn.title = deployBtn.disabled ? 'Your live page is up to date' : (d.canDeploy ? '' : 'Finish the items marked Needed first');
    $('edLive').hidden = !live; $('edRevert').hidden = !(live && d.changed);
  }
  function whenSaved(cb, tries) { // wait for the autosave to finish (at most 10 seconds); never go live with an old copy
    if (state.stopped) return;
    if (!state.dirty && !state.saving) return cb();
    if (state.dirty && !state.saving && !(tries % 10)) { clearTimeout(state.timer); save(); }
    if ((tries || 0) > 50) { setStatus('Your last changes are not saved yet. Check your internet, then try again.', true); return; }
    setTimeout(function () { whenSaved(cb, (tries || 0) + 1); }, 200);
  }
  deployBtn.addEventListener('click', function () {
    if (state.stopped) return;
    whenSaved(function () {
      if (!dep.canDeploy) {
        var box = $('edTodo'), miss = (boot.checklist.items || []).filter(function (i) { return i.required && !i.done; }).map(function (i) { return i.label; });
        box.hidden = false; $('edCheck').setAttribute('aria-expanded', 'true');
        setStatus('Before your page can go online: ' + (miss.join(', ') || 'finish the items marked Needed') + '.', true); return;
      }
      $('edDeployUrl').textContent = dep.url; $('edDeployAsk').hidden = false; $('edDeployDone').hidden = true; $('edDeployGo').disabled = false; $('edDeployGo').textContent = 'Put online now';
      if (ddlg.showModal) ddlg.showModal(); else ddlg.setAttribute('open', '');
    });
  });
  $('edDeployNo').addEventListener('click', function () { ddlg.close(); });
  $('edDeployClose').addEventListener('click', function () { ddlg.close(); });
  $('edDeployGo').addEventListener('click', function () {
    var go = this; go.disabled = true; go.textContent = 'Putting online…';
    fetch('/tools/api/deploy', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, credentials: 'same-origin' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) {
        if (!x.r.ok || !x.j.ok) { ddlg.close(); setStatus(x.j.error || 'Could not put your page online. Please try again.', true); if (x.j.checklist) { updateCheck(x.j.checklist); $('edTodo').hidden = false; } return; }
        updateDeploy(x.j.deploy);
        $('edDeployLink').textContent = x.j.url; $('edDeployOpen').href = x.j.url; $('edDeployCopy').setAttribute('data-url', x.j.url);
        $('edDeployAsk').hidden = true; $('edDeployDone').hidden = false; setStatus('Your page is live.');
      })
      .catch(function () { ddlg.close(); setStatus('Could not put your page online. Check your internet and try again.', true); });
  });
  $('edDeployCopy').addEventListener('click', function () {
    var b = this, url = b.getAttribute('data-url') || dep.url;
    function ok() { b.textContent = 'Copied ✓'; setTimeout(function () { b.textContent = 'Copy link'; }, 1800); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, function () {}); else ok();
  });

  // ---------------------------------------------------------------- start
  draw(); updateCheck(boot.checklist); updateDeploy(boot.deploy); showPreview(boot.html); offerRestore();
  if (/[?&]m=ready/.test(location.search)) setStatus('Your page is ready. Change anything you like.');
  if (/[?&]m=reverted/.test(location.search)) setStatus('Your changes were thrown away.');
})();
