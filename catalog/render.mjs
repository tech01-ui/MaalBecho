// Public catalog pages: page JSON -> HTML. Mobile first, no framework, one small script (page.js).
// Every value the company typed is escaped here; there is no way to put HTML or script on a page.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, SITE_URL, BASE, PUBLIC_BASE, GTM_ID } from './config.mjs';
import { variants } from './images.mjs';
import { accentOf, TYPE, section, products } from './lib/sections.mjs';

export const e = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const ml = s => e(s).replace(/\r?\n/g, '<br>');
const paras = s => String(s ?? '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${ml(p)}</p>`).join('');
const json = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ');
const trim = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');

// Cache-busting version for the page assets.
let assetV = '';
export function assetVersion() {
  if (!assetV) {
    const dir = path.join(ROOT, 'catalog/public'), h = crypto.createHash('md5');
    for (const f of fs.readdirSync(dir).sort()) h.update(fs.readFileSync(path.join(dir, f)));
    assetV = h.digest('hex').slice(0, 8);
  }
  return assetV;
}
const A = f => `${BASE}/assets/${f}?v=${assetVersion()}`;

const NON_LATIN = /[\u0600-\u06FF\u0900-\u0DFF]/;
function fontsLink(page) {
  const fams = ['Archivo:wght@400;600;800'];
  if (NON_LATIN.test(JSON.stringify(page))) fams.push(...['Devanagari', 'Gujarati', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Bengali', 'Gurmukhi'].map(s => `Noto+Sans+${s}:wght@400;700`), 'Noto+Naskh+Arabic:wght@400;700');
  return `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fams.map(f => 'family=' + f.replace(/ /g, '+')).join('&')}&display=swap">`;
}

export function img(src, alt, { sizes = '100vw', eager = false, cls = '' } = {}) {
  if (!src) return '';
  const vs = variants(src);
  const load = eager ? 'fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"';
  const c = cls ? ` class="${cls}"` : '';
  if (vs.length < 2) return `<img${c} src="${e(src)}" alt="${e(alt || '')}" ${load}>`;
  const pick = vs.find(v => v.w >= 960) || vs.at(-1);
  return `<img${c} src="${e(pick.url)}" srcset="${vs.map(v => `${e(v.url)} ${v.w}w`).join(', ')}" sizes="${sizes}" alt="${e(alt || '')}" ${load}>`;
}

export const pageUrl = slug => `${PUBLIC_BASE}/${slug}/`;
const digits = p => String(p || '').replace(/\D/g, '');
export const waLink = (num, text) => `https://wa.me/${digits(num)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
const SOCIAL = [['website', 'Website'], ['linkedin', 'LinkedIn'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['x', 'X'], ['youtube', 'YouTube']];
const ext = (href, label, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${e(href)}" target="_blank" rel="nofollow ugc noopener">${label}</a>`;

// ---------------------------------------------------------------- sections
// In the editor preview, elements carry data-ed="<path in the page JSON>" and data-edk (t: one line, m: several lines,
// img: picture, f: open the field in the side panel), so a click on the preview can edit that value. Never on the live page.
const at = (ctx, name, k) => (ctx.edit ? ` data-ed="${ctx.p}.${name}" data-edk="${k}"` : '');
const atG = (ctx, path, k) => (ctx.edit ? ` data-ed="${path}" data-edk="${k}"` : '');
const head2 = (t, ctx, name = 'title') => (t ? `<h2${at(ctx, name, 't')}>${e(t)}</h2>` : '');
const R = {
  hero: (d, ctx) => `<section class="hero${d.image ? ' has-img' : ''}" id="top"><div class="wrap hero-in"><div class="hero-text">
<h1${at(ctx, 'headline', 't')}>${e(d.headline || ctx.company.name)}</h1>${d.text ? `<p class="lead"${at(ctx, 'text', 'm')}>${ml(d.text)}</p>` : ''}
<div class="hero-btns"><a class="btn" href="#enquiry" data-enquire=""${at(ctx, 'button', 't')}>${e(d.button || 'Send an enquiry')}</a>${ctx.wa ? `<a class="btn ghost" href="${e(ctx.wa)}" data-track="wa" rel="noopener" target="_blank">WhatsApp us</a>` : ''}</div></div>
${d.image ? `<div class="hero-img"${at(ctx, 'image', 'img')}>${img(d.image, d.imageAlt || ctx.company.name, { sizes: '(max-width: 860px) 100vw, 560px', eager: true })}</div>` : ''}</div></section>`,

  about: (d, ctx) => (d.text || d.title ? `<section class="about" id="about"><div class="wrap${d.image ? ' two' : ''}"><div>${head2(d.title, ctx)}<div class="prose"${at(ctx, 'text', 'p')}>${paras(d.text)}</div>
${d.year || d.location ? `<ul class="facts">${d.year ? `<li><b${at(ctx, 'year', 't')}>${e(d.year)}</b><span>Year started</span></li>` : ''}${d.location ? `<li><b${at(ctx, 'location', 't')}>${e(d.location)}</b><span>Location</span></li>` : ''}</ul>` : ''}</div>
${d.image ? `<div class="about-img"${at(ctx, 'image', 'img')}>${img(d.image, d.imageAlt, { sizes: '(max-width: 860px) 100vw, 520px' })}</div>` : ''}</div></section>` : ''),

  products: (d, ctx) => {
    const items = d.items.filter(i => i.name);
    if (!items.length) return '';
    return `<section class="products" id="products"><div class="wrap"><div class="sec-head">${head2(d.title || 'Products', ctx)}${d.intro ? `<p${at(ctx, 'intro', 'm')}>${ml(d.intro)}</p>` : ''}
${ctx.brochure ? `<button type="button" class="btn ghost sm" data-brochure>Download brochure</button>` : ''}</div>
<div class="grid">${items.map(p => { const q = `items.${d.items.indexOf(p)}`; return `<article class="card" id="p-${e(p.id)}">${p.image ? `<div class="ph"${at(ctx, q + '.image', 'img')}>${img(p.image, p.imageAlt || p.name, { sizes: '(max-width: 560px) 100vw, (max-width: 980px) 50vw, 340px' })}</div>` : `<div class="ph empty" aria-hidden="true"${at(ctx, q + '.image', 'img')}></div>`}
<div class="body"><h3${at(ctx, q + '.name', 't')}>${e(p.name)}</h3>${p.details ? `<p${at(ctx, q + '.details', 'm')}>${ml(p.details)}</p>` : ''}${p.price ? `<p class="price"${at(ctx, q + '.price', 't')}>${e(p.price)}</p>` : ''}
<a class="btn sm" href="${e(ctx.wa ? waLink(ctx.waNum, `Hi, I am interested in ${p.name} from your Maalbecho page.`) : '#enquiry')}" data-enquire="${e(p.id)}" data-product="${e(p.name)}">Enquire</a></div></article>`; }).join('')}</div></div></section>`;
  },

  why: (d, ctx) => { const items = d.items.filter(i => i.title || i.text); return items.length ? `<section class="why" id="why"><div class="wrap">${head2(d.title, ctx)}<div class="points">${items.map((p, n) => { const q = `items.${d.items.indexOf(p)}`; return `<div class="point"><span class="num" aria-hidden="true">${n + 1}</span><h3${at(ctx, q + '.title', 't')}>${e(p.title)}</h3>${p.text ? `<p${at(ctx, q + '.text', 'm')}>${ml(p.text)}</p>` : ''}</div>`; }).join('')}</div></div></section>` : ''; },

  numbers: (d, ctx) => { const items = d.items.filter(i => i.number || i.label); return items.length ? `<section class="numbers"><div class="wrap"><ul>${items.map(i => { const q = `items.${d.items.indexOf(i)}`; return `<li><b${at(ctx, q + '.number', 't')}>${e(i.number)}</b><span${at(ctx, q + '.label', 't')}>${e(i.label)}</span></li>`; }).join('')}</ul></div></section>` : ''; },

  gallery: (d, ctx) => { const items = d.items.filter(i => i.image); return items.length ? `<section class="gallery" id="gallery"><div class="wrap">${head2(d.title, ctx)}<div class="pics">${items.map(i => { const q = `items.${d.items.indexOf(i)}`; return `<figure><div${at(ctx, q + '.image', 'img')}>${img(i.image, i.imageAlt || i.caption, { sizes: '(max-width: 560px) 50vw, 300px' })}</div>${i.caption ? `<figcaption${at(ctx, q + '.caption', 't')}>${e(i.caption)}</figcaption>` : ''}</figure>`; }).join('')}</div></div></section>` : ''; },

  proof: (d, ctx) => {
    const certs = d.certs.filter(c => c.image || c.name), clients = d.clients.filter(c => c.image || c.name), quotes = d.quotes.filter(q => q.text);
    if (!certs.length && !clients.length && !quotes.length) return '';
    const ix = (list, it, f) => `${f}.${list.indexOf(it)}`;
    return `<section class="proof" id="proof"><div class="wrap">${head2(d.title, ctx)}
${certs.length ? `<div class="certs">${certs.map(c => { const q = ix(d.certs, c, 'certs'); return `<figure>${c.image ? `<div${at(ctx, q + '.image', 'img')}>${img(c.image, c.imageAlt || c.name, { sizes: '200px' })}</div>` : ''}${c.name ? `<figcaption${at(ctx, q + '.name', 't')}>${e(c.name)}</figcaption>` : ''}</figure>`; }).join('')}</div>` : ''}
${clients.length ? `<div class="clients"><h3>Our clients</h3><ul>${clients.map(c => { const q = ix(d.clients, c, 'clients'); return `<li>${c.image ? `<div${at(ctx, q + '.image', 'img')}>${img(c.image, c.imageAlt || c.name, { sizes: '160px' })}</div>` : `<span${at(ctx, q + '.name', 't')}>${e(c.name)}</span>`}</li>`; }).join('')}</ul></div>` : ''}
${quotes.length ? `<div class="quotes">${quotes.map(x => { const q = ix(d.quotes, x, 'quotes'); return `<blockquote><p${at(ctx, q + '.text', 'm')}>${ml(x.text)}</p>${x.name || x.company ? `<footer>${ctx.edit ? `<span${at(ctx, q + '.name', 't')}>${e(x.name)}</span>` : e(x.name)}${x.company ? `<span${at(ctx, q + '.company', 't')}>${e(x.company)}</span>` : ''}</footer>` : ''}</blockquote>`; }).join('')}</div>` : ''}
</div></section>`;
  },

  faq: (d, ctx) => { const items = d.items.filter(i => i.q); return items.length ? `<section class="faq" id="faq"><div class="wrap narrow">${head2(d.title, ctx)}${items.map(i => { const q = `items.${d.items.indexOf(i)}`; return `<details${ctx.edit ? ' open' : ''}><summary>${ctx.edit ? `<span${at(ctx, q + '.q', 't')}>${e(i.q)}</span>` : e(i.q)}</summary><div${at(ctx, q + '.a', 'p')}>${paras(i.a)}</div></details>`; }).join('')}</div></section>` : ''; },

  contact: (d, ctx) => {
    const c = ctx.page.contact;
    return `<section class="contact" id="enquiry"><div class="wrap two"><div>${head2(d.title || 'Send us an enquiry', ctx)}${d.text ? `<p${at(ctx, 'text', 'm')}>${ml(d.text)}</p>` : ''}
<ul class="cdetails">${c.phone ? `<li><span>Phone</span><a href="tel:${e(c.phone)}" data-track="call"${atG(ctx, 'contact.phone', 'f')}>${e(c.phone)}</a></li>` : ''}${ctx.wa ? `<li><span>WhatsApp</span><a href="${e(ctx.wa)}" data-track="wa" target="_blank" rel="noopener"${atG(ctx, c.whatsapp ? 'contact.whatsapp' : 'contact.phone', 'f')}>${e(ctx.waNum)}</a></li>` : ''}
${c.email ? `<li><span>Email</span><a href="mailto:${e(c.email)}"${atG(ctx, 'contact.email', 'f')}>${e(c.email)}</a></li>` : ''}${c.address ? `<li><span>Address</span><p${atG(ctx, 'contact.address', 'm')}>${ml(c.address)}</p>${c.maps ? ext(c.maps, 'Open in Google Maps →', 'maplink') : ''}</li>` : ''}</ul></div>
<div class="formbox">${leadForm(ctx, 'form')}</div></div></section>`;
  },
};

function leadForm(ctx, kind) {
  const id = kind === 'form' ? 'lf' : 'ef';
  return `<form class="leadform" method="post" action="${pageUrl(ctx.company.slug)}enquiry" data-leadform novalidate>
<input type="hidden" name="kind" value="${kind}"><input type="hidden" name="product_id" value=""><input type="hidden" name="src" value=""><input type="hidden" name="_ts" value="">
${kind === 'enquire' ? '<p class="for" data-for hidden></p>' : ''}
<label for="${id}-name">Your name *</label><input id="${id}-name" name="name" autocomplete="name" maxlength="80" required>
<label for="${id}-phone">Mobile number *</label><input id="${id}-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" required placeholder="98765 43210">
<label for="${id}-email">Email (optional)</label><input id="${id}-email" name="email" type="email" autocomplete="email" maxlength="120">
<label for="${id}-msg">What do you need?</label><textarea id="${id}-msg" name="message" rows="3" maxlength="1000" placeholder="Product, quantity, city…"></textarea>
<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="msg" role="alert" hidden></p>${ctx.edit ? '<button class="btn" type="button" disabled>Send enquiry</button><p class="fine">Enquiries work on your live page.</p>' : '<button class="btn" type="submit">Send enquiry</button>'}
<p class="fine">Your details go to ${e(ctx.company.name)} so they can contact you. <a href="/privacy.html" target="_blank" rel="noopener">Privacy</a></p>
${ctx.edit ? '' : '<noscript><p class="msg">Please call or WhatsApp us: the form needs JavaScript.</p></noscript>'}</form>
<div class="done" hidden><div class="tick" aria-hidden="true">✓</div><h3>Thank you!</h3><p>${e(ctx.company.name)} has your enquiry and will contact you soon.</p></div>`;
}

function brochureDialog(ctx) {
  return `<dialog class="dlg" id="brochureDlg" aria-labelledby="bdTitle"><button class="x" type="button" data-close aria-label="Close">×</button><h2 id="bdTitle">Download the brochure</h2>
<p>Share your number and the brochure opens at once. ${e(ctx.company.name)} may contact you about it.</p>
<form class="leadform" method="post" action="${pageUrl(ctx.company.slug)}brochure" data-brochureform novalidate><input type="hidden" name="src" value=""><input type="hidden" name="_ts" value="">
<label for="bd-name">Your name *</label><input id="bd-name" name="name" autocomplete="name" maxlength="80" required>
<label for="bd-phone">Mobile number *</label><input id="bd-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" required>
<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="msg" role="alert" hidden></p>
<button class="btn" type="submit">Open the brochure</button><p class="fine"><a href="/privacy.html" target="_blank" rel="noopener">Privacy</a></p></form></dialog>`;
}

// ---------------------------------------------------------------- full page
export function renderPage({ company, page, preview = false, ogUrl = '', nonce = '' }) {
  const c = page.contact, url = SITE_URL + pageUrl(company.slug);
  const waNum = c.whatsapp || c.phone;
  const ctx = { company, page, edit: preview, waNum, wa: waNum ? waLink(waNum, `Hi ${company.name}, I found you on Maalbecho and want to know more.`) : '', brochure: products(page).length > 0 };
  const hero = section(page, 'hero');
  const line = hero?.on ? hero.data.text : '';
  const title = page.seo.title || `${company.name}${c.city ? `, ${c.city}` : ''}`;
  const desc = trim(page.seo.description || line || `${company.name}: products, prices and enquiries${c.city ? ` from ${c.city}` : ''}.`, 160);
  const ac = accentOf(page.look), accent = ac.hex;
  const acClass = `accent-${e(page.look.accent)}${ac.dark ? ' accent-dark' : ''}`, acStyle = ac.custom ? ` style="--accent:${ac.hex};--on-accent:${ac.on}"` : '';
  const og = ogUrl || `${SITE_URL}/assets/generated/og-default.png`;
  const logo = page.brand.logo ? img(page.brand.logo, `${company.name} logo`, { sizes: '64px', cls: 'logo-img', eager: true }) : '';
  const secHtml = s => (preview ? R[s.type](s.data, { ...ctx, p: `sections.${page.sections.indexOf(s)}.data` }).replace(/^<section /, `<section data-sec="${s.type}" `) : R[s.type](s.data, ctx));
  const body = page.sections.filter(s => s.on).map(secHtml).join('\n');
  const prods = products(page);
  const ld = [{ '@context': 'https://schema.org', '@type': 'Organization', name: company.name, url, description: desc,
    logo: page.brand.logo ? SITE_URL + page.brand.logo : undefined, telephone: c.phone || undefined, email: c.email || undefined,
    address: c.address || c.city ? { '@type': 'PostalAddress', streetAddress: c.address || undefined, addressLocality: c.city || undefined, addressCountry: 'IN' } : undefined,
    sameAs: SOCIAL.map(s => c[s[0]]).filter(Boolean),
    makesOffer: prods.slice(0, 30).map(p => ({ '@type': 'Offer', itemOffered: { '@type': 'Product', name: p.name, description: p.details || undefined, image: p.image ? SITE_URL + p.image : undefined } })) }];
  const lang = page.look.lang === 'other' ? 'en' : page.look.lang;
  const socials = SOCIAL.filter(s => c[s[0]]).map(s => ext(c[s[0]], s[1])).join('');
  return `<!DOCTYPE html>
<html lang="${e(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title><meta name="description" content="${e(desc)}">
${preview ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${e(url)}">`}
<meta property="og:type" content="website"><meta property="og:site_name" content="${e(company.name)}"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}"><meta property="og:url" content="${e(url)}"><meta property="og:image" content="${e(og)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(title)}"><meta name="twitter:description" content="${e(desc)}"><meta name="twitter:image" content="${e(og)}">
<meta name="theme-color" content="${accent}"><link rel="icon" type="image/svg+xml" href="/lp/favicon.svg">
${fontsLink(page)}<link rel="stylesheet" href="${A('page.css')}">${preview && nonce ? `<link rel="stylesheet" href="${A('preview.css')}">` : ''}
<script type="application/ld+json">${json(ld)}</script>
</head><body class="look-${e(page.look.theme)} ${acClass}${preview ? ' is-preview' : ''}"${acStyle} data-slug="${e(company.slug)}"${GTM_ID && !preview ? ` data-gtm="${GTM_ID}"` : ''}>
${preview ? '<div class="pv-bar">PREVIEW of your draft. Buyers do not see this until you press Deploy. Click any text or picture to change it.</div>' : ''}
<header class="top"><div class="wrap top-in"><a class="brand" href="#top"${preview ? ' data-ed="brand.logo" data-edk="img"' : ''}>${logo}<span>${e(company.name)}</span></a>
<nav class="top-btns">${c.phone ? `<a class="btn ghost sm" href="tel:${e(c.phone)}" data-track="call">Call</a>` : ''}${ctx.wa ? `<a class="btn sm wa" href="${e(ctx.wa)}" data-track="wa" target="_blank" rel="noopener">WhatsApp</a>` : ''}</nav></div></header>
<main id="main">${body || `<section class="hero"><div class="wrap"><h1>${e(company.name)}</h1></div></section>`}</main>
<footer class="foot"><div class="wrap foot-in"><div><b>${e(company.name)}</b>${c.address ? `<p>${ml(c.address)}</p>` : c.city ? `<p>${e(c.city)}</p>` : ''}${socials ? `<p class="socials">${socials}</p>` : ''}</div>
<div class="made"><a href="${BASE}/?ref=${e(company.slug)}">Made with <b>maalbecho<span>.</span></b></a><a class="report" href="${pageUrl(company.slug)}report">Report this page</a></div></div></footer>
<div class="sticky" aria-label="Contact">${c.phone ? `<a href="tel:${e(c.phone)}" data-track="call">Call</a>` : ''}${ctx.wa ? `<a class="wa" href="${e(ctx.wa)}" data-track="wa" target="_blank" rel="noopener">WhatsApp</a>` : ''}<a class="enq" href="#enquiry" data-enquire="">Enquire</a></div>
<dialog class="dlg" id="enquireDlg" aria-labelledby="edTitle"><button class="x" type="button" data-close aria-label="Close">×</button><h2 id="edTitle">Send an enquiry</h2>${leadForm(ctx, 'enquire')}</dialog>
${ctx.brochure ? brochureDialog(ctx) : ''}
${preview ? (nonce ? `<script nonce="${e(nonce)}" src="${A('preview.js')}" defer></script>` : '') : `<script src="${A('page.js')}" defer></script>`}
</body></html>`;
}

// ---------------------------------------------------------------- brochure (print to PDF)
export function renderBrochure({ company, page }) {
  const c = page.contact, prods = products(page), why = section(page, 'why'), about = section(page, 'about'), hero = section(page, 'hero');
  return `<!DOCTYPE html><html lang="${e(page.look.lang === 'other' ? 'en' : page.look.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(company.name)}: product brochure</title><meta name="robots" content="noindex">${fontsLink(page)}<link rel="stylesheet" href="${A('page.css')}"></head>
<body class="brochure look-${e(page.look.theme)} accent-${e(page.look.accent)}${accentOf(page.look).dark ? ' accent-dark' : ''}"${accentOf(page.look).custom ? ` style="--accent:${accentOf(page.look).hex};--on-accent:${accentOf(page.look).on}"` : ''}><div class="bro-bar"><button type="button" class="btn" data-print>Save as PDF / Print</button><a class="btn ghost" href="${pageUrl(company.slug)}">Back to the page</a><span>Tip: choose “Save as PDF” in the print window.</span></div>
<div class="bro"><header class="bro-head">${page.brand.logo ? img(page.brand.logo, '', { sizes: '120px', eager: true }) : ''}<div><h1>${e(company.name)}</h1>${hero?.data.text ? `<p>${ml(hero.data.text)}</p>` : ''}</div></header>
${about?.on && about.data.text ? `<section><h2>${e(about.data.title || 'About us')}</h2>${paras(about.data.text)}</section>` : ''}
${prods.length ? `<section><h2>Products</h2><div class="bro-grid">${prods.map(p => `<div class="bro-card">${p.image ? img(p.image, p.imageAlt || p.name, { sizes: '300px', eager: true }) : ''}<h3>${e(p.name)}</h3>${p.details ? `<p>${ml(p.details)}</p>` : ''}${p.price ? `<p class="price">${e(p.price)}</p>` : ''}</div>`).join('')}</div></section>` : ''}
${why?.on && why.data.items.length ? `<section><h2>${e(why.data.title || 'Why choose us')}</h2><ul>${why.data.items.filter(i => i.title).map(i => `<li><b>${e(i.title)}</b>${i.text ? `: ${e(i.text)}` : ''}</li>`).join('')}</ul></section>` : ''}
<footer class="bro-foot"><b>Contact</b> ${[c.phone, c.email, c.address].filter(Boolean).map(e).join(' · ')}<br>${e(SITE_URL + pageUrl(company.slug))}</footer></div>
<script src="${A('page.js')}" defer></script></body></html>`;
}

// ---------------------------------------------------------------- small public pages
const simple = (title, inner, robots = 'noindex') => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title><meta name="robots" content="${robots}">
${fontsLink({})}<link rel="stylesheet" href="${A('page.css')}"></head><body class="look-clean accent-orange simple"><main class="wrap narrow">${inner}
<p class="made"><a href="${BASE}/">Made with <b>maalbecho<span>.</span></b></a></p></main></body></html>`;

export const notFoundPage = () => simple('Page not found', '<h1>We could not find this page.</h1><p>The address may be wrong, or the company has taken the page down.</p><p><a class="btn" href="/">Go to Maalbecho</a></p>');
export const stoppedPage = () => simple('Page not available', '<h1>This page is not available.</h1><p>The Maalbecho team has switched this page off.</p><p><a class="btn" href="/">Go to Maalbecho</a></p>');
export const reportPage = ({ company, sent, error, token }) => simple(`Report ${company.name}`, sent
  ? '<h1>Thank you.</h1><p>The Maalbecho team will look at this page soon.</p>'
  : `<h1>Report this page</h1><p>Tell us what is wrong with the page of <b>${e(company.name)}</b>. The Maalbecho team checks every report.</p>${error ? `<p class="msg err">${e(error)}</p>` : ''}
<form class="leadform" method="post" action="${pageUrl(company.slug)}report"><input type="hidden" name="_ft" value="${e(token)}">
<label for="r-reason">What is wrong? *</label><select id="r-reason" name="reason" required><option value="">Choose one</option><option>Fake company or scam</option><option>Uses another brand's name or logo</option><option>Wrong or misleading information</option><option>Offensive content</option><option>Other</option></select>
<label for="r-msg">Details</label><textarea id="r-msg" name="message" rows="4" maxlength="1500"></textarea>
<label for="r-email">Your email (optional, if we may contact you)</label><input id="r-email" name="email" type="email" maxlength="120">
<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="btn" type="submit">Send report</button></form>`);

export function sitemapXml(rows) {
  const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows.map(r => `<url><loc>${x(SITE_URL + pageUrl(r.slug))}</loc>${r.deployed_at ? `<lastmod>${r.deployed_at.slice(0, 10)}</lastmod>` : ''}<priority>0.6</priority></url>`).join('\n')}
</urlset>
`;
}
