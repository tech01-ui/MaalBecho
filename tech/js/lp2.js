/* Maalbecho /tech/ — small, dependency-free behaviour.
   Mobile menu · scroll reveal · process timeline · FAQ accordion · sticky CTA · CTA tracking. */
(function () {
  'use strict';
  var d = document, w = window;
  var dl = (w.dataLayer = w.dataLayer || []);

  /* CTA tracking — same event shape as the main site (cta_click + cta_location),
     with a distinct location per CTA so GTM can tell /tech/ apart from /lp/. */
  d.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('[data-cta]') : null;
    if (a) dl.push({ event: 'cta_click', cta_location: a.getAttribute('data-cta'), page: 'tech' });
  });

  /* Keyboard guard: the third-party Leadzam widget listens for Enter on the whole
     document and cancels it, which stops Enter from activating buttons and links
     elsewhere on the page. Keep Enter on our own controls away from it. This script
     loads before the widget, so this capture listener runs first. */
  w.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.closest) return;
    if (e.target.closest('button, a[href]') && !e.target.closest('.formbox')) e.stopImmediatePropagation();
  }, true);

  /* Mobile menu */
  var hdr = d.getElementById('top');
  var btn = d.getElementById('menuBtn');
  var nav = d.getElementById('nav');
  if (hdr && btn && nav) {
    var setMenu = function (open, restoreFocus) {
      hdr.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (!open && restoreFocus) btn.focus();
    };
    btn.addEventListener('click', function () {
      setMenu(!hdr.classList.contains('open'));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && hdr.classList.contains('open')) setMenu(false, true);
    });
    d.addEventListener('click', function (e) {
      if (hdr.classList.contains('open') && !hdr.contains(e.target)) setMenu(false);
    });
    var mq = w.matchMedia('(min-width: 900px)');
    var onMq = function () { if (mq.matches) setMenu(false); };
    if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
  }

  /* Scroll reveal + process timeline */
  var reveals = [].slice.call(d.querySelectorAll('.reveal'));
  var timeline = d.getElementById('timeline');
  if ('IntersectionObserver' in w) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });
    if (timeline) io.observe(timeline);
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
    if (timeline) timeline.classList.add('in');
  }

  /* FAQ accordion (button + aria-expanded + labelled region) */
  d.querySelectorAll('.faq-q').forEach(function (q) {
    q.addEventListener('click', function () {
      var item = q.closest('.faq-item');
      var open = !item.classList.contains('open');
      item.classList.toggle('open', open);
      q.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });

  /* Mobile sticky CTA: show once the hero CTA has scrolled away, hide near the form */
  var sticky = d.getElementById('stickyCta');
  var heroCta = d.getElementById('heroCta');
  var contact = d.getElementById('contact');
  if (sticky && heroCta && contact && 'IntersectionObserver' in w) {
    var heroGone = false, contactIn = false;
    var apply = function () {
      var show = heroGone && !contactIn;
      sticky.classList.toggle('show', show);
      sticky.setAttribute('aria-hidden', show ? 'false' : 'true');
      sticky.tabIndex = show ? 0 : -1;
    };
    new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      heroGone = !e.isIntersecting && e.boundingClientRect.top < 0;
      apply();
    }).observe(heroCta);
    new IntersectionObserver(function (es) {
      contactIn = es[es.length - 1].isIntersecting;
      apply();
    }, { threshold: 0.15 }).observe(contact);
  }

  /* Background videos (hero panel): fetched only after the page has
     loaded, played only while on screen. Skipped for reduced-motion and data-saver users, who keep the still poster. */
  var calm = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saver = w.navigator && w.navigator.connection && w.navigator.connection.saveData;
  var vids = d.querySelectorAll('.hero-video');
  if (vids.length && 'IntersectionObserver' in w && !calm && !saver) {
    var arm = function () {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          var v = e.target.querySelector('video');
          if (e.isIntersecting) {
            if (!v.getAttribute('src')) v.setAttribute('src', v.getAttribute('data-src'));
            var p = v.play(); if (p && p.catch) p.catch(function () {});
          } else { v.pause(); }
        });
      }, { rootMargin: '150px' });
      Array.prototype.forEach.call(vids, function (v) {
        v.addEventListener('playing', function () { v.classList.add('on'); });
        io.observe(v.parentNode);
      });
    };
    if (d.readyState === 'complete') arm(); else w.addEventListener('load', arm);
  }

  /* Running strip of project names: repeat the list to fill the row, CSS scrolls exactly one set. */
  var strip = d.querySelector('.strip .marquee');
  if (strip && !calm) {
    var track = strip.querySelector('.marquee-track');
    var buildStrip = function () {
      Array.prototype.forEach.call(track.querySelectorAll('[data-clone]'), function (n) { n.remove(); });
      strip.classList.add('js');
      var items = Array.prototype.slice.call(track.children);
      var set = track.scrollWidth;
      var copies = Math.max(1, Math.ceil(strip.clientWidth * 2 / set));
      for (var c = 0; c < copies; c++) items.forEach(function (li) {
        var k = li.cloneNode(true); k.setAttribute('aria-hidden', 'true'); k.setAttribute('data-clone', ''); track.appendChild(k);
      });
      track.style.setProperty('--shift', set + 'px');
      track.style.setProperty('--dur', Math.max(20, Math.round(set / 40)) + 's');
    };
    buildStrip();
    var st; w.addEventListener('resize', function () { clearTimeout(st); st = setTimeout(buildStrip, 200); });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(buildStrip);
  }

  /* Services: auto-scrolling slider; "View all services" shows the full grid (scroll stops), "Close" brings the slider back. */
  var slider = d.getElementById('svc-slider'), grid = d.getElementById('svc-grid'), more = d.getElementById('svcMore');
  if (slider && grid && more) {
    var originals = Array.prototype.slice.call(grid.querySelectorAll('.svc'));
    var open = false;
    var clearClones = function () { Array.prototype.forEach.call(grid.querySelectorAll('[data-clone]'), function (n) { n.remove(); }); };
    // Repeat the cards once so the loop is seamless; CSS moves the track by exactly one set.
    var buildSlider = function () {
      if (open) return;
      clearClones();
      if (calm) return;
      originals.forEach(function (c) {
        var k = c.cloneNode(true);
        k.removeAttribute('id'); k.setAttribute('aria-hidden', 'true'); k.setAttribute('data-clone', '');
        Array.prototype.forEach.call(k.querySelectorAll('a'), function (a) { a.setAttribute('tabindex', '-1'); });
        grid.appendChild(k);
      });
      var clones = grid.querySelectorAll('[data-clone]');
      var set = clones[0].offsetLeft - originals[0].offsetLeft;
      grid.style.setProperty('--shift', set + 'px');
      grid.style.setProperty('--dur', Math.max(30, Math.round(set / 50)) + 's');
    };
    var showSlider = function () {
      open = false;
      slider.setAttribute('data-mode', 'slide');
      if (calm) slider.setAttribute('data-calm', '');
      slider.scrollLeft = 0;
      buildSlider();
      more.textContent = 'View all services';
      more.setAttribute('aria-expanded', 'false');
    };
    var showAll = function () {
      open = true;
      clearClones();
      slider.removeAttribute('data-mode');
      slider.removeAttribute('data-calm');
      grid.style.removeProperty('--shift');
      more.textContent = 'Close';
      more.setAttribute('aria-expanded', 'true');
    };
    showSlider();
    more.hidden = false;
    more.addEventListener('click', function () {
      var before = more.getBoundingClientRect().top;
      if (open) showSlider(); else showAll();
      // keep the button where it was on screen so the page does not jump when the grid collapses
      var after = more.getBoundingClientRect().top;
      if (Math.abs(after - before) > 1) w.scrollBy(0, after - before);
    });
    // after tabbing through a card the slider may have been nudged sideways; put it back
    slider.addEventListener('focusout', function () { if (!open && !calm) slider.scrollLeft = 0; });
    var rt; w.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(buildSlider, 200); });
    // Deep links to a card (e.g. #svc-7) open the full grid first.
    var openHash = function () { if (/^#svc-\d+$/.test(w.location.hash)) { if (!open) showAll(); var t = d.querySelector(w.location.hash); if (t) t.scrollIntoView(); } };
    openHash(); w.addEventListener('hashchange', openHash);
  }
})();
