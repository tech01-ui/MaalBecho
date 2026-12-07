// Page address rules: lowercase, dashes, Latin letters and numbers, 3-60 characters, not a reserved word.
import { slugify } from '../../build/lib/content.mjs';

export const RESERVED = new Set(('admin administrator login logout signup sign-up register tools tool catalog catalogs app apps api assets static uploads media ' +
  'blog case-studies manufacturers manufacturer distributors wholesalers maalbecho maal-becho team-variance help support contact about privacy terms ' +
  'sitemap robots feed www mail email page pages new edit preview report settings account dashboard leads stats share qr brochure og test demo example ' +
  'null undefined index home search').split(' '));

export const toSlug = s => slugify(String(s || '')).slice(0, 60).replace(/-+$/, '');

export function slugProblem(slug) {
  if (!slug || slug.length < 3) return 'The page address needs at least 3 English letters or numbers.';
  if (slug.length > 60) return 'The page address can have at most 60 characters.';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return 'Use only small English letters, numbers and dashes.';
  if (RESERVED.has(slug)) return `“${slug}” is reserved. Please choose another address.`;
  return '';
}

/** First free address based on `base`: base, base-2, base-3 … (null when base itself is not valid). */
export function suggestSlug(base, isTaken) {
  const b = toSlug(base);
  if (slugProblem(b)) return null;
  if (!isTaken(b)) return b;
  for (let n = 2; n < 200; n++) { const s = `${b.slice(0, 55)}-${n}`; if (!isTaken(s)) return s; }
  return null;
}

// Names that are often used for fake or phishing pages. A match does not block anything: the page is marked
// "flagged" so the Maalbecho team looks at it first in the admin panel.
const RISKY = /\b(bank|banking|log ?in|sign ?in|verify|verification|kyc|paytm|phonepe|gpay|upi|wallet|password|otp|lottery|crypto|bitcoin|forex|loan|refund|customer ?care|helpline|amazon|flipkart|google|microsoft|apple|whatsapp|facebook|instagram|government|govt|police|rbi|sbi|hdfc|icici|axis)\b/;
export const looksRisky = (...parts) => RISKY.test(parts.join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' '));

/** Default address for a company: its name; if that is not allowed (reserved, too short, not English letters), the name + city, then the name + 4 random letters. */
export function autoSlug(name, city, isTaken, rnd = () => Math.random().toString(16).slice(2, 6)) {
  return suggestSlug(name, isTaken) || suggestSlug(`${name} ${city}`, isTaken) || suggestSlug(`${toSlug(name) || 'company'}-${rnd()}`, isTaken) || null;
}
