// Company photo uploads: checked with sharp (not the file name), EXIF removed, saved as WebP in three sizes.
// Files: data/uploads/tools/<companyId>/<hash>-<width>.webp  ->  /uploads/tools/<companyId>/<hash>-<width>.webp
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { UPLOAD_DIR } from './config.mjs';

export const MAX_BYTES = 10 * 1024 * 1024;
export const QUOTA_BYTES = 150 * 1024 * 1024; // per company
const FORMATS = new Set(['jpeg', 'png', 'webp', 'gif']);
const WIDTHS = [480, 960, 1440];

export function usedBytes(companyId) {
  const dir = path.join(UPLOAD_DIR, String(companyId));
  try { return fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0); } catch { return 0; }
}

/** buffer in -> { src, width, height }. Throws an Error with a plain message for the writer. */
export async function saveUpload(buffer, companyId) {
  if (!buffer?.length || buffer.length > MAX_BYTES) throw new Error('The photo must be under 10 MB.');
  if (usedBytes(companyId) > QUOTA_BYTES) throw new Error('You have used all your photo space. Please delete some photos first.');
  let meta;
  try { meta = await sharp(buffer, { limitInputPixels: 60e6 }).metadata(); } catch { throw new Error('That file is not a valid image.'); }
  if (meta.format === 'heif') throw new Error('This is an iPhone (HEIC) photo. Please send it to yourself on WhatsApp and save it again, or set your iPhone camera to "Most Compatible", then upload the JPG.');
  if (!FORMATS.has(meta.format) || !meta.width || !meta.height) throw new Error('Use a JPG, PNG, WebP or GIF photo.');

  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 12);
  const dir = path.join(UPLOAD_DIR, String(companyId));
  fs.mkdirSync(dir, { recursive: true });
  const prefix = `/uploads/tools/${companyId}/${hash}`;
  const widths = [...new Set(WIDTHS.filter(w => w < meta.width).concat(Math.min(meta.width, WIDTHS.at(-1))))].sort((a, b) => a - b);
  const base = sharp(buffer, { limitInputPixels: 60e6 }).rotate(); // applies the phone's rotation; output has no metadata
  const made = [];
  try {
    for (const w of widths) {
      const f = path.join(dir, `${hash}-${w}.webp`);
      if (!fs.existsSync(f)) { made.push(f); await base.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toFile(f); }
    }
    const og = path.join(dir, `${hash}-og.jpg`); // for the social share card
    if (!fs.existsSync(og)) { made.push(og); await base.clone().resize(1200, 630, { fit: 'cover', position: 'attention' }).jpeg({ quality: 82 }).toFile(og); }
  } catch {
    for (const f of made) fs.rmSync(f, { force: true }); // a broken file must not leave half-made copies behind
    throw new Error('That file is not a valid photo, or it is damaged. Please try another photo.');
  }
  const best = widths.find(w => w >= 960) || widths.at(-1);
  return { src: `${prefix}-${best}.webp`, width: best, height: Math.round(best * (meta.height / meta.width)) };
}
