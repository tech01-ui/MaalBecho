// Digital Catalog public page: enquiry dialog, lead forms, brochure, visit/click counts, optional GTM.
(function () {
  'use strict';
  var body = document.body, slug = body.getAttribute('data-slug');

  // Brochure page: print button.
  var pr = document.querySelector('[data-print]');
  if (pr) { pr.addEventListener('click', function () { window.print(); }); setTimeout(function () { window.print(); }, 900); return; }
  if (!slug) return;
  var base = '/manufacturers/' + slug + '/';

  // Where did the visitor come from? (?s=wa|li|fb|x|em|qr|ig, set by the share buttons and the QR code)
  var SRC = ['wa', 'li', 'fb', 'x', 'em', 'qr', 'ig'];
  var src = 'direct';
  try {
    var q = new URLSearchParams(location.search).get('s');
    if (SRC.indexOf(q) >= 0) { src = q; sessionStorage.setItem('mb_src_' + slug, q); }
    else src = sessionStorage.getItem('mb_src_' + slug) || 'direct';
  } catch (e) { /* private mode */ }

  function beacon(t) {
    var data = JSON.stringify({ t: t, s: src });
    try {
      if (navigator.sendBeacon) navigator.sendBeacon(base + 'e', new Blob([data], { type: 'text/plain' }));
      else fetch(base + 'e', { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' }, keepalive: true });
    } catch (e) { /* ignore */ }
    (window.dataLayer = window.dataLayer || []).push({ event: 'catalog_' + t, catalog_slug: slug, catalog_src: src });
  }
  beacon('view');
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-track]');
    if (a) beacon(a.getAttribute('data-track'));
  });

  // Optional Google Tag Manager (only when Maalbecho switched it on).
  var gtm = body.getAttribute('data-gtm');
  if (gtm) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    var g = document.createElement('script'); g.async = true; g.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(gtm);
    document.head.appendChild(g);
  }

  // Every form gets the time it was opened (a simple bot check) and the source.
  var opened = Date.now();
  document.querySelectorAll('form[data-leadform], form[data-brochureform]').forEach(function (f) {
    if (f.elements._ts) f.elements._ts.value = String(opened);
    if (f.elements.src) f.elements.src.value = src;
  });

  // Enquiry dialog (product Enquire buttons, sticky Enquire, hero button).
  var dlg = document.getElementById('enquireDlg');
  var canDialog = dlg && typeof dlg.showModal === 'function';
  function openEnquiry(productId, productName) {
    var f = dlg.querySelector('form'), done = dlg.querySelector('.done'), forEl = f.querySelector('[data-for]');
    f.hidden = false; done.hidden = true;
    f.elements.product_id.value = productId || '';
    f.elements.kind.value = productId ? 'enquire' : 'form';
    if (forEl) { forEl.hidden = !productName; forEl.textContent = productName ? 'About: ' + productName : ''; }
    if (productName && !f.elements.message.value) f.elements.message.value = '';
    dlg.showModal();
    setTimeout(function () { f.elements.name.focus(); }, 30);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-enquire]');
    if (!b) return;
    var id = b.getAttribute('data-enquire');
    beacon('enquire');
    // General "Enquire" buttons scroll to the form on the page (when the contact part is shown).
    if (!id && document.getElementById('enquiry')) return;
    // Product buttons (and pages without the contact part) open the enquiry dialog.
    // Without dialog support the product link falls back to WhatsApp (its href).
    if (!canDialog) return;
    e.preventDefault();
    openEnquiry(id, b.getAttribute('data-product'));
  });
  document.querySelectorAll('.dlg').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  });

  // Sending forms.
  function clean(v) { return String(v || '').trim(); }
  function validPhone(v) { var d = clean(v).replace(/[^\d]/g, ''); return d.length >= 8 && d.length <= 15; }
  function showMsg(f, text) { var m = f.querySelector('.msg'); if (m) { m.textContent = text; m.hidden = !text; } }
  function send(f, onOk) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (f.elements.website && f.elements.website.value) return;
      if (clean(f.elements.name.value).length < 2) { showMsg(f, 'Please enter your name.'); f.elements.name.focus(); return; }
      if (!validPhone(f.elements.phone.value)) { showMsg(f, 'Please enter a valid mobile number.'); f.elements.phone.focus(); return; }
      showMsg(f, '');
      var btn = f.querySelector('button[type=submit]'), label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Sending…';
      var data = {}; new FormData(f).forEach(function (v, k) { data[k] = v; });
      fetch(f.getAttribute('action'), { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
        .then(function (j) {
          btn.disabled = false; btn.textContent = label;
          if (!j.ok) { showMsg(f, j.error || 'Sorry, something went wrong. Please call or WhatsApp us.'); return; }
          (window.dataLayer = window.dataLayer || []).push({ event: 'catalog_lead', catalog_slug: slug, catalog_src: src });
          onOk(j);
        })
        .catch(function () { btn.disabled = false; btn.textContent = label; showMsg(f, 'No connection. Please check your internet and try again.'); });
    });
  }
  document.querySelectorAll('form[data-leadform]').forEach(function (f) {
    send(f, function () {
      var done = f.nextElementSibling;
      f.reset(); f.elements._ts.value = String(opened); f.elements.src.value = src;
      f.hidden = true; if (done) done.hidden = false;
    });
  });
  var bd = document.getElementById('brochureDlg');
  document.querySelectorAll('[data-brochure]').forEach(function (b) {
    b.addEventListener('click', function () { if (bd && bd.showModal) bd.showModal(); });
  });
  if (bd) send(bd.querySelector('form'), function (j) { bd.close(); if (j.url) location.href = j.url; });
})();
