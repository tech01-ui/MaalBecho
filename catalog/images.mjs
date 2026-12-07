// Catalog image uploads: same checks as the blog (server/images.mjs) but stored per company:
// data/uploads/c/<companyId>/<hash>-<width>.webp, served by nginx at /uploads/c/<companyId>/...
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { UPLOAD_DIR } from './config.mjs';
import { uploads } from './db.mjs';

export const MAX_BYTES = 10 * 1024 * 1024;
export const QUOTA = { files: 300, bytes: 200 * 1024 * 1024 };
const FORMATS = new Set(['jpeg', 'png', 'webp', 'gif']);
const WIDTHS = [480, 960, 1440];

export const companyDir = companyId => path.join(UPLOAD_DIR, 'c', String(Number(companyId)));

export async function saveUpload(buffer, companyId) {
  if (!buffer?.length || buffer.length > MAX_BYTES) throw new Error('The picture must be under 10 MB.');
  const use = uploads.usage(companyId);
  if (use.files >= QUOTA.files || use.bytes >= QUOTA.bytes) throw new Error('You have used all your picture space. Remove pictures you do not use, or contact Maalbecho.');
  let meta;
  try { meta = await sharp(buffer, { limitInputPixels: 60e6 }).metadata(); } catch { throw new Error('That file is not a picture we can read.'); }
  if (!FORMATS.has(meta.format) || !meta.width || !meta.height) throw new Error('Use a JPG, PNG, WebP or GIF picture.');

  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 12);
  const dir = companyDir(companyId);
  fs.mkdirSync(dir, { recursive: true });
  const prefix = `/uploads/c/${Number(companyId)}/${hash}`;
  // EXIF orientation applied, then metadata dropped (location data in phone photos never reaches the page).
  const rotated = sharp(buffer, { limitInputPixels: 60e6 }).rotate();
  const w0 = meta.orientation >= 5 ? meta.height : meta.width;
  const widths = [...new Set(WIDTHS.filter(w => w < w0).concat(Math.min(w0, WIDTHS.at(-1))))].sort((a, b) => a - b);
  let bytes = 0;
  for (const w of widths) {
    const f = path.join(dir, `${hash}-${w}.webp`);
    if (!fs.existsSync(f)) await rotated.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toFile(f);
    bytes += fs.statSync(f).size;
  }
  uploads.add(companyId, prefix, bytes);
  const best = widths.find(w => w >= 960) || widths.at(-1);
  return { src: `${prefix}-${best}.webp` };
}

// srcset helpers for the public page.
const variantCache = new Map();
export function variants(src) {
  const m = /^(\/uploads\/c\/(\d+)\/([a-f0-9]{12}))-\d+\.webp$/.exec(src || '');
  if (!m) return [];
  if (variantCache.has(m[1])) return variantCache.get(m[1]);
  let out = [];
  try {
    out = fs.readdirSync(companyDir(m[2])).map(f => { const x = new RegExp(`^${m[3]}-(\\d+)\\.webp$`).exec(f); return x && { w: +x[1], url: `${m[1]}-${x[1]}.webp` }; })
      .filter(Boolean).sort((a, b) => a.w - b.w);
  } catch { /* folder missing */ }
  variantCache.set(m[1], out);
  return out;
}
export const clearVariantCache = () => variantCache.clear();
export const fileFor = src => { const m = /^\/uploads\/c\/(\d+)\/([a-f0-9]{12}-\d+\.webp)$/.exec(src || ''); return m ? path.join(companyDir(m[1]), m[2]) : null; };

export function removeCompanyFiles(companyId) { fs.rmSync(companyDir(companyId), { recursive: true, force: true }); }
