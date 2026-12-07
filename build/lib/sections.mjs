// Page builder sections: the non-technical way to build an article. Each section type has
//  - a field schema (the admin forms are generated from it, so the editor never needs code),
//  - sample content (new sections start filled in, so people see what they get),
//  - a renderer that turns the form values into inline-styled HTML.
// Everything the writer types is normalised (types, lengths, links) and escaped, and the final HTML still goes
// through sanitizeRich, so a section can never run script or break the layout.

import { sanitize } from './content.mjs';
import { sanitizeRich, wrapFull } from './htmlblock.mjs';

export const MAX_SECTIONS = 60;
const C = { navy: '#12283d', orange: '#ed8136', cream: '#faf7f2', muted: '#607080', line: '#dce3e8', white: '#ffffff' };

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lines = s => esc(s).replace(/\r?\n/g, '<br>');

// ---------------------------------------------------------------- cleaning
const ctl = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
export const cleanText = (v, max = 200) => String(v ?? '').replace(ctl, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
export const cleanMulti = (v, max = 1500) => String(v ?? '').replace(ctl, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
export function cleanLink(v) {
  const s = String(v ?? '').trim();
  if (/^https?:\/\/[^\s"'<>]{1,500}$/i.test(s)) return s;
  if (/^\/(?!\/)[^\s"'<>]{0,500}$/.test(s)) return s;
  if (/^mailto:[^\s"'<>]{3,200}$/i.test(s)) return s;
  if (/^tel:\+?[\d\s-]{5,20}$/i.test(s)) return s;
  return '';
}
const cleanImg = v => { const s = String(v ?? '').trim(); return /^(?:https:\/\/[^\s"'<>]{1,500}|\/uploads\/[\w\-./]{1,200})$/.test(s) ? s : ''; };

export function videoEmbed(url) {
  const s = String(url ?? '').trim();
  let m = s.match(/^https?:\/\/(?:www\.|m\.)?youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]{11})/i) || s.match(/^https?:\/\/youtu\.be\/([\w-]{11})/i) || s.match(/^https?:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/i);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  m = s.match(/^https?:\/\/(?:www\.)?vimeo\.com\/(\d{6,12})/i) || s.match(/^https?:\/\/player\.vimeo\.com\/video\/(\d{6,12})/i);
  return m ? `https://player.vimeo.com/video/${m[1]}` : '';
}

// ---------------------------------------------------------------- schema
// Field kinds: text, textarea, rich, select, link, image (src + alt), list (repeatable group), grid (table cells), code, video
const LINK_HELP = 'A full web address (https://…), a page on this site (/case-studies/) or an email (mailto:you@company.com).';
const BTN_STYLES = [['orange', 'Orange'], ['navy', 'Dark blue']];

export const SECTION_TYPES = [
  { id: 'text', label: 'Text', icon: 'T', desc: 'Paragraphs, headings and lists', fields: [{ k: 'rich', name: 'html', label: 'Your text', max: 30000 }],
    sample: { html: '<h2>Your heading</h2><p>Write your text here. Use the toolbar for headings, bold, links and lists.</p>' } },
  { id: 'image', label: 'Image', icon: '▣', desc: 'A picture with a caption', fields: [
    { k: 'image', name: 'src', altName: 'alt', label: 'Picture' },
    { k: 'text', name: 'caption', label: 'Caption (optional)', max: 160 },
    { k: 'select', name: 'size', label: 'Size', options: [['full', 'Full width'], ['medium', 'Medium'], ['small', 'Small']] },
    { k: 'select', name: 'align', label: 'Position', options: [['center', 'Centre'], ['left', 'Left'], ['right', 'Right']] }],
    sample: { src: '', alt: '', caption: '', size: 'full', align: 'center' } },
  { id: 'cta', label: 'Call-to-action banner', icon: '➜', desc: 'A big banner with a button', fields: [
    { k: 'text', name: 'heading', label: 'Heading', max: 100 }, { k: 'textarea', name: 'text', label: 'Short text', max: 300, rows: 2 },
    { k: 'text', name: 'button', label: 'Button text', max: 40 }, { k: 'link', name: 'link', label: 'Button link', max: 300, help: LINK_HELP },
    { k: 'select', name: 'style', label: 'Colour', options: [['navy', 'Dark blue'], ['orange', 'Orange'], ['cream', 'Light']] }],
    sample: { heading: 'Want more distributors in new cities?', text: 'Talk to our team about a plan for your business.', button: 'Talk to us', link: '/#enquire', style: 'navy' } },
  { id: 'faq', label: 'FAQ', icon: '?', desc: 'Questions and answers that open and close', fields: [
    { k: 'text', name: 'title', label: 'Section heading (optional)', max: 100 },
    { k: 'list', name: 'items', label: 'Questions', itemLabel: 'Question', min: 1, max: 20, fields: [{ k: 'text', name: 'q', label: 'Question', max: 200 }, { k: 'textarea', name: 'a', label: 'Answer', max: 1500, rows: 3 }], sampleItem: { q: '', a: '' } }],
    sample: { title: 'Frequently asked questions', items: [{ q: 'First question?', a: 'The answer goes here.' }, { q: 'Second question?', a: 'The answer goes here.' }] } },
  { id: 'callout', label: 'Callout box', icon: '❝', desc: 'Highlight a key point', fields: [
    { k: 'text', name: 'title', label: 'Title', max: 100 }, { k: 'textarea', name: 'text', label: 'Text', max: 800, rows: 3 },
    { k: 'select', name: 'style', label: 'Colour', options: [['cream', 'Light'], ['navy', 'Dark blue'], ['orange', 'Orange']] }],
    sample: { title: 'Key takeaway', text: 'One or two sentences that sum up the main point of this section.', style: 'cream' } },
  { id: 'stats', label: 'Stat cards', icon: '#', desc: '2 to 4 big numbers', fields: [
    { k: 'list', name: 'items', label: 'Cards', itemLabel: 'Card', min: 2, max: 4, fields: [{ k: 'text', name: 'number', label: 'Number', max: 20 }, { k: 'text', name: 'label', label: 'Label', max: 60 }], sampleItem: { number: '', label: '' } }],
    sample: { items: [{ number: '3x', label: 'more enquiries' }, { number: '45 days', label: 'to the first dealer' }, { number: '28', label: 'cities covered' }] } },
  { id: 'steps', label: 'Steps', icon: '1.', desc: 'A numbered how-to', fields: [
    { k: 'text', name: 'title', label: 'Section heading (optional)', max: 100 },
    { k: 'list', name: 'items', label: 'Steps', itemLabel: 'Step', min: 1, max: 8, fields: [{ k: 'text', name: 'title', label: 'Step title', max: 100 }, { k: 'textarea', name: 'text', label: 'Details', max: 400, rows: 2 }], sampleItem: { title: '', text: '' } }],
    sample: { title: 'How it works', items: [{ title: 'First step', text: 'What to do first.' }, { title: 'Second step', text: 'What to do next.' }, { title: 'Third step', text: 'How to finish.' }] } },
  { id: 'table', label: 'Table', icon: '▦', desc: 'Rows and columns', fields: [
    { k: 'text', name: 'caption', label: 'Table title (optional)', max: 100 },
    { k: 'grid', name: 'rows', label: 'Table (first row is the heading)', maxRows: 20, maxCols: 6 }],
    sample: { caption: '', rows: [['Option', 'Best for', 'Cost'], ['First option', 'Small teams', 'Low'], ['Second option', 'Large teams', 'High']] } },
  { id: 'quote', label: 'Quote', icon: '“', desc: 'A highlighted quote', fields: [{ k: 'textarea', name: 'text', label: 'Quote', max: 400, rows: 3 }, { k: 'text', name: 'author', label: 'Who said it (optional)', max: 100 }],
    sample: { text: 'A short quote that is worth remembering.', author: '' } },
  { id: 'button', label: 'Button', icon: '▭', desc: 'A single button link', fields: [
    { k: 'text', name: 'label', label: 'Button text', max: 40 }, { k: 'link', name: 'link', label: 'Link', max: 300, help: LINK_HELP },
    { k: 'select', name: 'style', label: 'Colour', options: BTN_STYLES }, { k: 'select', name: 'align', label: 'Position', options: [['center', 'Centre'], ['left', 'Left'], ['right', 'Right']] }],
    sample: { label: 'Talk to us', link: '/#enquire', style: 'orange', align: 'center' } },
  { id: 'media', label: 'Image with text', icon: '◧', desc: 'Picture next to text', fields: [
    { k: 'image', name: 'src', altName: 'alt', label: 'Picture' }, { k: 'rich', name: 'html', label: 'Text', max: 8000 },
    { k: 'select', name: 'side', label: 'Picture on the', options: [['left', 'Left'], ['right', 'Right']] }],
    sample: { src: '', alt: '', html: '<h3>Heading</h3><p>Write a few lines next to the picture.</p>', side: 'left' } },
  { id: 'video', label: 'Video', icon: '▶', desc: 'YouTube or Vimeo', fields: [{ k: 'video', name: 'url', label: 'Video link', max: 200, help: 'Paste a YouTube or Vimeo address.' }], sample: { url: '' } },
  { id: 'divider', label: 'Divider line', icon: '―', desc: 'A thin line between parts', fields: [], sample: {} },
  { id: 'html', label: 'Custom HTML', icon: '</>', desc: 'For people who know HTML', fields: [{ k: 'code', name: 'code', label: 'HTML with inline CSS', max: 100000 }], sample: { code: '' } },
];
const TYPE = Object.fromEntries(SECTION_TYPES.map(t => [t.id, t]));

// ---------------------------------------------------------------- normalise (never trust the browser)
function normField(f, raw, depth = 0) {
  switch (f.k) {
    case 'text': return cleanText(raw, f.max);
    case 'textarea': return cleanMulti(raw, f.max);
    case 'rich': return String(raw ?? '').slice(0, f.max);
    case 'code': return String(raw ?? '').slice(0, f.max);
    case 'link': return cleanLink(raw);
    case 'video': return cleanText(raw, f.max);
    case 'select': { const ok = f.options.map(o => o[0]); return ok.includes(raw) ? raw : ok[0]; }
    case 'image': return cleanImg(raw);
    case 'list': {
      const arr = Array.isArray(raw) ? raw.slice(0, f.max) : [];
      return arr.filter(x => x && typeof x === 'object').map(it => Object.fromEntries(f.fields.map(sf => [sf.name, normField(sf, it[sf.name], depth + 1)])));
    }
    case 'grid': {
      const rows = (Array.isArray(raw) ? raw : []).slice(0, f.maxRows).map(r => (Array.isArray(r) ? r : []).slice(0, f.maxCols).map(c => cleanText(c, 300)));
      const w = Math.max(0, ...rows.map(r => r.length));
      return rows.map(r => Array.from({ length: w }, (_, i) => r[i] ?? ''));
    }
    default: return '';
  }
}
/** JSON string or array in -> { sections: [{type, data}], errors: string[] }. Unknown types are dropped. */
export function normalizeSections(input) {
  const errors = [];
  let arr = input;
  if (typeof input === 'string') { try { arr = JSON.parse(input || '[]'); } catch { return { sections: [], errors: ['The page builder data could not be read. Reload the page and try again.'] }; } }
  if (!Array.isArray(arr)) return { sections: [], errors: ['The page builder data was not a list of sections.'] };
  if (arr.length > MAX_SECTIONS) errors.push(`An article can have at most ${MAX_SECTIONS} sections (it has ${arr.length}).`);
  const sections = [];
  for (const s of arr.slice(0, MAX_SECTIONS)) {
    const t = s && TYPE[s.type]; if (!t) continue;
    const d = s.data && typeof s.data === 'object' ? s.data : {};
    const data = {};
    for (const f of t.fields) { data[f.name] = normField(f, d[f.name]); if (f.k === 'image') data[f.altName] = cleanText(d[f.altName], 160); }
    sections.push({ type: t.id, data });
  }
  return { sections, errors };
}

// ---------------------------------------------------------------- renderers (inline CSS only; values are fixed or escaped)
const h2 = t => (t ? `<h2 style="color:${C.navy}">${esc(t)}</h2>` : '');
const BTN = (label, link, style) => `<a href="${esc(link)}" style="display:inline-block;background-color:${style === 'navy' ? C.navy : C.orange};color:${style === 'navy' ? C.white : C.navy};padding:12px 24px;border-radius:7px;font-weight:700;text-decoration:none">${esc(label)}</a>`;
const IMG = (src, alt, extra = '') => `<img src="${esc(src)}" alt="${esc(alt)}" style="max-width:100%;border-radius:10px${extra}" />`;
const richHtml = html => sanitize(String(html ?? '').replace(/&nbsp;/g, ' '));

const RENDER = {
  text: d => richHtml(d.html),
  image: d => {
    if (!d.src) return '';
    const w = { full: '', medium: ';width:70%', small: ';width:40%' }[d.size] ?? '';
    return `<figure style="margin:28px 0;text-align:${d.align}">${IMG(d.src, d.alt, w)}${d.caption ? `<figcaption style="font-size:14px;color:${C.muted};margin:8px 0 0 0">${esc(d.caption)}</figcaption>` : ''}</figure>`;
  },
  cta: d => {
    const s = { navy: [C.navy, C.white, C.line, 'orange', ''], orange: [C.orange, C.navy, C.navy, 'navy', ''], cream: [C.cream, C.navy, C.muted, 'orange', `;border:1px solid ${C.line}`] }[d.style];
    return `<div style="background-color:${s[0]};padding:28px;border-radius:14px;text-align:center;margin:28px 0${s[4]}">` +
      (d.heading ? `<h3 style="margin:0 0 10px 0;color:${s[1]};font-size:24px">${esc(d.heading)}</h3>` : '') +
      (d.text ? `<p style="margin:0 0 18px 0;color:${s[2]}">${lines(d.text)}</p>` : '') +
      (d.button && d.link ? BTN(d.button, d.link, s[3]) : '') + '</div>';
  },
  faq: d => h2(d.title) + d.items.filter(i => i.q).map(i => `<details style="border-bottom:1px solid ${C.line};padding:14px 0"><summary style="font-weight:700;color:${C.navy}">${esc(i.q)}</summary><p style="margin:10px 0 0 0">${lines(i.a)}</p></details>`).join(''),
  callout: d => {
    const s = { cream: [C.cream, C.navy, C.navy], navy: [C.navy, C.white, C.white], orange: [C.orange, C.navy, C.navy] }[d.style];
    return `<div style="background-color:${s[0]};border-left:4px solid ${d.style === 'orange' ? C.navy : C.orange};padding:18px 22px;border-radius:8px;margin:24px 0">` +
      (d.title ? `<h3 style="margin:0 0 8px 0;color:${s[1]};font-size:20px">${esc(d.title)}</h3>` : '') + (d.text ? `<p style="margin:0;color:${s[2]}">${lines(d.text)}</p>` : '') + '</div>';
  },
  stats: d => `<div style="display:flex;flex-wrap:wrap;gap:16px;margin:24px 0">${d.items.filter(i => i.number || i.label).map(i =>
    `<div style="flex:1 1 180px;background-color:${C.navy};color:${C.white};padding:20px;border-radius:12px;text-align:center"><div style="font-size:34px;font-weight:700;color:${C.orange}">${esc(i.number)}</div><div style="font-size:15px">${esc(i.label)}</div></div>`).join('')}</div>`,
  steps: d => h2(d.title) + `<div style="margin:24px 0">${d.items.filter(i => i.title || i.text).map((i, n) =>
    `<div style="display:flex;align-items:flex-start;gap:14px;margin:0 0 16px 0"><div style="flex:0 0 36px;width:36px;line-height:36px;border-radius:50%;background-color:${C.orange};color:${C.navy};font-weight:700;text-align:center">${n + 1}</div><div style="flex:1 1 200px"><div style="font-weight:700;color:${C.navy};font-size:18px">${esc(i.title)}</div>${i.text ? `<div style="margin:4px 0 0 0">${lines(i.text)}</div>` : ''}</div></div>`).join('')}</div>`,
  table: d => {
    if (!d.rows.length || !d.rows[0].length) return '';
    const cell = (tag, c, n) => `<${tag}${tag === 'th' ? ' scope="col"' : ''} style="${tag === 'th' ? `background-color:${C.navy};color:${C.white};` : n % 2 ? `background-color:${C.cream};` : ''}padding:10px 12px;text-align:left;border:1px solid ${C.line}">${esc(c)}</${tag}>`;
    const [head, ...body] = d.rows;
    return `<table style="width:100%;border-collapse:collapse;margin:24px 0">${d.caption ? `<caption style="text-align:left;font-weight:700;padding:0 0 8px 0">${esc(d.caption)}</caption>` : ''}` +
      `<thead><tr>${head.map(c => cell('th', c)).join('')}</tr></thead>${body.length ? `<tbody>${body.map((r, n) => `<tr>${r.map(c => cell('td', c, n)).join('')}</tr>`).join('')}</tbody>` : ''}</table>`;
  },
  quote: d => (d.text ? `<blockquote style="margin:24px 0;padding:6px 0 6px 20px;border-left:3px solid ${C.orange};font-size:20px;color:${C.navy}">${lines(d.text)}${d.author ? `<div style="font-size:15px;color:${C.muted};margin:8px 0 0 0">${esc(d.author)}</div>` : ''}</blockquote>` : ''),
  button: d => (d.label && d.link ? `<p style="text-align:${d.align};margin:24px 0">${BTN(d.label, d.link, d.style)}</p>` : ''),
  media: d => {
    if (!d.src) return richHtml(d.html);
    const pic = `<div style="flex:1 1 260px">${IMG(d.src, d.alt)}</div>`, txt = `<div style="flex:2 1 300px">${richHtml(d.html)}</div>`;
    return `<div style="display:flex;flex-wrap:wrap;gap:20px;align-items:center;margin:28px 0">${d.side === 'right' ? txt + pic : pic + txt}</div>`;
  },
  video: d => { const u = videoEmbed(d.url); return u ? `<div style="margin:28px 0"><iframe src="${esc(u)}" style="width:100%;aspect-ratio:16/9;border:0" allowfullscreen></iframe></div>` : ''; },
  divider: () => `<hr style="border:0;border-top:1px solid ${C.line};margin:32px 0" />`,
  html: d => sanitizeRich(d.code, { lenient: true }).html,
};

/** Normalised sections -> one HTML string (not yet sanitised as a whole; callers run sanitizeRich on it). */
export const compileSections = sections => sections.map(s => RENDER[s.type](s.data)).filter(Boolean).join('\n');

/** Sections that have nothing to show yet (e.g. an image without a picture, a button without a link): used for gentle warnings in the editor. */
export function emptyNotes(sections) {
  const notes = [];
  sections.forEach((s, i) => {
    const n = i + 1, t = TYPE[s.type].label;
    if (!RENDER[s.type](s.data).trim()) notes.push(`Section ${n} (${t}) is empty and will not appear.`);
    else if (s.type === 'cta' && s.data.button && !s.data.link) notes.push(`Section ${n} (${t}): the button needs a link, so it was left out.`);
    else if (s.type === 'image' && !s.data.alt) notes.push(`Section ${n} (${t}): add a short picture description (helps SEO and screen readers).`);
  });
  return notes;
}

/** Stored sections JSON -> the HTML that is saved in body_html (same steps as saving a post). */
export function compileStored(json) {
  const { sections } = normalizeSections(json);
  return sections.length ? wrapFull(sanitizeRich(compileSections(sections)).html) : '';
}

/** Does this post show its own CTA banner? Then the standard one at the end of the page is redundant (cta_mode 'auto'). */
export function ctaHidden(row) {
  const mode = row?.cta_mode;
  if (mode === 'hide') return true;
  if (mode === 'show') return false;
  try { const j = JSON.parse(row?.body_json || '[]'); return Array.isArray(j) && j.some(s => s && s.type === 'cta'); } catch { return false; }
}
