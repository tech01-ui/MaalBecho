// Brochure PDF made from the live page: cover, about, products, contact + QR code.
// The built-in PDF fonts only cover Latin letters, so the brochure is offered only when all its text fits them
// (the rupee sign is written as "Rs."). Only photos uploaded here are placed in it (nothing is fetched from other websites).
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { UPLOAD_DIR, SITE_URL } from './config.mjs';

const W = 595, H = 842, M = 48;
const NAVY = '#12283d', MUTED = '#607080', LINE = '#dce3e8', CREAM = '#faf7f2';
const UP = /^\/uploads\/tools\/(\d+)\/([a-f0-9]{12})-(\d+)\.webp$/;
const OK_CHARS = /^[\x20-\x7E -ÿ\n]*$/;

/** Makes text safe for the built-in fonts: rupee sign and typographic marks become plain letters. */
export const pdfText = s => String(s ?? '').replace(/₹/g, 'Rs.').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/•/g, '*').replace(/…/g, '...').replace(/\r/g, '');

const on = (doc, type) => doc.sections.find(s => s.type === type && !s.hidden);
const products = doc => (on(doc, 'products')?.data.items || []).filter(i => i.name);
function textsOf(doc) {
  const p = doc.profile, about = on(doc, 'about')?.data, hero = on(doc, 'hero')?.data;
  return [p.name, p.tagline, p.phone, p.whatsapp, p.email, p.address, p.city, p.state, p.website, about?.title, about?.text, about?.founded, hero?.headline, hero?.subline,
    ...products(doc).flatMap(i => [i.name, i.desc, i.price])].map(pdfText);
}
/** The contact section's "offer a brochure" switch is on, there is a product, and every letter can be printed. */
export const brochureAvailable = doc => !!on(doc, 'contact') && on(doc, 'contact').data.brochure !== 'off' && products(doc).length > 0 && textsOf(doc).every(t => OK_CHARS.test(t));

async function photo(src, companyId, width) {
  const m = UP.exec(src || ''); if (!m || m[1] !== String(companyId)) return null;
  try { return await sharp(path.join(UPLOAD_DIR, m[1], `${m[2]}-${m[3]}.webp`)).resize({ width, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 78 }).toBuffer(); } catch { return null; }
}

/** { company: { id, slug }, doc } -> Buffer of the PDF. */
export async function brochurePdf({ company, doc }) {
  const p = doc.profile, accent = doc.accent, url = `${SITE_URL}/manufacturers/${company.slug}/`;
  const hero = on(doc, 'hero')?.data, about = on(doc, 'about')?.data;
  const pdf = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, info: { Title: pdfText(`${p.name} brochure`), Author: pdfText(p.name), Producer: 'Maalbecho' } });
  const chunks = []; pdf.on('data', c => chunks.push(c));
  const done = new Promise(r => pdf.on('end', r));
  const t = (s, x, y, o = {}) => pdf.text(pdfText(s), x, y, o);

  // --- cover
  pdf.rect(0, 0, W, H).fill(NAVY); pdf.rect(0, 0, 14, H).fill(accent);
  pdf.fillColor('#ffffff').font('Helvetica-Bold').fontSize(40); t(p.name, M + 10, 120, { width: W - 2 * M - 20 });
  let y = pdf.y + 14;
  if (p.tagline || hero?.headline) { pdf.fillColor('#b9c9d4').font('Helvetica').fontSize(17); t(p.tagline || hero.headline, M + 12, y, { width: W - 2 * M - 30 }); y = pdf.y + 24; }
  pdf.rect(M + 12, y, 90, 5).fill(accent); y += 40;
  const heroImg = await photo(hero?.image, company.id, 1000);
  if (heroImg) { pdf.image(heroImg, M + 12, y, { fit: [W - 2 * M - 24, 330], align: 'center' }); }
  pdf.fillColor('#ffffff').font('Helvetica-Bold').fontSize(14); t('maalbecho.', M + 12, H - 70, { lineBreak: false });
  const place = [p.city, [p.state, p.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  if (place) { pdf.fillColor('#b9c9d4').font('Helvetica').fontSize(12); t(place, W - M - 250, H - 68, { width: 250, align: 'right', lineBreak: false }); }

  // --- about
  pdf.addPage(); y = M + 20;
  const heading = (s, yy) => { pdf.fillColor(NAVY).font('Helvetica-Bold').fontSize(24); t(s, M, yy, { width: W - 2 * M }); pdf.rect(M, pdf.y + 4, 50, 4).fill(accent); return pdf.y + 26; };
  if (about?.text) {
    y = heading(about.title || 'About us', y);
    if (about.founded) { pdf.fillColor(MUTED).font('Helvetica-Bold').fontSize(11); t(`Since ${about.founded}`, M, y - 8); y = pdf.y + 10; }
    pdf.fillColor('#2b3a48').font('Helvetica').fontSize(12); t(about.text, M, y, { width: W - 2 * M, lineGap: 4, paragraphGap: 8 }); y = pdf.y + 30;
  }

  // --- products: two cards per row
  const items = products(doc), cw = (W - 2 * M - 20) / 2, ch = 232;
  if (items.length) { if (about?.text && y > H - ch - 140) { pdf.addPage(); y = M + 20; } y = heading(on(doc, 'products').data.title || 'Our products', y); }
  for (let i = 0; i < items.length; i++) {
    const col = i % 2, x = M + col * (cw + 20);
    if (col === 0 && i > 0) y += ch + 16;
    if (y + ch > H - 70) { pdf.addPage(); y = M + 20; }
    const it = items[i];
    pdf.roundedRect(x, y, cw, ch, 8).fillAndStroke('#ffffff', LINE);
    const img = await photo(it.image, company.id, 700);
    if (img) pdf.image(img, x + 1, y + 1, { cover: [cw - 2, 130], align: 'center', valign: 'center' }); else pdf.rect(x + 1, y + 1, cw - 2, 130).fill(CREAM);
    pdf.fillColor(NAVY).font('Helvetica-Bold').fontSize(13); t(it.name, x + 12, y + 142, { width: cw - 24, height: 34, ellipsis: true });
    if (it.desc) { pdf.fillColor('#4a5d6e').font('Helvetica').fontSize(10); t(it.desc, x + 12, pdf.y + 3, { width: cw - 24, height: 40, ellipsis: true }); }
    if (it.price) { pdf.fillColor(accent === '#ed8136' ? '#b85a14' : accent).font('Helvetica-Bold').fontSize(11); t(it.price, x + 12, y + ch - 22, { width: cw - 24, lineBreak: false }); }
  }
  y += ch + 40;

  // --- contact + QR
  if (y > H - 250) { pdf.addPage(); y = M + 20; }
  y = heading('Contact us', y); const qrY = y;
  const rows = [['Phone', p.phone], ['WhatsApp', p.whatsapp], ['Email', p.email], ['Address', [p.address, place].filter(Boolean).join(', ')], ['Website', p.website], ['Our page', url]].filter(r => r[1]);
  for (const [k, v] of rows) { pdf.fillColor(MUTED).font('Helvetica-Bold').fontSize(9); t(k.toUpperCase(), M, y); pdf.fillColor(NAVY).font('Helvetica').fontSize(12); t(v, M, pdf.y + 1, { width: 330 }); y = pdf.y + 10; }
  const qr = await QRCode.toBuffer(`${url}?utm_source=brochure`, { margin: 1, width: 260 });
  pdf.image(qr, W - M - 130, qrY, { width: 130 });
  pdf.fillColor(MUTED).font('Helvetica').fontSize(9); t('Scan to see our page', W - M - 130, pdf.y + 4, { width: 130, align: 'center' });

  // --- footer on every page after the cover
  const n = pdf.bufferedPageRange().count;
  for (let i = 1; i < n; i++) {
    pdf.switchToPage(i); pdf.moveTo(M, H - 44).lineTo(W - M, H - 44).strokeColor(LINE).lineWidth(0.5).stroke();
    pdf.fillColor(MUTED).font('Helvetica').fontSize(8.5); t(`${p.name}${p.phone ? '  |  ' + p.phone : ''}`, M, H - 34, { width: 330, lineBreak: false });
    t('Made with maalbecho.', W - M - 160, H - 34, { width: 160, align: 'right', lineBreak: false });
  }
  pdf.end(); await done;
  return Buffer.concat(chunks);
}
