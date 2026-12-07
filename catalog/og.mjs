// Share image (1200x630) for each live page: company name, city and logo on a brand card.
// Built with sharp from SVG (same technique as defaultOg in build/build.mjs) and cached on disk per deploy.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { CACHE_DIR } from './config.mjs';
import { fileFor } from './images.mjs';
import { accentOf } from './lib/sections.mjs';

const x = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Split a name into at most 3 lines of about `n` characters (works for any script: splits on spaces).
function wrap(text, n) {
  const words = String(text).split(/\s+/).filter(Boolean), lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > n && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].slice(0, n - 1) + '…'; }
  return lines.map(l => (l.length > n + 6 ? l.slice(0, n + 5) + '…' : l));
}

// One build per card at a time: Deploy starts it in the background and the first share request may ask at the same moment.
const building = new Map();
export function ogImage(o) {
  const file = path.join(CACHE_DIR, `og-${Number(o.companyId)}-${Number(o.rev)}.png`);
  if (fs.existsSync(file)) return Promise.resolve(file);
  if (!building.has(file)) building.set(file, build(o, file).finally(() => building.delete(file)));
  return building.get(file);
}

async function build({ companyId, name, line, city, logo, accent }, file) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const color = accentOf(typeof accent === 'object' ? accent : { accent }).hex;
  const logoFile = fileFor(logo);
  const hasLogo = !!(logoFile && fs.existsSync(logoFile));
  const left = hasLogo ? 380 : 80;
  const nameLines = wrap(name, hasLogo ? 22 : 28);
  const size = nameLines.length > 2 ? 58 : 68;
  const font = `'Archivo','Noto Sans','Noto Sans Devanagari','Noto Sans Gujarati','Noto Sans Tamil','Noto Sans Telugu','Noto Sans Kannada','Noto Sans Malayalam','Noto Sans Bengali','Noto Sans Gurmukhi',Arial,sans-serif`;
  const lineSvg = wrap(line || '', 46).slice(0, 2).map((l, i) => `<text x="${left}" y="${200 + nameLines.length * (size + 8) + 30 + i * 40}" font-size="30" fill="#dce3e8" font-family="${font}">${x(l)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="#12283d"/><rect x="0" y="0" width="1200" height="14" fill="${color}"/>
<circle cx="1120" cy="80" r="220" fill="none" stroke="#24405a" stroke-width="2"/><circle cx="1120" cy="80" r="150" fill="none" stroke="#24405a" stroke-width="2"/>
${hasLogo ? '<rect x="80" y="170" width="250" height="250" rx="24" fill="#ffffff"/>' : ''}
${nameLines.map((l, i) => `<text x="${left}" y="${200 + i * (size + 8)}" font-size="${size}" font-weight="800" fill="#ffffff" font-family="${font}" dominant-baseline="hanging">${x(l)}</text>`).join('')}
${lineSvg}
${city ? `<text x="${left}" y="520" font-size="30" fill="${color}" font-weight="700" font-family="${font}">${x(city)}</text>` : ''}
<text x="80" y="585" font-size="26" fill="#9fb0bf" font-family="Arial,sans-serif">maalbecho.com/manufacturers</text>
<text x="1120" y="585" font-size="30" font-weight="800" fill="#ffffff" text-anchor="end" font-family="Arial,sans-serif">maalbecho<tspan fill="#ed8136">.</tspan></text>
</svg>`;
  const layers = [];
  if (hasLogo) layers.push({ input: await sharp(logoFile).resize(220, 220, { fit: 'contain', background: '#ffffff' }).png().toBuffer(), left: 95, top: 185 });
  const tmp = `${file}.${process.pid}.tmp`;
  await sharp(Buffer.from(svg)).composite(layers).png({ compressionLevel: 9 }).toFile(tmp);
  fs.renameSync(tmp, file);
  // Old versions of this company's card are no longer needed.
  for (const f of fs.readdirSync(CACHE_DIR)) if (f.startsWith(`og-${Number(companyId)}-`) && f.endsWith('.png') && f !== path.basename(file)) fs.rmSync(path.join(CACHE_DIR, f), { force: true });
  return file;
}
