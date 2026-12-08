// Page addresses: /manufacturers/<slug>/
import crypto from 'node:crypto';
import { slugify } from '../build/lib/content.mjs';

// Words we need for ourselves (or that would be confusing or unsafe as a company address).
export const RESERVED = new Set([
  'admin', 'api', 'app', 'assets', 'blog', 'catalog', 'dashboard', 'login', 'logout', 'signup', 'sign-up', 'register', 'tools', 'tool', 'uploads',
  'static', 'page', 'pages', 'tag', 'feed', 'sitemap', 'robots', 'privacy', 'terms', 'help', 'support', 'contact', 'about', 'maalbecho', 'maal-becho',
  'team-variance', 'teamvariance', 'new', 'edit', 'preview', 'share', 'report', 'search', 'index', 'null', 'undefined', 'www',
]);

export const MIN_SLUG = 3;

export function slugProblem(slug) {
  if (!slug || slug.length < MIN_SLUG) return `The page address needs at least ${MIN_SLUG} letters or numbers.`;
  if (RESERVED.has(slug)) return `"${slug}" is kept by Maalbecho. Please use your own company name.`;
  return '';
}

/** Company name -> address. "Sharma Steel Works Pvt. Ltd." -> "sharma-steel-works-pvt-ltd" */
export const slugFromName = name => slugify(name);

/**
 * Finds a free address: base, base-2, base-3 ...
 * isTaken(slug) -> Promise<boolean>. Throws when the name cannot make a valid address (for example only symbols).
 */
export async function freeSlug(base, isTaken, fallbacks = []) {
  let root = slugify(base).slice(0, 70).replace(/-+$/, '');
  // A name in Hindi, Gujarati and so on has no a-z letters: use the city and the kind of work, else "company-1a2b".
  if (root.length < MIN_SLUG && !RESERVED.has(root)) {
    root = fallbacks.map(f => slugify(f).slice(0, 70).replace(/-+$/, '')).find(s => s.length >= MIN_SLUG && !RESERVED.has(s)) || `company-${crypto.randomBytes(2).toString('hex')}`;
  }
  const bad = slugProblem(root);
  if (bad) throw new Error(bad);
  for (let n = 1; n < 50; n++) {
    const s = n === 1 ? root : `${root}-${n}`;
    if (!RESERVED.has(s) && !(await isTaken(s))) return s;
  }
  throw new Error('Could not find a free page address. Please change the company name a little.');
}
