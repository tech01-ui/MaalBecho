// Shared small behaviours for maalbecho.com pages (home, blog, case studies).
(function () {
  'use strict';

  var yr = document.getElementById('year'); if (yr) yr.textContent = new Date().getFullYear();

  // Mobile menu.
  var mb = document.querySelector('.menu-btn'), nav = document.getElementById('navlinks');
  if (mb && nav) {
    function setMenu(o) { nav.classList.toggle('open', o); mb.setAttribute('aria-expanded', o ? 'true' : 'false'); }
    mb.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
    document.addEventListener('click', function (e) { if (!e.target.closest('header')) setMenu(false); });
  }

  // Hide the mobile "Discuss my business" bar while the enquiry form is on screen.
  var form = document.getElementById('enquire');
  if (form && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { document.body.classList.toggle('form-visible', e[0].isIntersecting); }).observe(form);
  }

  // "Copy link" buttons on blog posts.
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]');
    if (!b) return;
    var url = b.getAttribute('data-copy'), old = b.textContent;
    function ok() { b.textContent = 'Copied ✓'; setTimeout(function () { b.textContent = old; }, 1800); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, function () {});
    else { var t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (x) {} t.remove(); }
  });

  // Blog / case-study CTA clicks → dataLayer (wire to GA4/Ads in GTM).
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-cta]');
    if (a) (window.dataLayer = window.dataLayer || []).push({ event: 'cta_click', cta_location: a.getAttribute('data-cta') });
  });
})();
