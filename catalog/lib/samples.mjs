// Starter content: a new page is never blank. The company only changes what we wrote.
import { normalizePage } from './sections.mjs';

export const CATEGORIES = [
  ['metal', 'Metal, steel and hardware'], ['textile', 'Textiles and garments'], ['food', 'Food, spices and agriculture'],
  ['chemical', 'Chemicals, plastics and rubber'], ['electrical', 'Electrical and electronics'], ['machinery', 'Machinery, tools and parts'],
  ['packaging', 'Packaging and paper'], ['building', 'Building materials'], ['furniture', 'Furniture and home'], ['other', 'Something else'],
];
export const categoryLabel = id => (CATEGORIES.find(c => c[0] === id) || CATEGORIES.at(-1))[1];

const S = {
  metal: { line: 'Quality steel and metal products, made to size and delivered on time.', products: ['MS round bars', 'GI sheets', 'Steel pipes'] },
  textile: { line: 'Fabrics and garments made with care, in bulk and on time.', products: ['Cotton fabric', 'Printed kurtis', 'Bedsheet sets'] },
  food: { line: 'Clean, fresh and tested food products, packed the way you need.', products: ['Turmeric powder', 'Basmati rice', 'Red chilli powder'] },
  chemical: { line: 'Reliable chemicals and materials with steady quality, batch after batch.', products: ['Industrial solvent', 'PVC granules', 'Rubber compound'] },
  electrical: { line: 'Safe and tested electrical products for homes, shops and factories.', products: ['LED bulbs', 'Copper wires', 'Switch boards'] },
  machinery: { line: 'Strong machines and spare parts, with service you can count on.', products: ['Lathe machine', 'Gear boxes', 'Hydraulic press'] },
  packaging: { line: 'Strong boxes and packing material in every size you need.', products: ['Corrugated boxes', 'Paper bags', 'Stretch film'] },
  building: { line: 'Building materials you can trust, delivered to your site.', products: ['Wall tiles', 'Cement blocks', 'Wall putty'] },
  furniture: { line: 'Well-made furniture for homes, offices and hotels.', products: ['Office chairs', 'Wooden beds', 'Steel almirahs'] },
  other: { line: 'Good products at fair prices, made by people who care.', products: ['Product one', 'Product two', 'Product three'] },
};

/** A full starter page for a new company. */
export function starterPage({ companyId, name, category = 'other', city = '', phone = '', email = '' }) {
  const s = S[category] || S.other;
  const place = city ? ` in ${city}` : '';
  const raw = {
    look: { theme: 'clean', accent: 'orange', custom: '', lang: 'en' },
    brand: { logo: '' },
    contact: { phone, whatsapp: '', email, city, address: city },
    seo: {},
    sections: [
      { type: 'hero', on: true, data: { headline: `${name}`, text: s.line, button: 'Send an enquiry' } },
      { type: 'about', on: true, data: { title: `About ${name}`, text: `${name} is a trusted business${place}. We make and supply quality products to buyers across India.\n\nTell buyers your story here: when you started, what you make, and why customers come back to you.`, location: city } },
      { type: 'products', on: true, data: { title: 'Our products', intro: 'Tap “Enquire” on any product to get a price and delivery time.', items: s.products.map(n => ({ name: n, details: 'Write the size, material and main use here.', price: '' })) } },
      { type: 'why', on: true, data: { title: `Why buyers choose ${name}`, items: [
        { title: 'Steady quality', text: 'Every order is checked before it leaves our factory.' },
        { title: 'Fair prices', text: 'Direct from the maker, with no middleman.' },
        { title: 'On-time delivery', text: 'We ship across India and keep you updated.' }] } },
      { type: 'numbers', on: true, data: { items: [{ number: '10+', label: 'Years of work' }, { number: '500+', label: 'Happy buyers' }, { number: '20+', label: 'Cities served' }] } },
      { type: 'gallery', on: false, data: { title: 'Our factory and work', items: [] } },
      { type: 'proof', on: false, data: { title: 'Certificates and clients', certs: [], clients: [], quotes: [{ text: 'Good quality and always on time. We have been ordering for years.', name: 'A happy buyer', company: '' }] } },
      { type: 'faq', on: true, data: { title: 'Questions buyers ask', items: [
        { q: 'What is the minimum order?', a: 'Write your minimum order quantity here.' },
        { q: 'Do you deliver outside your city?', a: 'Yes. We deliver across India. Tell us your city and we will share the delivery time.' },
        { q: 'Can I get a sample?', a: 'Yes. Send an enquiry and we will tell you how.' }] } },
      { type: 'contact', on: true, data: { title: 'Send us an enquiry', text: 'Tell us what you need. We usually reply within one working day.' } },
    ],
  };
  return normalizePage(raw, companyId).page;
}
