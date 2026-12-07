// Small behaviours on the Digital Catalog app screens (no inline scripts anywhere).
(function () {
  'use strict';
  // Confirm before destructive actions.
  document.addEventListener('submit', function (e) {
    var f = e.target, msg = f.getAttribute && f.getAttribute('data-confirm');
    if (msg && !confirm(msg)) { e.preventDefault(); return; }
    if (f.hasAttribute && f.hasAttribute('data-busy')) {
      var b = f.querySelector('button[type=submit]');
      if (b) setTimeout(function () { b.disabled = true; b.textContent = 'Please wait…'; }, 0);
    }
  });
  // Lead status dropdowns save on change.
  document.querySelectorAll('select[data-autosubmit]').forEach(function (s) {
    s.addEventListener('change', function () { s.form.submit(); });
  });
  // Copy buttons.
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]'); if (!b) return;
    var t = b.getAttribute('data-copy'), old = b.textContent;
    function ok() { b.textContent = 'Copied ✓'; setTimeout(function () { b.textContent = old; }, 1800); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () {});
    else { var i = document.getElementById('shareUrl'); if (i) { i.select(); try { document.execCommand('copy'); ok(); } catch (x) { /* ignore */ } } }
  });

  // Setup, look step: the three look cards take the colour you click, so you see the result straight away.
  document.querySelectorAll('input[name=accent][data-hex]').forEach(function (r) {
    r.addEventListener('change', function () { var l = document.getElementById('looks'); if (l) l.style.setProperty('--demo-accent', r.getAttribute('data-hex')); });
  });
  // Setup, look step: "Your own" colour, with a visual picker
  var host = document.getElementById('cpHost'), cc = document.getElementById('customColor');
  if (host && cc && window.MBColor) {
    var customRadio = document.querySelector('input[name=accent][data-custom]'), dot = customRadio.parentNode.querySelector('.sw-rainbow');
    var cp = window.MBColor.create({ value: host.getAttribute('data-start'), onChange: function (hex) {
      cc.value = hex; customRadio.checked = true; if (dot) dot.style.background = hex;
      var l = document.getElementById('looks'); if (l) l.style.setProperty('--demo-accent', hex);
    } });
    host.appendChild(cp.el);
    document.querySelectorAll('input[name=accent][data-hex]').forEach(function (r) { r.addEventListener('change', function () { cp.set(r.getAttribute('data-hex')); }); });
    customRadio.addEventListener('change', function () { cc.value = cp.value(); if (dot) dot.style.background = cp.value(); var l = document.getElementById('looks'); if (l) l.style.setProperty('--demo-accent', cp.value()); });
  }
  // Setup, products step: pick several photos at once and spread them over Product 1, 2, 3…
  var pickBtn = document.getElementById('pickAll'), pickIn = document.getElementById('pickAllInput');
  if (pickBtn && pickIn) {
    var pickNote = document.getElementById('pickAllNote'), form = pickBtn.form || pickBtn.closest('form');
    pickBtn.addEventListener('click', function () { pickIn.click(); });
    pickIn.addEventListener('change', function () {
      var files = Array.prototype.slice.call(pickIn.files, 0, 6);
      if (!files.length) return;
      var I = window.MBImg;
      pickNote.textContent = 'Preparing ' + files.length + ' photo' + (files.length > 1 ? 's' : '') + '…';
      var work = I ? I.pool(files, 3, I.shrink) : Promise.resolve(files.map(function (f) { return { ok: true, value: f }; }));
      work.then(function (res) {
        var added = 0, big = 0;
        res.forEach(function (r, i) {
          var f = r.ok ? r.value : files[i];
          if (f.size > 10 * 1024 * 1024) { big++; return; }
          var slot = form.querySelector('input[name=pimage' + i + ']'); if (!slot) return;
          var dt = new DataTransfer(); dt.items.add(f); slot.files = dt.files;
          var nm = form.querySelector('input[name=pname' + i + ']');
          if (nm && !nm.value.trim()) nm.value = (I && I.nameFrom(files[i])) || 'Product ' + (i + 1);
          var row = slot.closest('.photo-row'), th = row && row.querySelector('.thumb');
          if (row && !th) { th = document.createElement('img'); th.className = 'thumb'; th.alt = ''; row.insertBefore(th, row.firstChild); }
          if (th) th.src = URL.createObjectURL(f);
          added++;
        });
        pickNote.textContent = added + ' photo' + (added === 1 ? '' : 's') + ' added to the products below.' + (big ? ' ' + big + ' were over 10 MB and skipped.' : '') + (pickIn.files.length > 6 ? ' Only the first 6 were used.' : '') + ' Press Next to save.';
        pickIn.value = '';
      });
    });
  }
})();

// ---- Easier typing on the sign-up, log-in and setup forms ----
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // Show / hide password.
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-pw]'); if (!b) return;
    var inp = b.parentNode.querySelector('input'), show = inp.type === 'password';
    inp.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show';
    b.setAttribute('aria-pressed', show ? 'true' : 'false'); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); inp.focus();
  });

  // Mobile numbers: type or paste in any style (+91, 0, spaces, dashes). Shows "98765 43210".
  function tenDigits(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (d.length > 10 && d.indexOf('91') === 0) d = d.slice(2);
    if (d.length > 10 && d.charAt(0) === '0') d = d.slice(1);
    return d.slice(0, 10);
  }
  function pretty(d) { return d.length > 5 ? d.slice(0, 5) + ' ' + d.slice(5) : d; }
  $$('input[data-phone]').forEach(function (inp) {
    if (inp.value) inp.value = pretty(tenDigits(inp.value));
    inp.addEventListener('input', function () { inp.value = pretty(tenDigits(inp.value)); });
    inp.addEventListener('paste', function (ev) {
      var t = ev.clipboardData || window.clipboardData; if (!t) return;
      ev.preventDefault(); inp.value = pretty(tenDigits(t.getData('text'))); inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  // Character counters on text areas that have a limit.
  $$('textarea[maxlength]').forEach(function (t) {
    var c = document.createElement('small'); c.className = 'f-count'; c.hidden = true; t.parentNode.insertBefore(c, t.nextSibling);
    function up() { var n = t.value.length, m = Number(t.getAttribute('maxlength')); c.hidden = n < m * 0.7; c.textContent = n + ' of ' + m + ' letters'; c.classList.toggle('full', n >= m); }
    t.addEventListener('input', up); up();
  });

  // Sign-up form: friendly hints while typing, and a check for numbers / emails that already have an account.
  var f = $('form[data-signup]');
  if (f) {
    var phone = f.elements.phone, email = f.elements.email, pass = f.elements.password;
    var base = { phone: '10-digit mobile number', email: 'Buyer enquiries can be sent here', password: 'At least 10 characters' };
    var say = function (k, text, kind) { var h = $('[data-hint=' + k + ']', f); if (!h) return; h.textContent = text; h.className = 'hint' + (kind ? ' ' + kind : ''); };
    var taken = { phone: false, email: false }, timers = {};
    var emailOk = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); };
    var ask = function (k, value) {
      clearTimeout(timers[k]);
      timers[k] = setTimeout(function () {
        var q = (k === 'phone' ? 'phone=' : 'email=') + encodeURIComponent(value);
        fetch(f.getAttribute('action').replace(/signup$/, 'check') + '?' + q, { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
          if (j[k] === 'taken') { taken[k] = true; say(k, (k === 'phone' ? 'This number' : 'This email') + ' is already registered. Please log in instead.', 'bad'); }
          else if (j[k] === 'free') { taken[k] = false; say(k, (k === 'phone' ? 'Good, this number is free' : 'Good, this email is free') + ' ✓', 'good'); }
        }).catch(function () { /* the server checks again when you submit */ });
      }, 400);
    };
    phone.addEventListener('input', function () {
      var d = tenDigits(phone.value); taken.phone = false;
      if (!d) say('phone', base.phone);
      else if (d.length < 10) say('phone', (10 - d.length) + ' more digit' + (10 - d.length > 1 ? 's' : ''));
      else if (!/^[6-9]/.test(d)) say('phone', 'Mobile numbers start with 6, 7, 8 or 9', 'bad');
      else ask('phone', d);
    });
    email.addEventListener('input', function () {
      taken.email = false; var v = email.value.trim();
      if (!v) say('email', base.email); else if (emailOk(v)) ask('email', v); else say('email', 'Keep typing: name@company.com');
    });
    email.addEventListener('blur', function () { var v = email.value.trim(); if (v && !emailOk(v)) say('email', 'This does not look like an email address', 'bad'); });
    pass.addEventListener('input', function () {
      var n = pass.value.length;
      if (!n) say('password', base.password);
      else if (n < 10) say('password', (10 - n) + ' more character' + (10 - n > 1 ? 's' : ''));
      else say('password', n >= 14 ? 'Strong password ✓' : 'Good ✓', 'good');
    });
    // Stop early with a clear message instead of reloading the page.
    f.addEventListener('submit', function (ev) {
      var bad = '', d = tenDigits(phone.value);
      if (d.length !== 10 || !/^[6-9]/.test(d)) { bad = 'phone'; say('phone', 'Enter your 10-digit mobile number', 'bad'); }
      else if (!emailOk(email.value.trim())) { bad = 'email'; say('email', 'Enter a valid email address', 'bad'); }
      else if (pass.value.length < 10) { bad = 'password'; say('password', 'Use at least 10 characters', 'bad'); }
      else if (taken.phone) bad = 'phone';
      else if (taken.email) bad = 'email';
      if (bad) { ev.preventDefault(); ev.stopImmediatePropagation(); f.elements[bad].focus(); }
    }, true);
    ['phone', 'email'].forEach(function (k) { if (f.elements[k].value) f.elements[k].dispatchEvent(new Event('input')); });
  }
})();

// ---- Page address: the start (maalbecho.com/manufacturers/) is fixed, the client edits the last part ----
(function () {
  'use strict';
  var f = document.querySelector('form[data-slugform]'); if (!f) return;
  var input = f.elements.slug, save = f.querySelector('button[type=submit]'), hint = f.querySelector('[data-slughint]');
  var current = f.getAttribute('data-current'), original = hint.textContent, timer = 0, seq = 0, ok = false;
  // Type anything: it is turned into a clean address while you type (spaces become dashes, capitals become small letters).
  function clean(v) { return String(v).toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').slice(0, 60); }
  function say(text, kind) { hint.textContent = text; hint.className = 'hint' + (kind ? ' ' + kind : ''); }
  function sync() {
    var v = clean(input.value).replace(/^-+/, '');
    if (v !== input.value) input.value = v;
    ok = false; save.disabled = true; clearTimeout(timer);
    if (v === current) { say(original); return; }
    if (v.length < 3) { say('At least 3 letters or numbers.', 'bad'); return; }
    say('Checking…');
    var my = ++seq;
    timer = setTimeout(function () {
      fetch(f.getAttribute('data-check') + '?slug=' + encodeURIComponent(v), { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
        if (my !== seq) return;
        if (j.state === 'free') { ok = true; save.disabled = false; say('maalbecho.com/manufacturers/' + j.slug + '/ is free ✓', 'good'); }
        else if (j.state === 'same') say(original);
        else say(j.msg || 'This address cannot be used.', 'bad');
      }).catch(function () { ok = true; save.disabled = false; say('Press Save. We check it once more.'); });
    }, 350);
  }
  input.addEventListener('input', sync);
  input.addEventListener('blur', function () { input.value = clean(input.value).replace(/^-+|-+$/g, ''); });
  f.addEventListener('submit', function (e) { input.value = clean(input.value).replace(/^-+|-+$/g, ''); if (!ok && input.value !== current) { e.preventDefault(); sync(); } });
  if (input.value !== current) sync();
})();
