// Shared by the editor and the setup screens: shrink big photos in the browser before upload, and name products from file names.
(function () {
  'use strict';
  var MAX_SIDE = 2000, SKIP_BELOW = 1.5 * 1024 * 1024;

  /** Resolves with a File that is small enough to upload quickly (the original when it is already small or cannot be shrunk). */
  function shrink(file) {
    return new Promise(function (resolve) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !window.createImageBitmap || !HTMLCanvasElement.prototype.toBlob) return resolve(file);
      window.createImageBitmap(file).then(function (bmp) {
        var big = Math.max(bmp.width, bmp.height) > MAX_SIDE;
        if (!big && file.size <= SKIP_BELOW) { if (bmp.close) bmp.close(); return resolve(file); }
        var k = big ? MAX_SIDE / Math.max(bmp.width, bmp.height) : 1;
        var c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        if (bmp.close) bmp.close();
        var type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        c.toBlob(function (b) {
          if (!b || b.size >= file.size) return resolve(file);
          resolve(new File([b], file.name.replace(/\.\w+$/, '') + (type === 'image/png' ? '.png' : '.jpg'), { type: type }));
        }, type, 0.9);
      }, function () { resolve(file); });
    });
  }

  /** "steel-pipes_01.jpg" -> "Steel pipes 01"; camera names (IMG_1234, DSC0001, WhatsApp Image…) -> '' */
  function nameFrom(file) {
    var n = file.name.replace(/\.[^.]+$/, '').replace(/[-_.]+/g, ' ').replace(/\s+/g, ' ').trim();
    var camera = /^(img|dsc|dscn|pxl|image|photo|whatsapp image|screenshot|vid|mvimg)\b/i.test(n) && /\d{3,}/.test(n);
    if (!n || camera || /^\d+$/.test(n)) return '';
    return (n.charAt(0).toUpperCase() + n.slice(1)).slice(0, 80);
  }

  /** Runs fn(item) for every item, `limit` at a time. Results keep the order of the items; each is {ok, value|error}. */
  function pool(items, limit, fn, onProgress) {
    var out = new Array(items.length), next = 0, done = 0;
    return new Promise(function (resolve) {
      if (!items.length) return resolve(out);
      function run() {
        if (next >= items.length) return;
        var i = next++;
        Promise.resolve().then(function () { return fn(items[i], i); })
          .then(function (v) { out[i] = { ok: true, value: v }; }, function (e) { out[i] = { ok: false, error: (e && e.message) || 'Upload failed.' }; })
          .then(function () { done++; if (onProgress) onProgress(done, items.length); if (done === items.length) resolve(out); else run(); });
      }
      for (var k = 0; k < Math.min(limit, items.length); k++) run();
    });
  }

  window.MBImg = { shrink: shrink, nameFrom: nameFrom, pool: pool, MAX_BYTES: 10 * 1024 * 1024 };
})();
