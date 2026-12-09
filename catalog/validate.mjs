// Checks for the sign-up form. Returns cleaned values and a list of plain-English problems.
import { passwordProblem } from './security.mjs';

export const CATEGORIES = [
  'Machinery and equipment', 'Electronics and electricals', 'Textiles and garments', 'Food and beverages', 'Chemicals and plastics',
  'Metals, steel and hardware', 'Packaging and paper', 'Furniture and home products', 'Auto parts', 'Building materials',
  'Health and personal care', 'Distributor or wholesaler', 'Other',
];

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export const normalizeEmail = v => clean(v, 190).toLowerCase();
export const isEmail = v => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v) && v.length <= 190;

/** Indian numbers always become +91 and 10 digits: "98765 43210", "098765 43210", "91 98765 43210", "+91-98765-43210" -> "+919876543210".
 *  A landline with its STD code ("020 2612 3456") also becomes +91 and 10 digits. Other countries keep their + and digits. */
export function normalizePhone(v) {
  const s = clean(v, 30);
  let d = s.replace(/\D/g, '');
  const intl = s.startsWith('+') || s.startsWith('00');
  if (s.startsWith('00')) d = d.slice(2);
  if (d.length === 10 && !intl) return '+91' + d;
  if (d.length === 11 && d[0] === '0' && !intl) return '+91' + d.slice(1);
  if (d.length === 12 && d.startsWith('91')) return '+' + d;
  return (intl ? '+' : '') + d;
}
/** After normalizePhone: +91 numbers need exactly 10 digits after 91; other countries 8 to 15 digits with a +. A number we could not understand has no +. */
export const isPhone = v => { const s = String(v || ''), d = s.replace(/\D/g, ''); return s.startsWith('+91') ? d.length === 12 && /^91[1-9]/.test(d) : s.startsWith('+') && d.length >= 8 && d.length <= 15; };

export function validateSignup(b) {
  const values = {
    name: clean(b.name, 80), email: normalizeEmail(b.email), phone: normalizePhone(b.phone), company: clean(b.company, 80),
    city: clean(b.city, 60), state: clean(b.state, 60), category: CATEGORIES.includes(b.category) ? b.category : '',
  };
  // Sign-up asks only for the person: name, mobile, email, password. The company name, city, state and kind of work come in the quick setup.
  const errors = [], fields = {};
  const bad = (k, text) => { fields[k] = fields[k] || text; errors.push(text); };
  if (values.name.length < 2) bad('name', 'Enter your name.');
  if (!isPhone(values.phone)) bad('phone', 'Enter a valid mobile number, for example 98765 43210.');
  if (!isEmail(values.email)) bad('email', 'Enter a valid email address.');
  if (values.company.length === 1) values.company = ''; // optional; one letter is not a name
  const prob = passwordProblem(String(b.password ?? ''));
  if (prob) bad('password', `Password: ${prob}`);
  if (b.terms !== '1') bad('terms', 'Please tick the box to accept the Rules and the Privacy Policy.');
  return { values, errors, fields };
}
