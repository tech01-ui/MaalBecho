// Draws a company page from its data. Used for the live preview in the editor, the full preview, and the public page.
// Everything that came from the company is escaped here, so there is no way for it to add HTML or script.
// The look comes from public/page.css (mobile first). Sections share one container, one spacing rhythm and one heading style.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { esc } from '../build/templates.mjs';
import { SITE_URL, UPLOAD_DIR, ROOT } from './config.mjs';
import { TYPE } from './sections.mjs';
import { accentVars } from './color.mjs';
import { initials } from './avatar.mjs';
import { WA_PATH } from './icons.mjs';

const CSS_FILE = path.join(ROOT, 'catalog/public/page.css');
let cssV = '1', cssAt = 0;
const cssVersion = () => { // re-read at most once every few seconds
  if (Date.now() - cssAt > 5000) { try { cssV = crypto.createHash('md5').update(fs.readFileSync(CSS_FILE)).digest('hex').slice(0, 8); } catch { /* keep old */ } cssAt = Date.now(); }
  return cssV;
};

// ---------- small helpers ----------
const paras = t => String(t || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const digits = s => String(s || '').replace(/\D/g, '');
const waLink = (n, text = '') => { let d = digits(n); if (d.length === 10) d = '91' + d; return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`; };
/** The message that is already typed when a buyer opens WhatsApp. The company can write its own; {company} becomes the company name. */
export const waMessage = (p, product = '') => {
  const base = (p.whatsappMessage || 'Hello {company}').replace(/\{company\}/gi, p.name).replace(/\s+/g, ' ').trim();
  return product ? `${base.replace(/[.!?]+$/, '')}, I want to know about ${product}` : base;
};
const waUrl = (p, product = '') => waLink(p.whatsapp, waMessage(p, product));
const UP = /^(\/uploads\/tools\/\d+\/[a-f0-9]{12})-(\d+)\.webp$/;
const variantCache = new Map();
function variants(prefix) {
  if (variantCache.has(prefix)) return variantCache.get(prefix);
  const rel = prefix.replace(/^\/uploads\/tools\//, '');
  const dir = path.join(UPLOAD_DIR, path.dirname(rel)), name = path.basename(rel);
  let out = [];
  try { out = fs.readdirSync(dir).map(f => { const m = new RegExp(`^${name}-(\\d+)\\.webp$`).exec(f); return m && { w: +m[1], url: `${prefix}-${m[1]}.webp` }; }).filter(Boolean).sort((a, b) => a.w - b.w); } catch { /* folder missing */ }
  if (out.length) variantCache.set(prefix, out);
  return out;
}
/** <img> with small sizes for phones when the file came from our uploader. */
export function img(src, alt, { sizes = '100vw', eager = false, cls = '' } = {}) {
  if (!src) return '';
  const c = cls ? ` class="${cls}"` : '', load = eager ? 'fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"';
  const m = UP.exec(src), vs = m ? variants(m[1]) : [];
  if (!vs.length) return `<img${c} src="${esc(src)}" alt="${esc(alt || '')}" ${load}>`;
  const pick = vs.find(v => v.w >= 960) || vs.at(-1);
  return `<img${c} src="${pick.url}" srcset="${vs.map(v => `${v.url} ${v.w}w`).join(', ')}" sizes="${sizes}" alt="${esc(alt || '')}" ${load}>`;
}


// ---------- icons (inline, so they need no files) and the action of "Enquire" buttons ----------
const STROKE = {
  phone: '<path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/>',
  chat: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>', up: '<path d="M12 19V5M5 12l7-7 7 7"/>', down: '<path d="M12 5v14M5 12l7 7 7-7"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>',
};
const ic = (name, size = 20) => (name === 'wa'
  ? `<svg class="pg-ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><path d="${WA_PATH}"/></svg>`
  : `<svg class="pg-ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${STROKE[name] || ''}</svg>`);
/** Attributes for a button that asks the company something. With an enquiry form on the page it opens the form (data-enquire; page.js shows a pop-up, and without
 *  JavaScript the link just goes to the form). With no form on the page it opens WhatsApp or a call instead, so a button never does nothing. */
function enq(o, c, product = '') {
  const p = c.profile;
  if (o.hasContact) return `href="#contact"${product ? ` data-product="${esc(product)}"` : ''} data-enquire data-track="enquire"`;
  if (p.whatsapp) return `href="${esc(waUrl(p, product))}" target="_blank" rel="noopener" data-track="whatsapp"`;
  return p.phone ? `href="tel:${esc(p.phone)}" data-track="call"` : 'href="#top"';
}

/** The same heading block in every section: small label, heading, short text. */
const heading = (d, fallback = '') => {
  const title = d.title || fallback;
  return d.eyebrow || title || d.intro ? `<header class="pg-sechead">${d.eyebrow ? `<p class="pg-eyebrow">${esc(d.eyebrow)}</p>` : ''}${title ? `<h2>${esc(title)}</h2>` : ''}${d.intro ? `<p class="pg-intro">${esc(d.intro)}</p>` : ''}</header>` : '';
};
const sec = (cls, bg, inner, id = '') => `<section class="pg-sec ${cls ? cls + ' ' : ''}bg-${bg}"${id ? ` id="${id}"` : ''}><div class="pg-wrap">${inner}</div></section>`;

// ---------- sections: (data, company, options, background) -> html ----------
const SECTION = {
  hero: (d, c, o) => {
    const layout = d.layout || 'split', align = d.align || 'left', p = c.profile;
    const wa = p.whatsapp && d.whatsapp !== 'no';
    const text = `<div class="pg-herotext"><h1>${esc(d.headline)}</h1>${d.subline ? `<p class="pg-sub">${esc(d.subline)}</p>` : ''}
      <p class="pg-actions"><a class="pg-btn" ${enq(o, c)}>${esc(d.button || 'Get a quote')}</a>${wa ? `<a class="pg-btn wa" href="${esc(waUrl(p))}" target="_blank" rel="noopener" data-track="whatsapp">${ic('wa')}WhatsApp us</a>` : ''}</p></div>`;
    if (layout === 'background') {
      return `<section class="pg-hero is-bg ov-${esc(d.overlay || 'medium')} h-${esc(d.height || 'standard')} al-${esc(align)}${d.image ? '' : ' no-photo'}">${d.image ? `<div class="pg-herobg">${img(d.image, d.imageAlt || '', { sizes: '100vw', eager: true })}</div>` : ''}<div class="pg-wrap pg-herobody">${text}</div></section>`;
    }
    if (layout === 'split' && d.image) {
      return `<section class="pg-hero is-split side-${esc(d.imageSide || 'right')} size-${esc(d.imageSize || 'medium')} al-${esc(align)}"><div class="pg-wrap pg-herogrid">${text}<div class="pg-heroimg">${img(d.image, d.imageAlt || p.name, { sizes: '(max-width: 800px) 100vw, 560px', eager: true })}</div></div></section>`;
    }
    return `<section class="pg-hero is-text al-${esc(align)}"><div class="pg-wrap">${text}</div></section>`;
  },
  about: (d, c, o, bg) => (d.image
    ? sec('', bg, `<div class="pg-about has-img side-${esc(d.imageSide || 'right')}"><div class="pg-aboutbody">${heading(d, 'About us')}${d.founded ? `<p class="pg-chip">Since ${esc(d.founded)}</p>` : ''}<div class="pg-prose">${paras(d.text)}</div></div><div class="pg-aboutimg">${img(d.image, d.imageAlt || '', { sizes: '(max-width: 800px) 100vw, 520px' })}</div></div>`, 'about')
    : sec('', bg, `<div class="pg-split2"><div class="pg-splithead">${heading(d, 'About us')}${d.founded ? `<p class="pg-chip">Since ${esc(d.founded)}</p>` : ''}</div><div class="pg-prose">${paras(d.text)}</div></div>`, 'about')),
  products: (d, c, o, bg) => sec('', bg, `${heading(d, 'Our products')}<div class="pg-grid cols-${esc(d.columns || '3')} shape-${esc(d.shape || 'landscape')}">${d.items.filter(i => i.name).map(i =>
    `<article class="pg-card">${i.image ? `<div class="pg-cardimg">${img(i.image, i.imageAlt || i.name, { sizes: '(max-width: 600px) 50vw, (max-width: 1000px) 33vw, 360px' })}</div>` : '<div class="pg-cardimg empty" aria-hidden="true"></div>'}
      <div class="pg-cardbody"><h3>${esc(i.name)}</h3>${i.desc ? `<p>${esc(i.desc).replace(/\n/g, '<br>')}</p>` : ''}${i.price ? `<p class="pg-price">${esc(i.price)}</p>` : ''}
      <a class="pg-btn sm" ${enq(o, c, i.name)}>${esc(d.button || 'Enquire')}</a></div></article>`).join('')}</div>`, 'products'),
  why: (d, c, o, bg) => sec('', bg, `${heading(d, 'Why choose us')}<div class="pg-grid cols-3 pg-feats">${d.items.filter(i => i.title).map((i, n) =>
    `<div class="pg-why"><span class="pg-ico${d.style === 'ticks' ? ' tick' : ''}" aria-hidden="true">${d.style === 'ticks' ? '' : n + 1}</span><h3>${esc(i.title)}</h3>${i.text ? `<p>${esc(i.text)}</p>` : ''}</div>`).join('')}</div>`, 'why'),
  numbers: (d, c, o, bg) => sec('is-stats', bg, `<div class="pg-stats">${d.items.filter(i => i.number).map(i => `<div><b>${esc(i.number)}</b><span>${esc(i.label)}</span></div>`).join('')}</div>`),
  gallery: (d, c, o, bg) => sec('', bg, `${heading(d, 'Gallery')}<div class="pg-gal cols-${esc(d.columns || '3')}">${d.items.filter(i => i.src).map(i => `<figure>${img(i.src, i.alt, { sizes: '(max-width: 600px) 50vw, 360px' })}</figure>`).join('')}</div>`, 'gallery'),
  proof: (d, c, o, bg) => sec('', bg, `${heading(d, 'Trusted by')}<div class="pg-logos">${d.items.filter(i => i.src || i.name).map(i => `<figure>${i.src ? img(i.src, i.alt || i.name, { sizes: '160px' }) : ''}${i.name ? `<figcaption>${esc(i.name)}</figcaption>` : ''}</figure>`).join('')}</div>`),
  testimonials: (d, c, o, bg) => sec('', bg, `${heading(d, 'What buyers say')}<div class="pg-grid cols-3">${d.items.filter(i => i.quote).map(i =>
    `<blockquote class="pg-quote"><p>${esc(i.quote).replace(/\n/g, '<br>')}</p>${i.name ? `<footer><span class="pg-avatar" aria-hidden="true">${esc(initials(i.name))}</span><span><b>${esc(i.name)}</b>${i.role ? `<small>${esc(i.role)}</small>` : ''}</span></footer>` : ''}</blockquote>`).join('')}</div>`),
  faq: (d, c, o, bg) => sec('', bg, `<div class="pg-split2"><div class="pg-splithead">${heading(d, 'Questions buyers ask')}</div><div class="pg-faq">${d.items.filter(i => i.q).map(i => `<details><summary>${esc(i.q)}</summary><div class="pg-ans">${paras(i.a)}</div></details>`).join('')}</div></div>`, 'faq'),
  text: (d, c, o, bg) => sec('', bg, d.title || d.eyebrow || d.intro ? `<div class="pg-split2"><div class="pg-splithead">${heading(d)}</div><div class="pg-prose">${paras(d.text)}</div></div>` : `<div class="pg-prose">${paras(d.text)}</div>`),
  contact: (d, c, o, bg) => {
    const p = c.profile;
    const lines = [p.phone && `<li><span>Call us</span><a href="tel:${esc(p.phone)}" data-track="call">${esc(p.phone)}</a></li>`,
      p.whatsapp && `<li><span>WhatsApp</span><a href="${esc(waUrl(p))}" target="_blank" rel="noopener" data-track="whatsapp">${esc(p.whatsapp)}</a></li>`,
      p.email && `<li><span>Email</span><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></li>`,
      (p.address || p.city) && `<li><span>Address</span><address>${esc([p.address, [p.city, [p.state, p.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join(', '))}</address></li>`].filter(Boolean);
    return sec('', bg, `${heading({ title: d.title, intro: d.text }, 'Send us your enquiry')}<div class="pg-contactgrid"><div class="pg-infocard"><ul class="pg-lines">${lines.join('')}</ul>${p.mapUrl ? `<a class="pg-btn ghost sm" href="${esc(p.mapUrl)}" target="_blank" rel="noopener">Get directions</a>` : ''}</div>
      <div class="pg-forms"><form class="pg-form" method="post" action="/manufacturers/${esc(c.slug)}/enquire" data-enquiry><fieldset${o.preview ? ' disabled' : ''}>
        <input type="hidden" name="_ft" value="${esc(o.formToken || '')}"><div class="hp" aria-hidden="true"><label>Leave empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
        <div class="pg-row"><label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
        <label>Phone number<input name="phone" type="tel" required maxlength="20" autocomplete="tel"></label></div>
        <label>Email (optional)<input name="email" type="email" maxlength="190" autocomplete="email"></label>
        <label>Product (optional)<input name="product" maxlength="120" id="enq-product"></label>
        <label>Message<textarea name="message" rows="3" maxlength="1000"></textarea></label>
        <button class="pg-btn" type="submit">${esc(d.button || 'Send enquiry')}</button>${o.preview ? '<p class="pg-note">Preview. The form works on the live page.</p>' : ''}</fieldset></form>
</div></div>`, 'contact');
  },
};

const DOC_ICON = '<svg class="pg-ic" viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>';
/** The brochure download: a section of its own, the last one before the footer. The company's heading and text are optional. */
function brochureSection(c, o, d, bg) {
  const form = `<form class="pg-form" method="post" action="/manufacturers/${esc(c.slug)}/brochure" data-brochure><fieldset${o.preview ? ' disabled' : ''}>
<input type="hidden" name="_ft" value="${esc(o.formToken || '')}"><div class="hp" aria-hidden="true"><label>Leave empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
<h3>Get the PDF now</h3><p class="pg-note">Tell us who you are. The PDF downloads at once.</p>
<div class="pg-row"><label>Your name<input name="name" required maxlength="80" autocomplete="name"></label><label>Phone number<input name="phone" type="tel" required maxlength="20" autocomplete="tel"></label></div>
<button class="pg-btn" type="submit">${ic('down')}Download brochure (PDF)</button>${o.preview ? '<p class="pg-note">Preview. The form works on the live page.</p>' : ''}</fieldset></form>`;
  return `<section class="pg-sec pg-brochure-sec bg-${bg}" id="brochure"><div class="pg-wrap"><div class="pg-brochure-box"><div class="pg-brochure-copy"><span class="pg-brochure-ico">${DOC_ICON}</span><p class="pg-eyebrow">Free download</p>
<h2>${esc(d.brochureTitle || 'Download our brochure')}</h2><p class="pg-brochure-text">${esc(d.brochureText || 'Our products and contact details in one PDF. Keep it, or share it with your team.')}</p>
<ul class="pg-brochure-points"><li>Product list with details</li><li>Our contact details</li><li>A QR code to this page</li></ul></div>${form}</div></div></section>`;
}

const SOCIALS = [['linkedin', 'LinkedIn'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['youtube', 'YouTube']];
const LINKS = [['about', 'About'], ['products', 'Products'], ['why', 'Why us'], ['gallery', 'Gallery'], ['faq', 'FAQ'], ['contact', 'Contact']];

/** Which background each section gets. "Automatic" alternates white and light down the page; the numbers strip is dark. */
function backgrounds(sections) {
  let n = 0;
  return sections.map(s => {
    if (s.type === 'hero') return 'white';
    if (s.bg && s.bg !== 'auto') { n++; return s.bg; }
    if (s.type === 'numbers') return 'dark';
    return n++ % 2 === 0 ? 'white' : 'light';
  });
}

/** doc: a clean doc (see sections.mjs). company: { slug }.
 *  opts: { preview, banner (html shown above the page), formToken, brochure, canonical, head, scripts } -> full HTML. */
export function renderPage(doc, company, opts = {}) {
  const p = doc.profile, c = { profile: p, slug: company.slug };
  const sections = doc.sections.filter(s => !s.hidden && SECTION[s.type]);
  const bgs = backgrounds(sections);
  const hasContact = sections.some(s => s.type === 'contact');
  const ctx = { ...opts, hasContact };
  const body = sections.map((s, i) => SECTION[s.type](s.data, c, ctx, bgs[i])).filter(Boolean).join('\n');
  const contactSection = sections.find(s => s.type === 'contact');
  const brochureHtml = opts.brochure && contactSection ? brochureSection(c, opts, contactSection.data, bgs.at(-1) === 'white' ? 'light' : 'white') : '';
  const title = doc.seo.title || p.name, desc = doc.seo.description || p.tagline || p.name;
  const has = t => sections.some(s => s.type === t);
  const links = LINKS.filter(([t]) => has(t));
  const social = SOCIALS.filter(([k]) => p.socials[k]).map(([k, l]) => `<a href="${esc(p.socials[k])}" target="_blank" rel="noopener noreferrer">${l}</a>`).join('');
  const url = opts.canonical || `${SITE_URL}/manufacturers/${company.slug}/`;
  const sticky = [p.phone && `<a class="call" href="tel:${esc(p.phone)}" data-track="call">${ic('phone')}<span>Call</span></a>`, p.whatsapp && `<a class="wa" href="${esc(waUrl(p))}" target="_blank" rel="noopener" data-track="whatsapp">${ic('wa')}<span>WhatsApp</span></a>`,
    hasContact && `<a class="main" ${enq(ctx, c)}>${ic('chat')}<span>Enquire</span></a>`].filter(Boolean).join('');
  // round buttons at the bottom right: chat on WhatsApp (computers; phones have it in the bar) and back to top
  const floats = `<div class="pg-float">${p.whatsapp ? `<a class="pg-fab wa" href="${esc(waUrl(p))}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp" title="Chat on WhatsApp" data-track="whatsapp">${ic('wa', 30)}</a>` : ''}<a class="pg-fab top" href="#top" aria-label="Back to top" title="Back to top"><svg class="pg-ring" viewBox="0 0 48 48" aria-hidden="true"><circle class="trk" cx="24" cy="24" r="21"/><circle class="bar" cx="24" cy="24" r="21"/></svg><span class="pg-pct" aria-hidden="true">0%</span><span class="pg-uparrow" aria-hidden="true">${ic('up', 20)}</span></a></div>`;
  // the enquiry pop-up (live page only: the editor preview cannot send)
  const contactSec = sections.find(s => s.type === 'contact');
  const modal = contactSec && !opts.preview ? `<dialog class="pg-modal" id="pgenq" aria-labelledby="pgenq-title"><div class="pg-modalbox"><button type="button" class="pg-modalx" data-close aria-label="Close">${ic('x', 20)}</button>
<h2 id="pgenq-title">Send your enquiry</h2><p class="pg-note">${esc(contactSec.data.text || 'Tell us what you need. We will call you back.')}</p>
<form class="pg-form" method="post" action="/manufacturers/${esc(company.slug)}/enquire" data-enquiry>
<input type="hidden" name="_ft" value="${esc(opts.formToken || '')}"><div class="hp" aria-hidden="true"><label>Leave empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
<div class="pg-row"><label>Your name<input name="name" required maxlength="80" autocomplete="name"></label><label>Phone number<input name="phone" type="tel" required maxlength="20" autocomplete="tel"></label></div>
<label>Email (optional)<input name="email" type="email" maxlength="190" autocomplete="email"></label>
<label>Product (optional)<input name="product" maxlength="120" id="enq-product-m"></label>
<label>Message<textarea name="message" rows="3" maxlength="1000"></textarea></label>
<button class="pg-btn" type="submit">${esc(contactSec.data.button || 'Send enquiry')}</button></form></div></dialog>` : '';
  const contactLines = [p.phone && `<li><a href="tel:${esc(p.phone)}">${esc(p.phone)}</a></li>`, p.email && `<li><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></li>`,
    (p.address || p.city) && `<li>${esc([p.address, [p.city, [p.state, p.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join(', '))}</li>`].filter(Boolean).join('');
  return `<!DOCTYPE html>
<html lang="${doc.lang === 'other' ? 'en' : esc(doc.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="${esc(doc.accent)}">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${opts.preview ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${esc(url)}"><meta name="robots" content="${doc.seo.index === 'no' ? 'noindex,follow' : 'index,follow,max-image-preview:large,max-snippet:-1'}">`}
${opts.head || ''}<link rel="stylesheet" href="/manufacturers/assets/page.css?v=${cssVersion()}"></head>
<body class="t-${esc(doc.template)}"${opts.preview ? '' : ` data-slug="${esc(company.slug)}"`} style="${accentVars(doc.accent)}">${opts.banner || ''}
${links.length ? '<input type="checkbox" id="pgnav" class="pg-navt" aria-hidden="true" tabindex="-1">' : ''}
<header class="pg-head"><div class="pg-wrap pg-headrow"><a class="pg-brand" href="#top">${p.logo ? img(p.logo, p.name, { sizes: '140px', eager: true, cls: 'pg-logo' }) : ''}<span>${esc(p.name)}</span></a>
<nav class="pg-nav" aria-label="Page">${links.slice(0, 4).map(([t, l]) => `<a href="#${t}">${l}</a>`).join('')}</nav>
<div class="pg-headcta">${p.phone ? `<a class="pg-btn ghost sm" href="tel:${esc(p.phone)}" data-track="call">${ic('phone', 16)}Call</a>` : ''}${hasContact ? `<a class="pg-btn sm" ${enq(ctx, c)}>Enquire</a>` : ''}</div>
${links.length ? `<label for="pgnav" class="pg-menubtn" role="button" tabindex="0" aria-label="Open menu" aria-controls="pgdrawer" aria-expanded="false"><span class="pg-burger" aria-hidden="true"></span></label>` : ''}</div></header>
${links.length ? `<label for="pgnav" class="pg-scrim"></label>
<aside class="pg-drawer" id="pgdrawer" aria-label="Menu"><div class="pg-drawerhead"><b>${esc(p.name)}</b><label for="pgnav" class="pg-close" role="button" tabindex="0" aria-label="Close menu"><span aria-hidden="true"></span></label></div>
<nav class="pg-drawernav" aria-label="Menu">${links.map(([t, l]) => `<a href="#${t}">${l}</a>`).join('')}</nav>
<div class="pg-drawercta">${p.whatsapp ? `<a class="pg-btn wa" href="${esc(waUrl(p))}" target="_blank" rel="noopener" data-track="whatsapp">${ic('wa')}WhatsApp us</a>` : ''}${p.phone ? `<a class="pg-btn ghost" href="tel:${esc(p.phone)}" data-track="call">${ic('phone')}Call us</a>` : ''}${hasContact ? `<a class="pg-btn" ${enq(ctx, c)}>${ic('chat')}Enquire now</a>` : ''}</div></aside>` : ''}
<main id="top">
${body || '<section class="pg-sec bg-white"><div class="pg-wrap"><p class="pg-note">Nothing to show yet. Turn on a section in the editor.</p></div></section>'}
${brochureHtml}
</main>
<footer class="pg-foot"><div class="pg-wrap"><div class="pg-footgrid">
<div class="pg-footbrand"><b>${esc(p.name)}</b>${p.tagline ? `<p>${esc(p.tagline)}</p>` : ''}${p.website ? `<p><a href="${esc(p.website)}" target="_blank" rel="noopener">${esc(p.website.replace(/^https:\/\//, ''))}</a></p>` : ''}</div>
${links.length ? `<div><h4>Quick links</h4><ul>${links.map(([t, l]) => `<li><a href="#${t}">${l}</a></li>`).join('')}</ul></div>` : ''}
${contactLines || social ? `<div><h4>Get in touch</h4><ul>${contactLines}</ul>${social ? `<p class="pg-social">${social}</p>` : ''}</div>` : ''}</div>
<div class="pg-footbar"><span>&copy; ${new Date().getFullYear()} ${esc(p.name)}</span><span>Made with <a href="${SITE_URL}/tools/?utm_source=company-page&amp;utm_medium=footer&amp;utm_campaign=${esc(company.slug)}" rel="noopener">maalbecho.</a>${opts.preview ? '' : ` <a class="pg-report" href="/manufacturers/${esc(company.slug)}/report" rel="nofollow">Report this page</a>`}</span></div></div></footer>
${sticky ? `<div class="pg-sticky">${sticky}</div>` : ''}${floats}${modal}${opts.scripts || ''}</body></html>`;
}

export const sectionLabel = type => TYPE[type]?.label || type;
