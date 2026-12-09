// Small helpers for the tool pages: confirm before risky buttons, copy a link.
(function () {
  'use strict';
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-confirm]');
    if (f && !window.confirm(f.getAttribute('data-confirm'))) e.preventDefault();
  });
  // the site header's menu button (same behaviour as assets/js/site.js on the main site)
  (function () {
    var mb = document.querySelector('.mbhead .menu-btn'), nav = document.getElementById('navlinks');
    if (!mb || !nav) return;
    function setMenu(o) { nav.classList.toggle('open', o); mb.setAttribute('aria-expanded', o ? 'true' : 'false'); }
    mb.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.mbhead')) setMenu(false); });
  })();
  // drop-down menus (user icon, phone menu) close when you click elsewhere or press Escape
  document.addEventListener('click', function (e) {
    [].forEach.call(document.querySelectorAll('details.av[open], details.sitemenu[open]'), function (d) { if (!d.contains(e.target)) d.removeAttribute('open'); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      [].forEach.call(document.querySelectorAll('details[open]'), function (d) { d.removeAttribute('open'); });
      var t = document.getElementById('navt'); if (t) t.checked = false;
    }
    var mb = e.target.closest && e.target.closest('.menubtn');
    if (mb && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); var n = document.getElementById('navt'); if (n) n.checked = !n.checked; }
  });
  // choosing a link in the phone menu closes it
  document.addEventListener('click', function (e) { if (e.target.closest('.side-link')) { var n = document.getElementById('navt'); if (n) n.checked = false; } });
  // pop-ups (one enquiry): open, close, switch to the previous or next one
  document.addEventListener('click', function (e) {
    var o = e.target.closest('[data-open]');
    if (o) { var d = document.getElementById(o.getAttribute('data-open')); if (d && d.showModal) { var cur = o.closest('dialog'); if (cur && cur.open) cur.close(); d.showModal(); } return; }
    var c = e.target.closest('dialog [data-close]'); if (c) { c.closest('dialog').close(); return; }
    if (e.target.matches && e.target.matches('dialog.lead-dlg')) e.target.close(); // a click on the dark area outside the box
  });
  // after saving a note or a status, the same enquiry opens again
  (function () {
    var v = new URLSearchParams(location.search).get('view'); if (!v) return;
    var d = document.getElementById('lead-' + v); if (d && d.showModal) d.showModal();
    try { var u = new URL(location.href); u.searchParams.delete('view'); history.replaceState(null, '', u.pathname + u.search); } catch (x) { /* ignore */ }
  })();
  document.addEventListener('change', function (e) { var s = e.target.closest('select[data-autosubmit]'); if (s && s.form) s.form.submit(); });
  // "Show" next to a password box
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-showpw]'); if (!b) return;
    var i = b.parentNode.querySelector('input'), show = i.type === 'password';
    i.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]'); if (!b) return;
    var url = b.getAttribute('data-copy'), old = b.textContent;
    function ok() { b.textContent = 'Copied ✓'; setTimeout(function () { b.textContent = old; }, 1800); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, function () {});
    else { var t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (x) { /* ignore */ } t.remove(); }
  });
})();
