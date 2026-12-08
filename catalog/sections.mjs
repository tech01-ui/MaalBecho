// The company page is stored as data (not HTML): { template, lang, accent, profile, sections[], seo }.
// This file describes every section (the editor forms are built from it), cleans whatever the browser sends,
// builds the first draft from the quick-setup answers, and works out the "ready to deploy" checklist.
// Because the page is built from cleaned data and everything is escaped when it is drawn, a company can never add script or layout-breaking code.
import crypto from 'node:crypto';
import { cleanText, cleanMulti } from '../build/lib/sections.mjs';
import { normalizePhone, isPhone, isEmail, normalizeEmail } from './validate.mjs';
import { normHex } from './color.mjs';

export const MAX_SECTIONS = 30;
export const MAX_DOC_BYTES = 400 * 1024;
export const TEMPLATES = [['clean', 'Clean', 'Light and simple'], ['bold', 'Bold', 'Dark headline, strong colour'], ['catalog', 'Catalog', 'Made for many products']];
export const ACCENTS = [['#ed8136', 'Orange'], ['#12283d', 'Navy'], ['#1f7a4d', 'Green'], ['#1d5fa8', 'Blue'], ['#c0392b', 'Red'], ['#6b3fa0', 'Purple']];
export const LANGS = [['en', 'English'], ['hi', 'Hindi'], ['gu', 'Gujarati'], ['mr', 'Marathi'], ['ta', 'Tamil'], ['te', 'Telugu'], ['kn', 'Kannada'], ['bn', 'Bengali'], ['pa', 'Punjabi'], ['ur', 'Urdu'], ['other', 'Other']];

const ITEM_IMG = { k: 'image', name: 'src', altName: 'alt', label: 'Photo' };
const sel = (name, label, options, extra = {}) => ({ k: 'select', name, label, options, ...extra }); // the FIRST option is the default
const EYEBROW = { k: 'text', name: 'eyebrow', label: 'Small label above the heading (optional)', max: 40 };
const INTRO = { k: 'textarea', name: 'intro', label: 'Short text under the heading (optional)', max: 300, rows: 2 };
const COLS = [['3', '3'], ['2', '2'], ['4', '4']];
const SIDE = [['right', 'Right'], ['left', 'Left']];
export const BG_OPTIONS = [['auto', 'Automatic'], ['white', 'White'], ['light', 'Light'], ['dark', 'Dark'], ['accent', 'Accent colour']];

export const SECTION_TYPES = [
  { id: 'hero', label: 'Top banner', desc: 'Headline, photo and main button', single: true, fields: [
    { k: 'text', name: 'headline', label: 'Headline', max: 120, help: 'One strong line. Example: Steel pipes and fittings for builders.' },
    { k: 'textarea', name: 'subline', label: 'A few words under it', max: 300, rows: 2 },
    { k: 'text', name: 'button', label: 'Button text', max: 30 },
    sel('layout', 'Layout', [['split', 'Text and photo side by side'], ['background', 'Photo as the background'], ['text', 'Text only']]),
    sel('align', 'Position of the text and buttons', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']]),
    { k: 'image', name: 'image', altName: 'imageAlt', label: 'Main photo', showIf: ['layout', ['split', 'background']], help: 'Side by side: 1200 x 900 px. Background: 1920 x 1080 px (wide).' },
    sel('imageSide', 'Photo on the', [['right', 'Right (text on the left)'], ['left', 'Left (text on the right)']], { showIf: ['layout', ['split']] }),
    sel('imageSize', 'Photo size', [['medium', 'Medium'], ['small', 'Small'], ['large', 'Large']], { showIf: ['layout', ['split']] }),
    sel('overlay', 'Darkness over the photo', [['medium', 'Medium'], ['light', 'Light'], ['dark', 'Dark']], { showIf: ['layout', ['background']], help: 'Keeps the words easy to read on top of the photo.' }),
    sel('height', 'Banner height', [['standard', 'Standard'], ['compact', 'Compact'], ['tall', 'Tall']], { showIf: ['layout', ['background']] }),
    sel('whatsapp', 'Show the WhatsApp button', [['yes', 'Yes'], ['no', 'No']])],
    sample: { headline: 'Your headline here', subline: 'Say in one or two lines what you make and who you serve.', button: 'Get a quote', image: '', imageAlt: '', layout: 'split', align: 'left', imageSide: 'right', imageSize: 'medium', overlay: 'medium', height: 'standard', whatsapp: 'yes' } },
  { id: 'about', label: 'About us', desc: 'Your company story', fields: [
    EYEBROW, { k: 'text', name: 'title', label: 'Heading', max: 80 }, { k: 'textarea', name: 'text', label: 'Your story', max: 3000, rows: 6, help: 'Leave a blank line between paragraphs.' },
    { k: 'text', name: 'founded', label: 'Year started (optional)', max: 4 },
    { k: 'image', name: 'image', altName: 'imageAlt', label: 'Photo (optional)', help: 'Best size: 1200 x 900 px.' }, sel('imageSide', 'Photo on the', SIDE)],
    sample: { eyebrow: '', title: 'About us', text: 'Tell buyers your story: how long you have worked, what makes your products good, and who you serve.', founded: '', image: '', imageAlt: '', imageSide: 'right' } },
  { id: 'products', label: 'Products', desc: 'Product cards with an Enquire button', single: true, fields: [
    EYEBROW, { k: 'text', name: 'title', label: 'Heading', max: 80 }, INTRO, { k: 'text', name: 'button', label: 'Button text', max: 30 },
    sel('columns', 'Products in a row (on a computer)', COLS), sel('shape', 'Photo shape', [['landscape', 'Wide'], ['square', 'Square']]),
    { k: 'list', name: 'items', label: 'Products', itemLabel: 'Product', max: 24, fields: [
      { k: 'text', name: 'name', label: 'Product name', max: 80 }, { k: 'textarea', name: 'desc', label: 'Short details', max: 300, rows: 3 },
      { k: 'text', name: 'price', label: 'Price or range (optional)', max: 40 }, { ...ITEM_IMG, name: 'image', altName: 'imageAlt' }], sampleItem: { name: '', desc: '', price: '', image: '', imageAlt: '' } }],
    sample: { eyebrow: '', title: 'Our products', intro: '', button: 'Enquire', columns: '3', shape: 'landscape', items: [] } },
  { id: 'why', label: 'Why choose us', desc: 'Three to six strong points', fields: [
    EYEBROW, { k: 'text', name: 'title', label: 'Heading', max: 80 }, INTRO, sel('style', 'Style', [['numbers', 'Numbers'], ['ticks', 'Ticks']]),
    { k: 'list', name: 'items', label: 'Points', itemLabel: 'Point', max: 6, fields: [{ k: 'text', name: 'title', label: 'Point', max: 60 }, { k: 'textarea', name: 'text', label: 'Details', max: 200, rows: 2 }], sampleItem: { title: '', text: '' } }],
    sample: { eyebrow: '', title: 'Why choose us', intro: '', style: 'numbers', items: [{ title: 'Good quality', text: 'Say how you check your products.' }, { title: 'Fair price', text: 'Say what makes your price fair.' }, { title: 'On-time delivery', text: 'Say how fast you deliver.' }] } },
  { id: 'numbers', label: 'Numbers', desc: 'Big numbers, like years or clients', fields: [
    { k: 'list', name: 'items', label: 'Numbers', itemLabel: 'Number', max: 4, fields: [{ k: 'text', name: 'number', label: 'Number', max: 20 }, { k: 'text', name: 'label', label: 'What it is', max: 60 }], sampleItem: { number: '', label: '' } }],
    sample: { items: [{ number: '15+', label: 'years of work' }, { number: '200+', label: 'happy clients' }, { number: '12', label: 'states served' }] } },
  { id: 'gallery', label: 'Photo gallery', desc: 'Factory, machines and work', fields: [
    EYEBROW, { k: 'text', name: 'title', label: 'Heading', max: 80 }, INTRO, sel('columns', 'Photos in a row (on a computer)', COLS),
    { k: 'list', name: 'items', label: 'Photos', itemLabel: 'Photo', max: 12, fields: [ITEM_IMG], sampleItem: { src: '', alt: '' } }],
    sample: { eyebrow: '', title: 'Our factory', intro: '', columns: '3', items: [] } },
  { id: 'proof', label: 'Certificates and clients', desc: 'Logos and certificates', fields: [
    EYEBROW, { k: 'text', name: 'title', label: 'Heading', max: 80 }, INTRO,
    { k: 'list', name: 'items', label: 'Items', itemLabel: 'Item', max: 12, fields: [{ ...ITEM_IMG, label: 'Logo or certificate' }, { k: 'text', name: 'name', label: 'Name', max: 60 }], sampleItem: { src: '', alt: '', name: '' } }],
    sample: { eyebrow: '', title: 'Trusted by', intro: '', items: [] } },
  { id: 'testimonials', label: 'Customer words', desc: 'What buyers say about you', fields: [
    EYEBROW, { k: 'text', name: 'title', label: 'Heading', max: 80 }, INTRO,
    { k: 'list', name: 'items', label: 'Quotes', itemLabel: 'Quote', max: 6, fields: [{ k: 'textarea', name: 'quote', label: 'What they said', max: 400, rows: 3 }, { k: 'text', name: 'name', label: 'Name', max: 60 }, { k: 'text', name: 'role', label: 'Company or role', max: 80 }], sampleItem: { quote: '', name: '', role: '' } }],
    sample: { eyebrow: '', title: 'What buyers say', intro: '', items: [{ quote: 'Write a real quote from a real customer here.', name: 'Customer name', role: 'Company, city' }] } },
  { id: 'faq', label: 'Questions and answers', desc: 'Questions buyers often ask', fields: [
    EYEBROW, { k: 'text', name: 'title', label: 'Heading', max: 80 }, INTRO,
    { k: 'list', name: 'items', label: 'Questions', itemLabel: 'Question', max: 10, fields: [{ k: 'text', name: 'q', label: 'Question', max: 200 }, { k: 'textarea', name: 'a', label: 'Answer', max: 800, rows: 3 }], sampleItem: { q: '', a: '' } }],
    sample: { eyebrow: '', title: 'Questions buyers ask', intro: '', items: [{ q: 'What is the minimum order?', a: 'Write your answer here.' }, { q: 'Do you deliver across India?', a: 'Write your answer here.' }] } },
  { id: 'text', label: 'Free text', desc: 'A heading and some text', fields: [{ k: 'text', name: 'title', label: 'Heading', max: 80 }, { k: 'textarea', name: 'text', label: 'Text', max: 3000, rows: 6 }],
    sample: { title: 'More about us', text: '' } },
  { id: 'contact', label: 'Contact and enquiry form', desc: 'Phone, address and the lead form', single: true, fields: [
    { k: 'text', name: 'title', label: 'Heading', max: 80 }, { k: 'textarea', name: 'text', label: 'Short text above the form', max: 300, rows: 2 },
    { k: 'text', name: 'button', label: 'Form button text', max: 30 },
    sel('brochure', 'Offer a brochure (PDF) to download', [['on', 'Yes'], ['off', 'No']], { help: 'We make it from your page and show it as its own section just above the footer. Buyers give their name and phone to get it, and you receive them as enquiries.' }),
    { k: 'text', name: 'brochureTitle', label: 'Brochure section heading', max: 80, showIf: ['brochure', ['on']], help: 'Leave empty to use "Download our brochure".' },
    { k: 'textarea', name: 'brochureText', label: 'Brochure section text', max: 200, rows: 2, showIf: ['brochure', ['on']] }],
    sample: { title: 'Send us your enquiry', text: 'Tell us what you need. We will call you back.', button: 'Send enquiry', brochure: 'on', brochureTitle: '', brochureText: '' } },
];
// Company details form (the editor builds it from this list). A name like "socials.linkedin" means profile.socials.linkedin.
export const PROFILE_FIELDS = [
  { k: 'text', name: 'name', label: 'Company name', max: 80 },
  { k: 'text', name: 'tagline', label: 'What you make or sell (one line)', max: 120, help: 'Shown in the footer and on search results.' },
  { k: 'image', name: 'logo', label: 'Logo' },
  { k: 'text', name: 'phone', label: 'Phone number', max: 20, help: 'Buyers tap it to call you.' },
  { k: 'text', name: 'whatsapp', label: 'WhatsApp number', max: 20, help: 'Buyers tap it to chat with you.' },
  { k: 'textarea', name: 'whatsappMessage', label: 'WhatsApp message (the first words a buyer sends)', max: 200, rows: 2, help: 'It is already typed when a buyer taps a WhatsApp button, and they can change it before sending. Write {company} where your company name should go. Example: Hello {company}, I saw your page and I need a quote.' },
  { k: 'text', name: 'email', label: 'Email for enquiries', max: 190, help: 'New enquiries are sent here.' },
  { k: 'text', name: 'address', label: 'Street address', max: 200 },
  { k: 'text', name: 'city', label: 'City', max: 60 }, { k: 'text', name: 'state', label: 'State', max: 60 },
  { k: 'text', name: 'pincode', label: 'PIN code', max: 6, help: 'Six numbers. It helps Google show your page to buyers near you.' },
  { k: 'text', name: 'mapUrl', label: 'Google Maps link (optional)', max: 300, help: 'Open your place in Google Maps, press Share, and paste the link. Buyers get a "Get directions" button.' },
  { k: 'text', name: 'website', label: 'Your website (optional)', max: 300, help: 'Must start with https://' },
  { k: 'text', name: 'socials.linkedin', label: 'LinkedIn page (optional)', max: 300 }, { k: 'text', name: 'socials.facebook', label: 'Facebook page (optional)', max: 300 },
  { k: 'text', name: 'socials.instagram', label: 'Instagram page (optional)', max: 300 }, { k: 'text', name: 'socials.youtube', label: 'YouTube channel (optional)', max: 300 },
];
// Search and share settings (the "Search and share" tab). title and description are kept in their own columns, the rest in seo_json.
export const SEO_AREAS = [['india', 'All of India'], ['state', 'My state'], ['city', 'My city and nearby'], ['world', 'India and other countries']];
export const SEO_INDEX = [['yes', 'Yes, show my page on Google'], ['no', 'No, hide it from Google (only people with the link can open it)']];
/** "a, b ,A, c" -> "a, b, c": up to 10 search words or phrases, no repeats. */
export function cleanKeywords(v) {
  const out = [], seen = new Set();
  for (const w of String(v ?? '').split(/[,\n;]/)) {
    const t = cleanText(w, 40); if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase()); out.push(t); if (out.length === 10) break;
  }
  return out.join(', ');
}
export function normalizeSeo(s, ctx) {
  s = s && typeof s === 'object' ? s : {};
  return {
    title: cleanText(s.title, 70), description: cleanText(s.description, 200),
    keyword: cleanText(s.keyword, 60), keywords: cleanKeywords(s.keywords), image: /^\/uploads\//.test(String(s.image || '')) ? cleanImg(s.image, ctx.companyId) : '', // only a photo uploaded here
    area: SEO_AREAS.some(a => a[0] === s.area) ? s.area : 'india', index: s.index === 'no' ? 'no' : 'yes',
  };
}
export const TYPE = Object.fromEntries(SECTION_TYPES.map(t => [t.id, t]));

// ---------------------------------------------------------------- cleaning
const newId = () => crypto.randomBytes(4).toString('hex');
export const cleanUrl = v => { const s = String(v ?? '').trim(); return /^https:\/\/[^\s"'<>]{4,300}$/i.test(s) ? s : ''; };
const imgRe = id => new RegExp(`^/uploads/tools/${id}/[a-f0-9]{12}-\\d+\\.webp$`);
const cleanImg = (v, companyId) => { const s = String(v ?? '').trim(); return imgRe(companyId).test(s) || /^https:\/\/[^\s"'<>]{4,500}$/i.test(s) ? s : ''; };

function normField(f, raw, ctx) {
  switch (f.k) {
    case 'text': return cleanText(raw, f.max);
    case 'textarea': return cleanMulti(raw, f.max);
    case 'select': return f.options.map(o => o[0]).includes(raw) ? raw : f.options[0][0];
    case 'image': return cleanImg(raw, ctx.companyId);
    case 'list': return (Array.isArray(raw) ? raw.slice(0, f.max) : []).filter(x => x && typeof x === 'object').map(it => normData(f.fields, it, ctx));
    default: return '';
  }
}
function normData(fields, d, ctx) {
  const out = {};
  for (const f of fields) {
    out[f.name] = normField(f, d?.[f.name], ctx);
    if (f.k === 'image' && f.altName) out[f.altName] = cleanText(d?.[f.altName], 160);
  }
  return out;
}

export function normalizeProfile(p, ctx) {
  p = p && typeof p === 'object' ? p : {};
  const s = p.socials && typeof p.socials === 'object' ? p.socials : {};
  const phone = normalizePhone(p.phone), wa = normalizePhone(p.whatsapp), email = normalizeEmail(p.email);
  return {
    name: cleanText(p.name, 80), tagline: cleanText(p.tagline, 120), logo: cleanImg(p.logo, ctx.companyId),
    phone: isPhone(phone) ? phone : '', whatsapp: isPhone(wa) ? wa : '', whatsappMessage: String(p.whatsappMessage ?? '').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200), email: isEmail(email) ? email : '',
    address: cleanText(p.address, 200), city: cleanText(p.city, 60), state: cleanText(p.state, 60), pincode: /^\d{6}$/.test(String(p.pincode ?? '').replace(/\s/g, '')) ? String(p.pincode).replace(/\s/g, '') : '', website: cleanUrl(p.website), mapUrl: cleanUrl(p.mapUrl),
    socials: { linkedin: cleanUrl(s.linkedin), facebook: cleanUrl(s.facebook), instagram: cleanUrl(s.instagram), youtube: cleanUrl(s.youtube) },
  };
}

/** Anything from the browser in -> a clean doc out. Never throws. notes = gentle messages for the writer. */
export function normalizeDoc(raw, { companyId }) {
  const ctx = { companyId }, notes = [];
  const d = raw && typeof raw === 'object' ? raw : {};
  const sections = []; const seen = new Set(), ids = new Set();
  const list = Array.isArray(d.sections) ? d.sections : [];
  if (list.length > MAX_SECTIONS) notes.push(`A page can have at most ${MAX_SECTIONS} sections. The extra ones were left out.`);
  for (const s of list.slice(0, MAX_SECTIONS)) {
    const t = s && TYPE[s.type]; if (!t) continue;
    if (t.single && seen.has(t.id)) continue; seen.add(t.id);
    let id = /^[a-z0-9]{6,12}$/.test(String(s.id)) ? String(s.id) : newId(); while (ids.has(id)) id = newId(); ids.add(id);
    sections.push({ id, type: t.id, hidden: s.hidden === true, bg: BG_OPTIONS.some(o => o[0] === s.bg) ? s.bg : 'auto', data: normData(t.fields, s.data, ctx) });
  }
  const lang = LANGS.some(l => l[0] === d.lang) ? d.lang : 'en';
  const doc = {
    template: TEMPLATES.some(t => t[0] === d.template) ? d.template : 'clean',
    accent: normHex(d.accent) || ACCENTS[0][0], lang, // any #rrggbb brand colour is allowed
    profile: normalizeProfile(d.profile, ctx), sections,
    seo: normalizeSeo(d.seo, ctx),
  };
  if (Buffer.byteLength(JSON.stringify(doc)) > MAX_DOC_BYTES) notes.push('The page is very large. Please remove some photos or text.');
  return { doc, notes };
}

// ---------------------------------------------------------------- first draft from the quick setup
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** setup = answers of the quick-setup screens. Sections that only hold sample text start switched OFF, so no placeholder text goes live by mistake. */
export function buildDoc(setup, { companyId, defaults = {} }) {
  const prof = normalizeProfile({ ...setup, name: setup.name || defaults.name, city: setup.city ?? defaults.city, state: setup.state ?? defaults.state, email: setup.email || defaults.email, socials: {} }, { companyId });
  const sec = (type, data, hidden = false) => ({ id: newId(), type, hidden, data: { ...structuredClone(TYPE[type].sample), ...data } });
  const place = [prof.city, prof.state].filter(Boolean).join(', ');
  const products = (Array.isArray(setup.products) ? setup.products : []).slice(0, 6).filter(p => p && String(p.name || '').trim()).map(p => ({ name: p.name, desc: p.desc, price: '', image: p.image, imageAlt: p.name }));
  const about = cleanMulti(setup.about, 3000);
  const raw = {
    template: setup.template, accent: setup.accent, lang: setup.lang, profile: prof,
    seo: { title: `${prof.name}${place ? `, ${place}` : ''}`.slice(0, 70), description: cleanText(`${cap(prof.tagline)}. ${prof.name}${place ? ` in ${place}` : ''}.`, 200) },
    sections: [
      sec('hero', { headline: cap(prof.tagline) || prof.name, subline: place ? `${prof.name}, ${place}` : prof.name, image: setup.heroImage || '', imageAlt: prof.name }),
      sec('about', { text: about }, !about),
      sec('products', { items: products }, !products.length),
      sec('why', {}, true), sec('numbers', {}, true), sec('gallery', {}, true), sec('proof', {}, true), sec('testimonials', {}, true), sec('faq', {}, true),
      sec('contact', {}),
    ],
  };
  return normalizeDoc(raw, { companyId }).doc;
}

// ---------------------------------------------------------------- example text
// New sections start with example text that shows what to write. It must be changed before the page goes online:
// these lines would look careless, and the example numbers ("200+ happy clients") would be untrue.
export const SAMPLE_TEXTS = [...new Set(SECTION_TYPES.flatMap(t => {
  const out = [], walk = (o, k) => { if (typeof o === 'string') { if (/^(headline|subline|text|quote|name|role|a)$/.test(k) && /^(Your headline here|Say |Tell buyers|Write |Customer name$|Company, city$)/.test(o)) out.push(o); } else if (o && typeof o === 'object') for (const x in o) walk(o[x], x); };
  walk(t.sample, ''); return out;
}))];
const SAMPLE_NUMBERS = TYPE.numbers.sample.items.map(i => `${i.number}|${i.label}`);
/** Labels of the switched-on sections that still have example text, for example ["About us", "Numbers"]. */
export function sampleSections(doc) {
  const has = o => (typeof o === 'string' ? SAMPLE_TEXTS.includes(o.trim()) : o && typeof o === 'object' && Object.values(o).some(has));
  return [...new Set(doc.sections.filter(s => !s.hidden && TYPE[s.type] && (has(s.data) || (s.type === 'numbers' && s.data.items.some(i => SAMPLE_NUMBERS.includes(`${i.number}|${i.label}`)))))
    .map(s => TYPE[s.type].label))];
}

// ---------------------------------------------------------------- ready-to-deploy checklist
/** items: { key, label, done, required, hint } and a percent over the items. */
export function checklist(doc, { verified = false } = {}) {
  // A rule about a section only counts while that section is switched ON. A section that is off cannot be "missing" anything.
  const on = type => doc.sections.find(s => s.type === type && !s.hidden);
  const hero = on('hero'), products = on('products'), contact = on('contact'), samples = sampleSections(doc);
  const named = (products?.data.items || []).filter(i => i.name);
  const items = [
    { key: 'name', label: 'Company name', done: doc.profile.name.length >= 2, required: true, hint: 'Add it under Company details.' },
    hero && { key: 'headline', label: 'Headline on the top banner', done: !!hero.data.headline, required: true, hint: 'Write a headline in the Top banner section.' },
    hero && hero.data.layout !== 'text' && { key: 'photo', label: 'A photo on the top banner', done: !!hero.data.image, required: false, hint: 'A good photo makes buyers stay.' },
    products && { key: 'products', label: named.length ? 'At least 3 products' : 'Add your products', done: named.length >= 3, required: named.length < 1, hint: 'Add at least one product. Buyers like to see three or more.' },
    { key: 'phone', label: 'Phone or WhatsApp number', done: !!(doc.profile.phone || doc.profile.whatsapp), required: true, hint: 'Add it under Company details so buyers can call you.' },
    contact && { key: 'email', label: 'Email for enquiries', done: !!doc.profile.email, required: true, hint: 'Enquiries are sent to this email. Add it under Company details.' },
    { key: 'logo', label: 'Company logo', done: !!doc.profile.logo, required: false, hint: 'Upload your logo under Company details.' },
    { key: 'samples', label: 'Change the example text', done: !samples.length, required: true, hint: samples.length ? `Write your own words in: ${samples.join(', ')}. Or switch ${samples.length > 1 ? 'those sections' : 'that section'} off.` : '' },
    { key: 'verified', label: 'Email confirmed', done: !!verified, required: true, hint: 'Open the link we emailed you. Check Spam and Promotions too.' },
  ].filter(Boolean);
  return { items, percent: Math.round(100 * items.filter(i => i.done).length / items.length), canDeploy: items.filter(i => i.required).every(i => i.done) };
}
