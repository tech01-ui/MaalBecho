// Image uploads: validate with sharp (not the file extension), strip EXIF, resize to WebP variants.
// Files: uploads/YYYY/<hash>-<width>.webp (+ <hash>-og.jpg for social sharing). Folder = data/uploads.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { UPLOAD_DIR } from './config.mjs';

export const MAX_BYTES = 10 * 1024 * 1024;
const FORMATS = new Set(['jpeg', 'png', 'webp', 'gif']);
const WIDTHS = [480, 960, 1440];

export async function saveUpload(buffer) {
  if (!buffer?.length || buffer.length > MAX_BYTES) throw new Error('The image must be under 10 MB.');
  let meta;
  try { meta = await sharp(buffer, { limitInputPixels: 60e6 }).metadata(); } catch { throw new Error('That file is not a valid image.'); }
  if (!FORMATS.has(meta.format) || !meta.width || !meta.height) throw new Error('Use a JPG, PNG, WebP or GIF image.');

  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 12);
  const dir = path.join(UPLOAD_DIR, String(new Date().getFullYear()));
  fs.mkdirSync(dir, { recursive: true });
  const prefix = `/uploads/${path.basename(dir)}/${hash}`;

  const widths = [...new Set(WIDTHS.filter(w => w < meta.width).concat(Math.min(meta.width, WIDTHS.at(-1))))].sort((a, b) => a - b);
  const base = sharp(buffer, { limitInputPixels: 60e6 }).rotate(); // rotate() applies EXIF orientation; output drops metadata
  // Same image uploaded again (same content hash): reuse the files already on disk.
  for (const w of widths) {
    const f = path.join(dir, `${hash}-${w}.webp`);
    if (!fs.existsSync(f)) await base.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toFile(f);
  }
  const og = path.join(dir, `${hash}-og.jpg`);
  if (!fs.existsSync(og)) await base.clone().resize(1200, 630, { fit: 'cover', position: 'attention' }).jpeg({ quality: 82 }).toFile(og);

  const best = widths.find(w => w >= 960) || widths.at(-1);
  const ratio = meta.height / meta.width;
  return { src: `${prefix}-${best}.webp`, width: best, height: Math.round(best * ratio) };
}

// Delete every file for an upload when its URL is passed (used when a post is deleted: not needed for body images).
export function removeUpload(src) {
  const m = /^\/uploads\/(\d{4})\/([a-f0-9]{12})-/.exec(src || '');
  if (!m) return;
  const dir = path.join(UPLOAD_DIR, m[1]);
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) if (f.startsWith(m[2] + '-')) fs.rmSync(path.join(dir, f), { force: true });
}
