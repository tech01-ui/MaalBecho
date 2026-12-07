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
    var url = b.getAttribute('data-copy'), old = b.textContent, icon = !!b.querySelector('svg');
    function ok() {
      if (icon) { b.classList.add('copied'); setTimeout(function () { b.classList.remove('copied'); }, 1800); return; } // icon button: small "Copied" tip
      b.textContent = 'Copied ✓'; setTimeout(function () { b.textContent = old; }, 1800);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, function () {});
    else { var t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (x) {} t.remove(); }
  });

  // Blog / case-study CTA clicks → dataLayer (wire to GA4/Ads in GTM).
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-cta]');
    if (a) (window.dataLayer = window.dataLayer || []).push({ event: 'cta_click', cta_location: a.getAttribute('data-cta') });
  });
  // Home page "Trusted by" strip: repeat the names to fill the row, then CSS scrolls exactly one set.
  var clients = document.querySelector('.clients');
  if (clients && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    var rows = [].slice.call(clients.querySelectorAll('.marquee'));
    var build = function () {
      rows.forEach(function (row) {
        var track = row.querySelector('.marquee-track');
        [].slice.call(track.querySelectorAll('[data-clone]')).forEach(function (n) { n.remove(); });
        row.classList.add('js');
        var items = [].slice.call(track.children);
        var set = track.scrollWidth;                     // width of one set (margins included)
        var copies = Math.max(1, Math.ceil(row.clientWidth * 2 / set));
        for (var c = 0; c < copies; c++) items.forEach(function (li) {
          var k = li.cloneNode(true); k.setAttribute('aria-hidden', 'true'); k.setAttribute('data-clone', ''); track.appendChild(k);
        });
        track.style.setProperty('--shift', set + 'px');
        track.style.setProperty('--dur', Math.round(set / 40) + 's'); // ~40px per second
      });
    };
    build();
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(build, 200); });
  }
})();
