// Colour helpers for the company page. A company may choose ANY brand colour, so the page works out
// which text colour is readable on it (buttons), a darker shade for text on white, and a very light tint.
// Contrast follows the WCAG formula (4.5 : 1 is the usual target for normal text).

export const NAVY = '#12283d';
const HEX6 = /^#[0-9a-f]{6}$/i, HEX3 = /^#[0-9a-f]{3}$/i;

/** "#1D5FA8" or "#16a" -> "#1d5fa8", anything else -> '' */
export function normHex(v) {
  const s = String(v ?? '').trim();
  if (HEX6.test(s)) return s.toLowerCase();
  if (HEX3.test(s)) return ('#' + [...s.slice(1)].map(c => c + c).join('')).toLowerCase();
  return '';
}
export const isHex = v => !!normHex(v);

const toRgb = hex => { const h = normHex(hex).slice(1); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const toHex = rgb => '#' + rgb.map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');

/** Relative luminance (0 = black, 1 = white). */
export function luminance(hex) {
  const [r, g, b] = toRgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** Mixes two colours: amount 0 = all a, 1 = all b. */
export const mix = (a, b, amount) => { const x = toRgb(a), y = toRgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * amount)); };

/** Text colour for use ON the accent colour (a button): white or the Maalbecho navy, whichever reads better. */
export const onAccent = accent => (contrast(accent, '#ffffff') >= contrast(accent, NAVY) ? '#ffffff' : NAVY);

/** The accent made darker until it is readable as text on white (links, prices, small labels). Dark accents are returned unchanged. */
export function inkFor(accent) {
  let c = accent;
  for (let i = 0; i < 20 && contrast(c, '#ffffff') < 4.5; i++) c = mix(c, '#000000', 0.12);
  return c;
}
/** A very light version of the accent for soft backgrounds (chips, icon circles). */
export const softFor = accent => mix(accent, '#ffffff', 0.88);

/** All colour variables the page needs, as one CSS style value. */
export function accentVars(accent) {
  const a = normHex(accent) || '#ed8136';
  return `--accent:${a};--on-accent:${onAccent(a)};--accent-ink:${inkFor(a)};--accent-soft:${softFor(a)}`;
}
