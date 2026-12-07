// The catalog page model. A page is JSON:
//   { v, look: {theme, accent, lang}, brand: {logo, logoAlt}, contact: {...}, seo: {...}, sections: [{ type, on, data }] }
// Every group and section type has a field schema: the editor builds its forms from it, and normalizePage() uses it to
// clean whatever the browser sends. All values are plain text (no HTML); the renderer escapes everything.
// Pictures must be the company's own uploads (/uploads/c/<companyId>/...), so a page can never load outside images.
import crypto from 'node:crypto';
import { cleanText, cleanMulti } from '../../build/lib/sections.mjs';

export const THEMES = [['clean', 'Clean'], ['bold', 'Bold'], ['catalog', 'Catalog']];
export const ACCENTS = [['orange', 'Orange', '#ed8136'], ['blue', 'Blue', '#1f6feb'], ['green', 'Green', '#15803d'], ['red', 'Red', '#c62828'],
  ['purple', 'Purple', '#6d28d9'], ['teal', 'Teal', '#0f766e'], ['navy', 'Dark blue', '#12283d']];
export const cleanHex = v => { const s = String(v ?? '').trim().toLowerCase(); return /^#[0-9a-f]{6}$/.test(s) ? s : ''; };
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
/** The page colour for a look: a preset, or the company's own hex when accent is "custom". */
export function accentOf(look) {
  const custom = look.accent === 'custom' ? cleanHex(look.custom) : '';
  if (custom) { const l = lum(custom); return { hex: custom, custom: true, on: l > 0.35 ? '#12283d' : '#ffffff', dark: l < 0.12 }; }
  const a = ACCENTS.find(x => x[0] === look.accent) || ACCENTS[0];
  return { hex: a[2], custom: false, on: null, dark: a[0] === 'navy' };
}
export const LANGS = [['en', 'English'], ['hi', 'हिन्दी (Hindi)'], ['gu', 'ગુજરાતી (Gujarati)'], ['mr', 'मराठी (Marathi)'], ['ta', 'தமிழ் (Tamil)'], ['te', 'తెలుగు (Telugu)'],
  ['kn', 'ಕನ್ನಡ (Kannada)'], ['ml', 'മലയാളം (Malayalam)'], ['bn', 'বাংলা (Bengali)'], ['pa', 'ਪੰਜਾਬੀ (Punjabi)'], ['ur', 'اردو (Urdu)'], ['other', 'Other / mixed']];

const TXT = (name, label, max, extra = {}) => ({ k: 'text', name, label, max, ...extra });
const AREA = (name, label, max, rows = 3, extra = {}) => ({ k: 'textarea', name, label, max, rows, ...extra });
const IMG = (name, label, extra = {}) => ({ k: 'image', name, altName: `${name}Alt`, label, ...extra });

// Settings groups (not sections): shown at the top of the editor.
export const GROUPS = [
  { id: 'look', label: 'Look and language', fields: [
    { k: 'select', name: 'theme', label: 'Look', options: THEMES },
    { k: 'select', name: 'accent', label: 'Colour', options: [...ACCENTS.map(a => [a[0], a[1]]), ['custom', 'Your own colour']] },
    { k: 'hex', name: 'custom', label: 'Your own colour' },
    { k: 'select', name: 'lang', label: 'Main language of your page', options: LANGS, help: 'You can write your page in any language. It is shown exactly as you type it.' }] },
  { id: 'brand', label: 'Logo', fields: [IMG('logo', 'Company logo', { help: 'A square logo looks best. JPG, PNG or WebP, up to 10 MB.' })] },
  { id: 'contact', label: 'Contact details', fields: [
    { k: 'phone', name: 'phone', label: 'Phone number', max: 20, help: 'Buyers tap this to call you.' },
    { k: 'phone', name: 'whatsapp', label: 'WhatsApp number', max: 20, help: 'Leave empty to use the phone number.' },
    { k: 'email', name: 'email', label: 'Email for buyers', max: 120 },
    AREA('address', 'Address', 300, 2),
    TXT('city', 'City', 60),
    { k: 'url', name: 'maps', label: 'Google Maps link (optional)', max: 300, help: 'Open your place in Google Maps, press Share, copy the link.' },
    { k: 'url', name: 'website', label: 'Your website (optional)', max: 300 },
    { k: 'url', name: 'linkedin', label: 'LinkedIn (optional)', max: 300 },
    { k: 'url', name: 'facebook', label: 'Facebook (optional)', max: 300 },
    { k: 'url', name: 'instagram', label: 'Instagram (optional)', max: 300 },
    { k: 'url', name: 'x', label: 'X / Twitter (optional)', max: 300 },
    { k: 'url', name: 'youtube', label: 'YouTube (optional)', max: 300 }] },
  { id: 'seo', label: 'Google and sharing (optional)', fields: [
    TXT('title', 'Title in Google', 70, { help: 'Leave empty to use your company name and city.' }),
    AREA('description', 'Description in Google', 200, 2, { help: 'Leave empty to use the line under your headline.' })] },
];

export const SECTION_TYPES = [
  { id: 'hero', label: 'Top banner', desc: 'Headline, one line about you and a big photo', fields: [
    TXT('headline', 'Headline', 90), AREA('text', 'One line about your company', 240, 2), IMG('image', 'Banner photo'), TXT('button', 'Button text', 30)] },
  { id: 'about', label: 'About us', desc: 'Your story, year started and location', fields: [
    TXT('title', 'Heading', 80), AREA('text', 'About your company', 1500, 6), TXT('year', 'Year started', 4), TXT('location', 'Factory / office location', 80), IMG('image', 'Photo (optional)')] },
  { id: 'products', label: 'Products', desc: 'Product cards with an Enquire button', fields: [
    TXT('title', 'Heading', 80), AREA('intro', 'Short line above the products (optional)', 300, 2),
    { k: 'list', name: 'items', label: 'Products', itemLabel: 'Product', min: 0, max: 60, ids: true, fields: [
      TXT('name', 'Product name', 80), AREA('details', 'Short details (size, material, use)', 300, 2), TXT('price', 'Price or minimum order (optional)', 60), IMG('image', 'Product photo')],
    sampleItem: { name: '', details: '', price: '', image: '', imageAlt: '' } }] },
  { id: 'why', label: 'Why choose us', desc: '3 to 6 strong points', fields: [
    TXT('title', 'Heading', 80),
    { k: 'list', name: 'items', label: 'Points', itemLabel: 'Point', min: 0, max: 6, fields: [TXT('title', 'Point', 60), AREA('text', 'Short explanation', 200, 2)], sampleItem: { title: '', text: '' } }] },
  { id: 'numbers', label: 'Numbers', desc: 'Years, clients, cities…', fields: [
    { k: 'list', name: 'items', label: 'Numbers', itemLabel: 'Number', min: 0, max: 4, fields: [TXT('number', 'Number', 20), TXT('label', 'What it means', 60)], sampleItem: { number: '', label: '' } }] },
  { id: 'gallery', label: 'Gallery', desc: 'Photos of your factory, machines and work', fields: [
    TXT('title', 'Heading', 80),
    { k: 'list', name: 'items', label: 'Photos', itemLabel: 'Photo', min: 0, max: 12, fields: [IMG('image', 'Photo'), TXT('caption', 'Caption (optional)', 80)], sampleItem: { image: '', imageAlt: '', caption: '' } }] },
  { id: 'proof', label: 'Certificates and clients', desc: 'Certificates, client logos and customer words', fields: [
    TXT('title', 'Heading', 80),
    { k: 'list', name: 'certs', label: 'Certificates', itemLabel: 'Certificate', min: 0, max: 12, fields: [IMG('image', 'Certificate picture'), TXT('name', 'Name (e.g. ISO 9001:2015)', 80)], sampleItem: { image: '', imageAlt: '', name: '' } },
    { k: 'list', name: 'clients', label: 'Client logos', itemLabel: 'Client', min: 0, max: 24, fields: [IMG('image', 'Logo'), TXT('name', 'Client name', 80)], sampleItem: { image: '', imageAlt: '', name: '' } },
    { k: 'list', name: 'quotes', label: 'Customer words', itemLabel: 'Customer', min: 0, max: 6, fields: [AREA('text', 'What they said', 400, 3), TXT('name', 'Name', 80), TXT('company', 'Company and city', 80)], sampleItem: { text: '', name: '', company: '' } }] },
  { id: 'faq', label: 'Questions (FAQ)', desc: 'Questions buyers often ask', fields: [
    TXT('title', 'Heading', 80),
    { k: 'list', name: 'items', label: 'Questions', itemLabel: 'Question', min: 0, max: 15, fields: [TXT('q', 'Question', 160), AREA('a', 'Answer', 800, 3)], sampleItem: { q: '', a: '' } }] },
  { id: 'contact', label: 'Contact and enquiry form', desc: 'Your details and the enquiry form', fields: [
    TXT('title', 'Heading', 80), AREA('text', 'Short line above the form', 300, 2)] },
];
export const TYPE = Object.fromEntries(SECTION_TYPES.map(t => [t.id, t]));
export const ORDER = SECTION_TYPES.map(t => t.id);

// ---------------------------------------------------------------- cleaning helpers
export function cleanPhone(v) {
  let d = String(v ?? '').replace(/[^\d+]/g, '');
  const plus = d.startsWith('+'); d = d.replace(/\+/g, '');
  if (!plus) {
    if (d.length === 11 && d.startsWith('0')) d = d.slice(1);        // 0 + 10 digits (mobile or landline with STD code)
    if (d.length === 10) return `+91${d}`;                            // Indian number without country code
    if (d.length === 12 && d.startsWith('91')) return `+${d}`;
  }
  return d.length >= 8 && d.length <= 15 ? `+${d}` : '';
}
export const cleanEmail = v => { const s = String(v ?? '').trim().toLowerCase().slice(0, 120); return /^[^@\s<>"']+@[^@\s<>"']+\.[a-z]{2,}$/.test(s) ? s : ''; };
export const cleanUrl = v => { const s = String(v ?? '').trim(); return /^https:\/\/[^\s"'<>]{3,300}$/i.test(s) ? s : (/^http:\/\/[^\s"'<>]{3,300}$/i.test(s) ? s.replace(/^http:/i, 'https:') : ''); };
export const imageRe = companyId => new RegExp(`^/uploads/c/${Number(companyId)}/[a-f0-9]{12}-\\d{2,4}\\.webp$`);
const newId = () => crypto.randomBytes(5).toString('hex');

function normField(f, raw, companyId) {
  switch (f.k) {
    case 'text': return cleanText(raw, f.max);
    case 'textarea': return cleanMulti(raw, f.max);
    case 'select': { const ok = f.options.map(o => o[0]); return ok.includes(raw) ? raw : ok[0]; }
    case 'hex': return cleanHex(raw);
    case 'phone': return cleanPhone(raw);
    case 'email': return cleanEmail(raw);
    case 'url': return cleanUrl(raw);
    case 'image': { const s = String(raw ?? '').trim(); return imageRe(companyId).test(s) ? s : ''; }
    default: return '';
  }
}
function normFields(fields, d, companyId, errors, where) {
  const out = {};
  const src = d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  for (const f of fields) {
    if (f.k === 'list') {
      let arr = Array.isArray(src[f.name]) ? src[f.name].filter(x => x && typeof x === 'object') : [];
      if (arr.length > f.max) { errors.push(`${where}: at most ${f.max} ${f.label.toLowerCase()} (you have ${arr.length}).`); arr = arr.slice(0, f.max); }
      const seen = new Set();
      out[f.name] = arr.map(it => {
        const o = normFields(f.fields, it, companyId, errors, where);
        if (f.ids) { let id = /^[a-z0-9]{6,12}$/.test(String(it.id || '')) ? it.id : newId(); while (seen.has(id)) id = newId(); seen.add(id); o.id = id; }
        return o;
      });
    } else {
      out[f.name] = normField(f, src[f.name], companyId);
      if (f.k === 'image') out[f.altName] = out[f.name] ? cleanText(src[f.altName], 140) : '';
    }
  }
  return out;
}

/** Anything in -> { page, errors }. Unknown keys are dropped; every section type appears exactly once. */
export function normalizePage(input, companyId) {
  const errors = [];
  let p = input;
  if (typeof input === 'string') { try { p = JSON.parse(input || '{}'); } catch { p = {}; errors.push('The page data could not be read. Reload the editor and try again.'); } }
  if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
  const page = { v: 1 };
  for (const g of GROUPS) page[g.id] = normFields(g.fields, p[g.id], companyId, errors, g.label);
  if (page.look.accent === 'custom' && !page.look.custom) page.look.accent = 'orange';
  const seen = new Set();
  page.sections = [];
  for (const s of Array.isArray(p.sections) ? p.sections : []) {
    const t = s && TYPE[s.type]; if (!t || seen.has(t.id)) continue;
    seen.add(t.id);
    page.sections.push({ type: t.id, on: s.on !== false, data: normFields(t.fields, s.data, companyId, errors, t.label) });
  }
  for (const id of ORDER) if (!seen.has(id)) page.sections.push({ type: id, on: false, data: normFields(TYPE[id].fields, {}, companyId, errors, TYPE[id].label) });
  return { page, errors };
}

export const section = (page, type) => page.sections.find(s => s.type === type);
export const products = page => { const s = section(page, 'products'); return s && s.on ? s.data.items.filter(i => i.name) : []; };

/** Ready-to-deploy checklist. */
export function checklist(page) {
  const prods = products(page);
  const items = [
    { key: 'logo', label: 'Add your logo', ok: !!page.brand.logo },
    { key: 'headline', label: 'Write a headline', ok: !!section(page, 'hero')?.data.headline },
    { key: 'products', label: 'Add at least 3 products with photos', ok: prods.filter(p => p.image).length >= 3 },
    { key: 'phone', label: 'Add a phone number', ok: !!page.contact.phone },
  ];
  const done = items.filter(i => i.ok).length;
  return { items, ready: done === items.length, percent: Math.round((done / items.length) * 100) };
}

/** Every image path the page uses (for clean-up and checks). */
export function imagesOf(page) {
  const out = [];
  const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); else if (typeof v === 'string' && v.startsWith('/uploads/c/')) out.push(v); };
  walk(page);
  return out;
}
