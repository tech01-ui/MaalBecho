// Company page (public): fill the product into the form, send the enquiry without leaving the page, count visits and clicks.
(function () {
  'use strict';
  var slug = document.body.getAttribute('data-slug'); if (!slug) return; // the editor preview has no slug: nothing is counted there
  var base = '/manufacturers/' + encodeURIComponent(slug) + '/';
  var params = new URLSearchParams(location.search);
  var source = (params.get('utm_source') || params.get('src') || 'direct').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || 'direct';

  function beacon(type) {
    var body = new URLSearchParams({ type: type, source: source });
    try { if (navigator.sendBeacon && navigator.sendBeacon(base + 'event', body)) return; } catch (e) { /* fall through */ }
    try { fetch(base + 'event', { method: 'POST', body: body, keepalive: true, credentials: 'omit' }); } catch (e) { /* ignore */ }
  }
  try { if (!sessionStorage.getItem('v:' + slug)) { sessionStorage.setItem('v:' + slug, '1'); beacon('view'); } } catch (e) { beacon('view'); }

  // phone menu: keyboard, Escape, and it closes when a link inside it is chosen
  var navt = document.getElementById('pgnav'), menubtn = document.querySelector('.pg-menubtn');
  if (navt) {
    var sync = function () { if (menubtn) { menubtn.setAttribute('aria-expanded', navt.checked ? 'true' : 'false'); menubtn.setAttribute('aria-label', navt.checked ? 'Close menu' : 'Open menu'); } };
    navt.addEventListener('change', sync);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && navt.checked) { navt.checked = false; sync(); if (menubtn) menubtn.focus(); }
      var lab = e.target.closest && e.target.closest('.pg-menubtn, .pg-close');
      if (lab && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); navt.checked = !navt.checked; sync(); }
    });
    // Choosing a link: close the menu FIRST (it locks the page scroll while open), then scroll to the section.
    document.addEventListener('click', function (e) {
      var a = navt.checked && e.target.closest('.pg-drawer a'); if (!a) return;
      var id = (a.getAttribute('href') || '').replace(/^#/, ''), el = id && document.getElementById(id);
      navt.checked = false; sync();
      if (!el || (a.hasAttribute('data-enquire') && document.getElementById('pgenq'))) return; // an Enquire button opens the pop-up instead of scrolling
      e.preventDefault();
      setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); try { history.replaceState(null, '', '#' + id); } catch (x) { /* ignore */ } }, 60);
    });
  }

  // clicks on Call, WhatsApp and Enquire are counted
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-track]'); if (!a) return;
    var t = a.getAttribute('data-track'); if (t === 'call' || t === 'whatsapp' || t === 'enquire') beacon(t);
  });

  // The enquiry pop-up: every "Get a quote" / "Enquire" button opens it, with the product filled in.
  // (Without JavaScript the link simply goes to the form lower on the page.)
  var dlg = document.getElementById('pgenq'), title = document.getElementById('pgenq-title');
  var pagePf = document.getElementById('enq-product'), modalPf = document.getElementById('enq-product-m');
  var wanted = params.get('product'); if (wanted && pagePf && !pagePf.value) pagePf.value = wanted.slice(0, 120);
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-enquire]'); if (!a) return;
    var prod = a.getAttribute('data-product') || '';
    if (dlg && typeof dlg.showModal === 'function') {
      e.preventDefault();
      var f = dlg.querySelector('form'); if (f && f._reset) f._reset();
      if (modalPf) modalPf.value = prod;
      if (title) title.textContent = prod ? 'Enquire about ' + prod : 'Send your enquiry';
      if (!dlg.open) dlg.showModal();
      var n = dlg.querySelector('[name=name]'); if (n) n.focus();
    } else if (prod && pagePf) { pagePf.value = prod; }
  });
  if (dlg) dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); }); // the X, the Close button, or a click outside the box

  // The enquiry forms (in the pop-up and lower on the page): send in the background and thank the buyer.
  [].forEach.call(document.querySelectorAll('form[data-enquiry]'), function (form) {
    var src = document.createElement('input'); src.type = 'hidden'; src.name = 'source'; src.value = source; form.appendChild(src);
    var orig = form.innerHTML;
    form._reset = function () { if (form.dataset.sent) { form.innerHTML = orig; delete form.dataset.sent; } }; // a second enquiry later starts with an empty form
    if (!window.fetch) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type=submit]'), old = btn.textContent, msg = form.querySelector('.pg-msg');
      if (!msg) { msg = document.createElement('p'); msg.className = 'pg-msg'; msg.setAttribute('role', 'alert'); form.appendChild(msg); }
      btn.disabled = true; btn.textContent = 'Sending…'; msg.textContent = '';
      fetch(form.action, { method: 'POST', headers: { 'Accept': 'application/json' }, body: new URLSearchParams(new FormData(form)), credentials: 'omit' })
        .then(function (r) { return r.json().catch(function () { return { error: 'Something went wrong. Please try again.' }; }); })
        .then(function (j) {
          if (!j.ok) { msg.textContent = j.error || 'Something went wrong. Please try again.'; btn.disabled = false; btn.textContent = old; return; }
          form.dataset.sent = '1'; form.innerHTML = '';
          var ok = document.createElement('div'); ok.className = 'pg-thanks'; ok.setAttribute('role', 'status');
          var h = document.createElement('b'); h.textContent = 'Thank you!'; var p = document.createElement('p'); p.textContent = j.message || 'We have your enquiry and will call you soon.';
          ok.appendChild(h); ok.appendChild(p);
          if (dlg && dlg.contains(form)) { var cb = document.createElement('button'); cb.type = 'button'; cb.className = 'pg-btn'; cb.setAttribute('data-close', ''); cb.textContent = 'Close'; ok.appendChild(cb); }
          form.appendChild(ok);
        })
        .catch(function () { msg.textContent = 'Could not send. Check your internet and try again.'; btn.disabled = false; btn.textContent = old; });
    });
  });

  // the round "back to top" button shows after you have scrolled down
  var topBtn = document.querySelector('.pg-fab.top');
  if (topBtn) {
    var bar = topBtn.querySelector('.bar'), pct = topBtn.querySelector('.pg-pct'), LEN = 131.95, ticking = false;
    var onScroll = function () {
      ticking = false;
      var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight), p = Math.min(1, Math.max(0, window.scrollY / max)), n = Math.round(p * 100);
      topBtn.classList.toggle('show', window.scrollY > 200);
      if (bar) bar.style.strokeDashoffset = String(LEN * (1 - p));
      if (pct) pct.textContent = n + '%';
      topBtn.setAttribute('aria-label', 'Back to top, ' + n + '% of the page scrolled');
    };
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    window.addEventListener('resize', onScroll); onScroll();
  }

  var bro = document.querySelector('form[data-brochure]');
  if (bro) { var s2 = document.createElement('input'); s2.type = 'hidden'; s2.name = 'source'; s2.value = source; bro.appendChild(s2); }
})();
