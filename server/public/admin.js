// Admin panel behaviour: visual editor, slug, counters, SEO preview, image uploads, confirmations.
(function () {
  'use strict';

  // Confirm dialogs for destructive forms.
  document.addEventListener('submit', function (e) {
    var msg = e.target.getAttribute && e.target.getAttribute('data-confirm');
    if (msg && !confirm(msg)) e.preventDefault();
  });

  var form = document.getElementById('postForm');
  if (!form || !window.Quill) return;
  var csrf = form.getAttribute('data-csrf');
  var $ = function (id) { return document.getElementById(id); };

  function slugify(s) {
    return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  }
  function upload(file) {
    var fd = new FormData(); fd.append('image', file);
    return fetch('/admin/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: fd, credentials: 'same-origin' })
      .then(function (r) { return r.json().catch(function () { return { error: 'Upload failed.' }; }); })
      .then(function (j) { if (j.error) throw new Error(j.error); return j; });
  }

  // ---- Visual editor ----
  var quill = new Quill('#editor', {
    theme: 'snow', placeholder: 'Write your article here…',
    modules: { toolbar: { container: [[{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], ['blockquote', 'link', 'image'], ['clean']],
      handlers: { image: pickImage } } }
  });
  var initial = $('initialBody').value;
  if (initial) quill.setContents(quill.clipboard.convert({ html: initial }), 'silent');
  var dirty = false;
  quill.on('text-change', function (d, o, source) { if (source === 'user') dirty = true; });
  form.addEventListener('input', function () { dirty = true; });

  function pickImage() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp,image/gif';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var alt = prompt('Describe this image in a few words (helps SEO and screen readers):', '') || '';
      var range = quill.getSelection(true);
      upload(f).then(function (j) {
        quill.insertEmbed(range.index, 'image', j.src, 'user');
        if (alt) quill.formatText(range.index, 1, 'alt', alt, 'user');
        quill.setSelection(range.index + 1, 0, 'silent');
      }).catch(function (e) { alert(e.message); });
    };
    inp.click();
  }

  // ---- Slug ----
  var title = $('title'), slug = $('slug'), hint = $('slugHint').querySelector('b');
  var slugTouched = !!slug.value;
  slug.addEventListener('input', function () { slugTouched = true; hint.textContent = slugify(slug.value) || 'your-title'; serp(); });
  title.addEventListener('input', function () { if (!slugTouched) { slug.value = slugify(title.value); hint.textContent = slug.value || 'your-title'; } serp(); });

  // ---- Counters + search-result preview ----
  var ex = $('excerpt'), st = $('seoTitle'), sd = $('seoDesc');
  function count(el, out, ideal) { var n = el.value.length; out.textContent = n + ' / ' + ideal; out.className = 'count' + (n > ideal ? ' over' : ''); }
  function serp() {
    count(ex, $('exCount'), 160); count(st, $('stCount'), 60); count(sd, $('sdCount'), 160);
    $('serpTitle').textContent = (st.value || title.value || 'Post title') + ' | Maalbecho';
    $('serpDesc').textContent = (sd.value || ex.value || 'Short summary appears here.').slice(0, 160);
    $('serpSlug').textContent = slugify(slug.value) || slugify(title.value) || 'your-title';
  }
  [ex, st, sd].forEach(function (el) { el.addEventListener('input', serp); });
  serp();

  // ---- Cover image ----
  var coverPath = $('coverPath'), coverBox = $('coverBox'), coverImg = $('coverImg'), coverFile = $('coverFile');
  coverFile.addEventListener('change', function () {
    var f = coverFile.files[0]; if (!f) return;
    upload(f).then(function (j) { coverPath.value = j.src; coverImg.src = j.src; coverBox.hidden = false; dirty = true; })
      .catch(function (e) { alert(e.message); }).then(function () { coverFile.value = ''; });
  });
  $('coverRemove').addEventListener('click', function () { coverPath.value = ''; coverBox.hidden = true; dirty = true; });

  // ---- Submit ----
  form.addEventListener('submit', function () {
    dirty = false;
    var hasImg = quill.root.querySelector('img');
    $('bodyHtml').value = (quill.getText().trim() === '' && !hasImg) ? '' : quill.getSemanticHTML();
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
