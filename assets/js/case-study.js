// Case-study download form: collects name / mobile / reason, saves the lead to the Google Sheet
// (Apps Script endpoint), then downloads the PDF. Pushes GTM dataLayer events.
(function () {
  'use strict';
  // Same Apps Script web app that the landing page uses. It must accept POST JSON (text/plain) and
  // answer {"success":true}. See docs in the project notes for the columns to add.
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycby0zCvwLrOIrfZFXBqEAA3aI68t4S6CMzEkhTKKBRzBnpFyE9Zhbukj9zABw4B84n6Y/exec';
  var STORE = 'mb_cs_lead';

  var dlg = document.getElementById('csModal');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  var slug = dlg.dataset.slug, title = dlg.dataset.title, pdf = dlg.dataset.pdf;
  var form = document.getElementById('csForm'), done = document.getElementById('csDone');
  var msg = document.getElementById('csMsg'), btn = document.getElementById('csSubmit');
  var fallback = document.getElementById('csFallback');

  function track(event, extra) {
    var o = { event: event, case_study: slug, case_study_title: title };
    for (var k in extra) o[k] = extra[k];
    (window.dataLayer = window.dataLayer || []).push(o);
  }
  function lsGet() { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }
  function lsSet(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* private mode */ } }

  function utm() {
    var out = {}, q = new URLSearchParams(location.search), saved = {};
    try { saved = JSON.parse(sessionStorage.getItem('mb_utm') || '{}'); } catch (e) { /* ignore */ }
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'].forEach(function (k) {
      if (q.get(k)) saved[k] = q.get(k);
      if (saved[k]) out[k] = saved[k];
    });
    try { sessionStorage.setItem('mb_utm', JSON.stringify(saved)); } catch (e) { /* ignore */ }
    return out;
  }
  utm(); // remember campaign params from the first page of the visit

  function send(data) {
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, 15000);
    return fetch(ENDPOINT, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data), signal: ctl ? ctl.signal : undefined
    }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (r) { if (!r || r.success !== true) throw new Error('rejected'); return r; })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  function payload(d, source) {
    var o = {
      source: source, form: 'case-study', case_study: slug, case_study_title: title,
      name: d.name, phone: d.phone, reason: d.reason, page: location.href,
      referrer: document.referrer || '', submitted_at: new Date().toISOString()
    };
    var u = utm(); for (var k in u) o[k] = u[k];
    return o;
  }
  function download() {
    if (!pdf) return;
    var a = document.createElement('a');
    a.href = pdf; a.download = ''; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    track('case_study_download');
  }

  // ---- Open ----
  function open(e) {
    if (e) e.preventDefault();
    var known = lsGet();
    if (known && known.name && known.phone) { // returning visitor: download now, still log the lead for this case study
      track('case_study_form_open', { returning: true });
      send(payload({ name: known.name, phone: known.phone, reason: known.reason || '' }, 'case-study-repeat')).catch(function () { /* best effort */ });
      track('case_study_form_submit', { returning: true });
      download();
      return;
    }
    form.hidden = false; done.hidden = true; msg.hidden = true;
    btn.disabled = false; btn.textContent = 'Download case study ↓';
    dlg.showModal();
    track('case_study_form_open', { returning: false });
    var first = form.elements.name; if (first) first.focus();
  }
  document.querySelectorAll('[data-open-case]').forEach(function (b) { b.addEventListener('click', open); });

  // ---- Close ----
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });

  // ---- Validate ----
  function setErr(name, text) {
    var el = form.querySelector('[data-err="' + name + '"]'), f = form.elements[name];
    if (el) { el.textContent = text || ''; el.hidden = !text; }
    if (f) { f.setAttribute('aria-invalid', text ? 'true' : 'false'); if (name === 'phone') f.parentNode.classList.toggle('bad', !!text); }
    return !text;
  }
  function cleanPhone(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (d.length > 10 && d.indexOf('91') === 0) d = d.slice(2);
    if (d.length === 11 && d.charAt(0) === '0') d = d.slice(1);
    return d;
  }
  function validate() {
    var name = form.elements.name.value.trim(), phone = cleanPhone(form.elements.phone.value), reason = form.elements.reason.value;
    var ok = true;
    ok = setErr('name', name.length < 2 ? 'Please enter your name.' : '') && ok;
    ok = setErr('phone', /^[6-9]\d{9}$/.test(phone) ? '' : 'Enter a valid 10-digit mobile number.') && ok;
    ok = setErr('reason', reason ? '' : 'Please choose a reason.') && ok;
    if (!ok) { var bad = form.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); }
    return ok ? { name: name, phone: '+91' + phone, reason: reason } : null;
  }
  form.addEventListener('input', function (e) { if (e.target.name) setErr(e.target.name, ''); });

  // ---- Submit ----
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (form.elements.website.value) return; // honeypot
    var d = validate(); if (!d) return;
    btn.disabled = true; btn.textContent = 'Please wait…'; msg.hidden = true;
    send(payload(d, 'case-study')).then(function () {
      lsSet({ name: d.name, phone: d.phone, reason: d.reason });
      track('case_study_form_submit', { reason: d.reason });
      form.hidden = true; done.hidden = false;
      download();
    }).catch(function () {
      btn.disabled = false; btn.textContent = 'Download case study ↓';
      msg.textContent = 'Sorry, we could not save your details. Please check your connection and try again.';
      msg.hidden = false;
    });
  });

  track('case_study_view');
})();
