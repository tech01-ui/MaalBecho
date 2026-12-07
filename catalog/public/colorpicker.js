// A small visual colour picker: click or drag on the colour box to point at any colour, drag the strip below it to change
// the shade, or type a code. Used in the editor (Design tab) and in the setup wizard.
//   var picker = MBColor.create({ value: '#0f766e', onChange: function (hex) { ... } });  container.appendChild(picker.el);
//   picker.set('#aabbcc');   // change it from outside without calling onChange
(function () {
  'use strict';
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function hsvToHex(h, s, v) {
    var f = function (n) { var k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return '#' + [f(5), f(3), f(1)].map(function (x) { return ('0' + Math.round(x * 255).toString(16)).slice(-2); }).join('');
  }
  function hexToHsv(hex) {
    var r = parseInt(hex.substr(1, 2), 16) / 255, g = parseInt(hex.substr(3, 2), 16) / 255, b = parseInt(hex.substr(5, 2), 16) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, h = 0;
    if (d) { if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return { h: h, s: max ? d / max : 0, v: max };
  }
  function normHex(v) { v = String(v || '').trim(); if (v && v.charAt(0) !== '#') v = '#' + v; return /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : ''; }
  function el(tag, cls) { var n = document.createElement(tag); if (cls) n.className = cls; return n; }

  function create(opts) {
    var hsv = hexToHsv(normHex(opts.value) || '#ed8136');
    var root = el('div', 'cp');
    var area = el('div', 'cp-area'), dot = el('span', 'cp-dot');
    area.tabIndex = 0; area.setAttribute('role', 'slider'); area.setAttribute('aria-label', 'Colour: move to pick shade and brightness');
    area.appendChild(dot);
    var hue = el('div', 'cp-hue'), hdot = el('span', 'cp-hdot');
    hue.tabIndex = 0; hue.setAttribute('role', 'slider'); hue.setAttribute('aria-label', 'Colour family'); hue.setAttribute('aria-valuemin', '0'); hue.setAttribute('aria-valuemax', '360');
    hue.appendChild(hdot);
    var row = el('div', 'cp-row'), chip = el('span', 'cp-chip'), input = el('input');
    input.type = 'text'; input.maxLength = 7; input.placeholder = '#0f766e'; input.spellcheck = false; input.setAttribute('aria-label', 'Colour code');
    row.appendChild(chip); row.appendChild(input);
    if (window.EyeDropper) {
      var eye = el('button', 'cp-eye'); eye.type = 'button'; eye.textContent = 'Pick from screen'; eye.title = 'Click anywhere on your screen to copy its colour';
      eye.addEventListener('click', function () { new window.EyeDropper().open().then(function (r) { var h = normHex(r.sRGBHex); if (h) { setFrom(hexToHsv(h)); fire(); } }, function () { /* cancelled */ }); });
      row.appendChild(eye);
    }
    root.appendChild(area); root.appendChild(hue); root.appendChild(row);

    function hex() { return hsvToHex(hsv.h, hsv.s, hsv.v); }
    function paint(skipInput) {
      var h = hex();
      area.style.backgroundColor = 'hsl(' + Math.round(hsv.h) + ',100%,50%)';
      dot.style.left = (hsv.s * 100) + '%'; dot.style.top = ((1 - hsv.v) * 100) + '%'; dot.style.background = h;
      hdot.style.left = (hsv.h / 360 * 100) + '%'; hdot.style.background = 'hsl(' + Math.round(hsv.h) + ',100%,50%)';
      chip.style.background = h; hue.setAttribute('aria-valuenow', String(Math.round(hsv.h)));
      if (!skipInput) input.value = h;
    }
    function fire() { if (opts.onChange) opts.onChange(hex()); }
    function setFrom(n) { if (n.s === 0 || n.v === 0) n.h = hsv.h; hsv = n; paint(); }

    function drag(node, move) {
      node.addEventListener('pointerdown', function (e) {
        e.preventDefault(); node.focus(); node.setPointerCapture(e.pointerId);
        var go = function (ev) { var r = node.getBoundingClientRect(); move(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)); paint(); fire(); };
        go(e);
        var up = function () { node.removeEventListener('pointermove', go); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); };
        node.addEventListener('pointermove', go); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
      });
    }
    drag(area, function (x, y) { hsv.s = x; hsv.v = 1 - y; });
    drag(hue, function (x) { hsv.h = x * 360; });
    // keyboard: arrows move the pointer
    area.addEventListener('keydown', function (e) {
      var st = e.shiftKey ? 0.1 : 0.02, used = true;
      if (e.key === 'ArrowLeft') hsv.s = clamp(hsv.s - st, 0, 1); else if (e.key === 'ArrowRight') hsv.s = clamp(hsv.s + st, 0, 1);
      else if (e.key === 'ArrowUp') hsv.v = clamp(hsv.v + st, 0, 1); else if (e.key === 'ArrowDown') hsv.v = clamp(hsv.v - st, 0, 1); else used = false;
      if (used) { e.preventDefault(); paint(); fire(); }
    });
    hue.addEventListener('keydown', function (e) {
      var st = e.shiftKey ? 20 : 4, used = true;
      if (e.key === 'ArrowLeft') hsv.h = (hsv.h - st + 360) % 360; else if (e.key === 'ArrowRight') hsv.h = (hsv.h + st) % 360; else used = false;
      if (used) { e.preventDefault(); paint(); fire(); }
    });
    input.addEventListener('input', function () { var h = normHex(input.value); if (h) { hsv = hexToHsv(h); paint(true); fire(); } });
    input.addEventListener('blur', function () { input.value = hex(); });

    paint();
    return { el: root, set: function (h) { var v = normHex(h); if (v) { hsv = hexToHsv(v); paint(); } }, value: hex };
  }
  window.MBColor = { create: create, normHex: normHex };
})();
