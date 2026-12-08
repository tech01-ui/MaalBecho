// Quick setup: 4 short screens. No libraries. Photos upload as soon as they are chosen.
(function () {
  'use strict';
  var root = document.getElementById('wiz'); if (!root) return;
  var csrf = root.getAttribute('data-csrf');
  var form = document.getElementById('wizForm');
  var steps = [].slice.call(form.querySelectorAll('.wiz-step'));
  var bar = document.getElementById('wizBar'), count = document.getElementById('wizCount'), err = document.getElementById('wizErr');
  var back = document.getElementById('wizBack'), next = document.getElementById('wizNext'), skip = document.getElementById('wizSkip');
  var cur = 0, busy = false, uploading = 0;
  var KEY = 'mb-setup2-' + (root.getAttribute('data-who') || 'me');

  function val(name) { var e = form.elements[name]; return e && e.value ? String(e.value).trim() : ''; }
  function showError(msg) { err.textContent = msg || ''; err.hidden = !msg; if (msg) err.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  function digits(s) { return String(s || '').replace(/\D/g, ''); }

  function show(n) {
    cur = n; showError('');
    steps.forEach(function (s, i) { s.hidden = i !== n; });
    bar.style.width = ((n + 1) / steps.length * 100) + '%';
    count.textContent = 'Step ' + (n + 1) + ' of ' + steps.length;
    back.hidden = n === 0; skip.hidden = n !== 1;
    nextState();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    var first = steps[n].querySelector('input:not([type=hidden]):not([type=file]):not([type=radio]), textarea'); if (first) first.focus({ preventScroll: true });
  }

  function check(n) {
    if (n === 0) { if (val('name').length < 2) return 'Please enter your company name.'; if (!val('tagline')) return 'Please write one line about what you make or sell.'; }
    if (n === 1 && !products().length) return 'Please add the name of at least one product, or press "Skip for now".';
    if (n === 2) {
      if (digits(val('phone')).length < 10 && digits(val('whatsapp')).length < 10) return 'Please enter a mobile or WhatsApp number, for example 98765 43210.';
      var em = val('email'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(em)) return 'Please enter an email address. Enquiries are sent there.';
    }
    return '';
  }

  function products() {
    return [].slice.call(form.querySelectorAll('.prod')).map(function (p) {
      return { name: p.querySelector('[name=pname]').value.trim(), desc: p.querySelector('[name=pdesc]').value.trim(), image: p.querySelector('[name=pimage]').value };
    }).filter(function (p) { return p.name; });
  }

  // ----- photos -----
  function upload(box, file) {
    var msg = box.querySelector('.up-msg'), thumb = box.querySelector('.up-thumb'), hid = box.querySelector('input[type=hidden]'), del = box.querySelector('.up-del');
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { msg.textContent = 'The photo must be under 10 MB.'; return; }
    msg.textContent = 'Uploading…'; var fd = new FormData(); fd.append('image', file);
    uploading++; nextState();
    fetch('/tools/api/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: fd, credentials: 'same-origin' })
      .then(function (r) { return r.json().catch(function () { return { error: 'Upload failed. Please try again.' }; }); })
      .then(function (j) {
        if (j.error) { msg.textContent = j.error; return; }
        hid.value = j.src; thumb.src = j.src; thumb.hidden = false; del.hidden = false; msg.textContent = ''; remember();
      }).catch(function () { msg.textContent = 'Upload failed. Check your internet and try again.'; })
      .then(function () { uploading--; nextState(); });
  }
  form.addEventListener('click', function (e) {
    var b = e.target.closest('.up-btn'); if (b) { b.closest('.up').querySelector('.up-file').click(); return; }
    var d = e.target.closest('.up-del'); if (d) { var u = d.closest('.up'); u.querySelector('input[type=hidden]').value = ''; u.querySelector('.up-thumb').hidden = true; d.hidden = true; remember(); }
  });
  form.addEventListener('change', function (e) { if (e.target.classList.contains('up-file')) { upload(e.target.closest('.up'), e.target.files[0]); e.target.value = ''; } });

  document.getElementById('addProd').addEventListener('click', function () {
    var rows = document.getElementById('prodRows'), n = rows.querySelectorAll('.prod').length;
    if (n >= 6) { showError('You can add up to 6 products here. Add more later in the editor.'); return; }
    var node = document.getElementById('prodTpl').content.firstElementChild.cloneNode(true);
    node.querySelector('.prod-n').textContent = 'Product ' + (n + 1); rows.appendChild(node);
    node.querySelector('[name=pname]').focus();
  });

  // ----- own brand colour (instead of one of the ready colours) -----
  var own = '', ownColor = document.getElementById('ownColor'), ownHex = document.getElementById('ownHex');
  var hexOk = function (v) { return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v); };
  var full = function (v) { v = v.toLowerCase(); return v.length === 4 ? '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3] : v; };
  function useOwn(v) { own = v; [].forEach.call(form.querySelectorAll('[name=accent]'), function (r) { r.checked = false; }); }
  ownColor.addEventListener('input', function () { ownHex.value = ownColor.value; useOwn(ownColor.value.toLowerCase()); });
  ownHex.addEventListener('input', function () { var v = ownHex.value.trim(); if (v && v[0] !== '#') v = '#' + v; if (hexOk(v)) { ownColor.value = full(v); useOwn(full(v)); } });
  [].forEach.call(form.querySelectorAll('[name=accent]'), function (r) { r.addEventListener('change', function () { own = ''; ownHex.value = ''; }); });

  // ----- a photo is still uploading: wait (otherwise it would be left out of the page) -----
  function nextState() {
    if (busy) return;
    next.disabled = uploading > 0;
    next.textContent = uploading > 0 ? 'Wait, a photo is uploading…' : cur === steps.length - 1 ? 'Create my page' : 'Next →';
  }

  // ----- ideas for the one line about the company, by the kind of work -----
  var IDEAS = {
    'Machinery and equipment': ['Machines and spare parts for factories', 'Packing machines made in India, with service'],
    'Electronics and electricals': ['Electrical panels and cables for industry', 'LED lights and electrical goods at factory price'],
    'Textiles and garments': ['Cotton fabric and garments for brands and shops', 'Uniforms and workwear made to order'],
    'Food and beverages': ['Spices, pulses and flour in bulk', 'Packed snacks and sweets for shops and distributors'],
    'Chemicals and plastics': ['Industrial chemicals with on-time delivery', 'Plastic containers and moulded parts'],
    'Metals, steel and hardware': ['Steel pipes and fittings for builders', 'MS, GI and SS products at factory price'],
    'Packaging and paper': ['Corrugated boxes and packing material', 'Printed paper bags and boxes for brands'],
    'Furniture and home products': ['Office and home furniture made to order', 'Wooden and steel furniture for hotels and offices'],
    'Auto parts': ['Auto parts for cars, bikes and trucks', 'Precision machined parts for vehicle makers'],
    'Building materials': ['Tiles, sanitaryware and building materials', 'Cement blocks, pavers and bricks'],
    'Health and personal care': ['Herbal and personal care products for shops', 'Medical supplies and hospital products'],
    'Distributor or wholesaler': ['Wholesale supplier with fast delivery', 'Authorised distributor for leading brands'],
  };
  var cat = document.getElementById('wizCat'), tag = document.getElementById('wizTag'), ideas = document.getElementById('tagIdeas'), chips = document.getElementById('tagChips');
  function showIdeas() {
    if (!cat) return;
    var list = IDEAS[cat.value] || []; chips.textContent = ''; ideas.hidden = !list.length;
    list.forEach(function (t) { var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = t; b.addEventListener('click', function () { tag.value = t; tag.focus(); remember(); }); chips.appendChild(b); });
  }
  if (cat) cat.addEventListener('change', showIdeas);

  // ----- the answers are kept in this browser tab, so a refresh or a lost connection loses nothing -----
  // each field gets a steady key: its name and which one of that name it is (product 1, product 2...); buttons are left out
  function keys() {
    var seen = {}, out = [];
    [].forEach.call(form.elements, function (e) {
      if (!e.name || e.type === 'file' || e.tagName === 'BUTTON') return;
      var n = seen[e.name] = (seen[e.name] || 0) + 1; out.push({ k: e.name + '#' + n, e: e });
    });
    return out;
  }
  function remember() {
    try {
      var data = { step: cur, own: own, rows: form.querySelectorAll('.prod').length, v: {} };
      keys().forEach(function (x) { data.v[x.k] = x.e.type === 'radio' || x.e.type === 'checkbox' ? x.e.checked : x.e.value; });
      sessionStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) { /* storage blocked: the form still works */ }
  }
  function restore() {
    var data; try { data = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { data = null; }
    if (!data) return 0;
    while (form.querySelectorAll('.prod').length < Math.min(data.rows || 0, 6)) document.getElementById('addProd').click();
    keys().forEach(function (x) {
      if (!(x.k in data.v)) return;
      if (x.e.type === 'radio' || x.e.type === 'checkbox') x.e.checked = !!data.v[x.k]; else x.e.value = data.v[x.k];
    });
    [].forEach.call(form.querySelectorAll('.up'), function (u) { var src = u.querySelector('input[type=hidden]').value; if (src) { var t = u.querySelector('.up-thumb'); t.src = src; t.hidden = false; u.querySelector('.up-del').hidden = false; } });
    if (data.own) { ownHex.value = data.own; ownColor.value = full(data.own); useOwn(data.own); }
    return Math.min(data.step || 0, steps.length - 1);
  }
  form.addEventListener('input', remember); form.addEventListener('change', remember);

  // ----- navigation -----
  back.addEventListener('click', function () { if (cur > 0) { show(cur - 1); remember(); } });
  skip.addEventListener('click', function () { show(cur + 1); remember(); });
  form.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'file') { e.preventDefault(); next.click(); } });
  next.addEventListener('click', function () {
    if (busy) return;
    var problem = check(cur); if (problem) { showError(problem); return; }
    if (cur < steps.length - 1) { show(cur + 1); remember(); return; }
    finish();
  });

  function finish() {
    var setup = { products: products() };
    ['name', 'category', 'tagline', 'city', 'state', 'about', 'lang', 'logo', 'heroImage', 'phone', 'whatsapp', 'email', 'address'].forEach(function (k) { setup[k] = val(k); });
    var t = form.querySelector('[name=template]:checked'), a = form.querySelector('[name=accent]:checked');
    setup.template = t ? t.value : 'clean'; setup.accent = own || (a ? a.value : '');
    busy = true; next.disabled = true; next.textContent = 'Creating your page…'; showError('');
    fetch('/tools/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify(setup), credentials: 'same-origin' })
      .then(function (r) { return r.json().catch(function () { return { error: 'Something went wrong. Please try again.' }; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (!x.ok || x.j.error) throw new Error(x.j.error || 'Something went wrong. Please try again.');
        try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ }
        window.location.href = '/tools/editor?m=ready';
      })
      .catch(function (e) { busy = false; next.disabled = false; next.textContent = 'Create my page'; showError(e.message); });
  }

  var start = restore(); showIdeas(); show(start);
})();
