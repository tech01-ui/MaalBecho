// The public page of a company (/manufacturers/<name>/): the same drawing as the preview, plus the things search engines
// and social networks need (title, description, share picture, structured data) and the sitemap of all live pages.
import { esc } from '../build/templates.mjs';
import { SITE_URL } from './config.mjs';
import { renderPage } from './render.mjs';
import { ogImageFor } from './og.mjs';
import { formToken } from './security.mjs';
import { brochureAvailable } from './brochure.mjs';
import { REPORT_REASONS } from './admin.mjs';

const json = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
const abs = u => (/^https?:/i.test(u) ? u : SITE_URL + u);

const LOCALE = { en: 'en_IN', hi: 'hi_IN', gu: 'gu_IN', mr: 'mr_IN', ta: 'ta_IN', te: 'te_IN', kn: 'kn_IN', bn: 'bn_IN', pa: 'pa_IN', ur: 'ur_IN' };
const SAMPLE_ANSWER = 'Write your answer here.';
function areaServed(doc) {
  const { area } = doc.seo, p = doc.profile;
  if (area === 'world') return 'Worldwide';
  if (area === 'city' && p.city) return { '@type': 'City', name: p.city };
  if (area === 'state' && p.state) return { '@type': 'State', name: p.state };
  return { '@type': 'Country', name: 'India' };
}

/** Structured data for Google: the company, its products and its questions and answers. */
export function structuredData(doc, url, image = '') {
  const p = doc.profile, products = doc.sections.find(s => s.type === 'products' && !s.hidden)?.data.items.filter(i => i.name).slice(0, 24) || [];
  const org = { '@type': 'Organization', '@id': `${url}#org`, name: p.name, url, ...(p.logo ? { logo: abs(p.logo) } : {}), ...(p.tagline ? { description: p.tagline } : {}),
    ...(p.phone || p.whatsapp ? { telephone: p.phone || p.whatsapp } : {}), ...(p.email ? { email: p.email } : {}),
    ...(p.address || p.city ? { address: { '@type': 'PostalAddress', ...(p.address ? { streetAddress: p.address } : {}), ...(p.city ? { addressLocality: p.city } : {}), ...(p.state ? { addressRegion: p.state } : {}), ...(p.pincode ? { postalCode: p.pincode } : {}), addressCountry: 'IN' } } : {}),
    ...(image ? { image } : {}), areaServed: areaServed(doc), ...(founded(doc) ? { foundingDate: founded(doc) } : {}),
    ...(keywordList(doc).length ? { keywords: keywordList(doc).join(', '), knowsAbout: keywordList(doc) } : {}),
    ...(Object.values(p.socials).some(Boolean) || p.website ? { sameAs: [p.website, ...Object.values(p.socials)].filter(Boolean) } : {}) };
  const faq = (doc.sections.find(s => s.type === 'faq' && !s.hidden)?.data.items || []).filter(i => i.q && i.a && i.a !== SAMPLE_ANSWER);
  const graph = [org, { '@type': 'WebPage', '@id': url, url, name: doc.seo.title || p.name, ...(doc.seo.description ? { description: doc.seo.description } : {}), inLanguage: doc.lang === 'other' ? 'en' : doc.lang, isPartOf: { '@type': 'WebSite', name: 'Maalbecho', url: SITE_URL }, about: { '@id': `${url}#org` } },
    ...(faq.length ? [{ '@type': 'FAQPage', '@id': `${url}#faq`, mainEntity: faq.map(i => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) }] : []),
    ...(products.length ? [{ '@type': 'ItemList', '@id': `${url}#products`, name: `Products of ${p.name}`, numberOfItems: products.length,
      itemListElement: products.map((i, n) => ({ '@type': 'ListItem', position: n + 1, item: { '@type': 'Thing', name: i.name, ...(i.desc ? { description: i.desc } : {}), ...(i.image ? { image: abs(i.image) } : {}) } })) }] : [])];
  return { '@context': 'https://schema.org', '@graph': graph };
}
const founded = doc => { const y = doc.sections.find(s => s.type === 'about' && !s.hidden)?.data.founded || ''; return /^(18|19|20)\d\d$/.test(y) ? y : ''; };
const keywordList = doc => [doc.seo.keyword, ...doc.seo.keywords.split(',')].map(s => s.trim()).filter((s, i, a) => s && a.findIndex(x => x.toLowerCase() === s.toLowerCase()) === i);

/** { company, doc } from the database -> the full HTML of the live page. */
export async function renderPublic({ company, doc }) {
  const url = `${SITE_URL}/manufacturers/${company.slug}/`;
  const title = doc.seo.title || doc.profile.name, desc = doc.seo.description || doc.profile.tagline || doc.profile.name;
  const image = await ogImageFor(doc, company);
  const head = `<meta property="og:site_name" content="Maalbecho"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(title)}"><meta property="og:locale" content="${LOCALE[doc.lang] || 'en_IN'}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(image)}">
<link rel="icon" type="image/svg+xml" href="/lp/favicon.svg"><script type="application/ld+json">${json(structuredData(doc, url, image))}</script>
`;
  return renderPage(doc, company, { canonical: url, head, formToken: formToken('lead:' + company.slug), brochure: brochureAvailable(doc), scripts: '<script src="/manufacturers/assets/page.js" defer></script>' });
}

const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** rows: [{ slug, at }] -> sitemap XML of live company pages. */
export function sitemapXml(rows, extra = [{ loc: '/tools/', priority: '0.7' }, { loc: '/tools/digital-catalog/', priority: '0.7' }, { loc: '/tools/help', priority: '0.6' }]) {
  const url = r => `<url><loc>${xml(`${SITE_URL}/manufacturers/${r.slug}/`)}</loc>${r.at ? `<lastmod>${String(r.at).slice(0, 10)}</lastmod>` : ''}<priority>0.6</priority></url>`;
  const fixed = e => `<url><loc>${xml(SITE_URL + e.loc)}</loc><priority>${e.priority}</priority></url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...extra.map(fixed), ...rows.map(url)].join('\n')}\n</urlset>\n`;
}

// Rendered public pages are kept in memory for a few minutes; deploy, unpublish and "stop" clear them at once.
const cache = new Map(), TTL = 10 * 60 * 1000;
const pdfs = new Map(); // brochure PDFs, cleared together with the page
export const pageCache = {
  get: slug => { const h = cache.get(slug); return h && Date.now() - h.at < TTL ? h : null; },
  set: (slug, html, etag) => { if (cache.size > 2000) cache.clear(); cache.set(slug, { at: Date.now(), html, etag }); },
  pdf: slug => pdfs.get(slug), setPdf: (slug, buf) => { if (pdfs.size > 200) pdfs.clear(); pdfs.set(slug, buf); },
  clear: slug => { if (slug) { pdfs.delete(slug); return cache.delete(slug); } pdfs.clear(); cache.clear(); },
};

/** "Report this page": a visitor tells Maalbecho something is wrong. */
export const reportPage = ({ company, token, errors = [], values = {}, sent = false }) => {
  const v = k => esc(values[k] || '');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Report ${esc(company.name)} | Maalbecho</title><link rel="stylesheet" href="/manufacturers/assets/page.css"></head><body><div class="pg-thanks-page" style="text-align:left">
${sent ? `<h1>Thank you</h1><p>We received your report and the Maalbecho team will look at it.</p>` : `<h1>Report this page</h1><p>Tell us what is wrong with the page of <b>${esc(company.name)}</b>. The Maalbecho team will check it.</p>
${errors.length ? `<p class="pg-msg" role="alert">${errors.map(esc).join('<br>')}</p>` : ''}
<form class="pg-form" method="post" action="/manufacturers/${esc(company.slug)}/report"><input type="hidden" name="_ft" value="${esc(token)}"><div class="hp" aria-hidden="true"><label>Leave empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
<label>What is wrong?<select name="reason" required style="display:block;width:100%;margin-top:5px;padding:10px 12px;border:1px solid #b9c5cf;border-radius:8px;font:16px system-ui,Arial,sans-serif"><option value="">Choose...</option>${REPORT_REASONS.map(r => `<option${values.reason === r ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
<label>Tell us more (optional)<textarea name="details" rows="4" maxlength="1000">${v('details')}</textarea></label>
<label>Your email, if you want a reply (optional)<input name="email" type="email" maxlength="190" value="${v('email')}"></label><button class="pg-btn" type="submit">Send report</button></form>`}
<p style="margin-top:20px"><a href="/manufacturers/${esc(company.slug)}/">Back to the page</a></p></div></body></html>`;
};

/** The small page a buyer sees after sending the form without JavaScript. */
export const thanksPage = ({ company, name, text, heading }) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Thank you | ${esc(company.name)}</title><link rel="stylesheet" href="/manufacturers/assets/page.css"></head><body><div class="pg-thanks-page"><h1>${heading ? esc(heading) : `Thank you${name ? ', ' + esc(name.split(' ')[0]) : ''}!`}</h1><p>${esc(text)}</p>
<p><a class="pg-btn" href="/manufacturers/${esc(company.slug)}/">Back to ${esc(company.name)}</a></p></div></body></html>`;
