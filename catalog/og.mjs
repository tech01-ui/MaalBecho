// The picture shown when a company page link is shared on WhatsApp, LinkedIn, Facebook or X (1200 x 630).
// 1. the top banner photo, when it was uploaded here (the uploader already made a 1200x630 copy)
// 2. otherwise a card with the company name and one line, drawn here
// 3. otherwise the general Maalbecho picture (for example when the name is not in Latin letters: the server may not have a font for it)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { UPLOAD_DIR, SITE_URL } from './config.mjs';

const UP = /^(\/uploads\/tools\/(\d+)\/[a-f0-9]{12})-\d+\.webp$/;
const LATIN = /^[\x20-\x7E -ɏ‘-”–—₹]*$/;
const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const DEFAULT_OG = `${SITE_URL}/assets/generated/og-default.png`;

export function wrapLines(text, maxChars, maxLines) {
  const lines = []; let cur = '';
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S{0,3}$/, '') + '…'; }
  return lines;
}

function cardSvg(name, tagline, accent) {
  const title = wrapLines(name, 22, 3), sub = wrapLines(tagline, 46, 2);
  const size = title.length > 2 ? 64 : title.length > 1 ? 78 : 92;
  const y0 = 250 - (title.length - 1) * size * 0.55;
  const t = title.map((l, i) => `<text x="90" y="${y0 + i * size * 1.1}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="700" fill="#ffffff">${x(l)}</text>`).join('');
  const sy = y0 + title.length * size * 1.1 + 10;
  const s = sub.map((l, i) => `<text x="94" y="${sy + i * 44}" font-family="Arial, Helvetica, sans-serif" font-size="34" fill="#b9c9d4">${x(l)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#12283d"/>
<circle cx="1090" cy="70" r="250" fill="none" stroke="#ffffff14" stroke-width="2"/><rect x="0" y="0" width="14" height="630" fill="${x(accent)}"/>${t}${s}
<rect x="94" y="${sy + sub.length * 44 + 20}" width="110" height="6" fill="${x(accent)}"/>
<text x="90" y="585" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700" fill="#ffffff">maalbecho<tspan fill="${x(accent)}">.</tspan></text></svg>`;
}

/** Full https address of the share picture for this page. Creates the card file once (the name changes when the text changes). */
export async function ogImageFor(doc, company) {
  const hero = doc.sections.find(s => s.type === 'hero' && !s.hidden)?.data.image || '';
  for (const src of [doc.seo?.image, hero]) { // 1. the share picture chosen in Search and share, 2. the top banner photo
    const m = UP.exec(src || '');
    if (m && m[2] === String(company.id) && fs.existsSync(path.join(UPLOAD_DIR, m[2], `${path.basename(m[1])}-og.jpg`))) return `${SITE_URL}${m[1]}-og.jpg`;
  }
  const { name, tagline } = doc.profile;
  if (!name || !LATIN.test(name + tagline)) return DEFAULT_OG;
  const id = crypto.createHash('sha1').update([name, tagline, doc.accent].join('|')).digest('hex').slice(0, 10);
  const dir = path.join(UPLOAD_DIR, String(company.id)), file = path.join(dir, `card-${id}.png`);
  try {
    if (!fs.existsSync(file)) { fs.mkdirSync(dir, { recursive: true }); await sharp(Buffer.from(cardSvg(name, tagline, doc.accent))).png().toFile(file); }
  } catch (e) { console.error('Share card failed:', e.message); return DEFAULT_OG; }
  return `${SITE_URL}/uploads/tools/${company.id}/card-${id}.png`;
}
