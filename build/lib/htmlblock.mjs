// "HTML block": hand-written HTML with inline CSS inside a blog post.
// Each block is sanitised on its own with a strict allow-list, so it can never run script,
// load outside resources, escape its wrapper, or restyle/overlap the rest of the page.
//
// Stored format:  <div class="html-block"> ...clean HTML... </div>
// Wire format (editor -> server):  <!--hb-->  ...html...  <!--/hb-->   (comments are stripped everywhere else)

import sanitizeHtml from 'sanitize-html';
import { sanitize } from './content.mjs';

export const MAX_BLOCK_BYTES = 20 * 1024;
export const MAX_BLOCKS = 8;
export const MAX_BODY_BYTES = 100 * 1024;

export class BlockError extends Error {}

// ---------- allowed style values (regex per property; anything else is dropped) ----------
const NOURL = '(?!.*(?:url|expression|import|javascript|\\\\|<|>))';
const COLOR = '(?:#[0-9a-f]{3,8}|rgba?\\(\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*(?:,\\s*(?:0|1|0?\\.\\d+)\\s*)?\\)|[a-z]{3,20})';
const SMALL = '(?:0|\\d{1,2}(?:\\.\\d+)?(?:px|rem|em|%))';        // padding / margin / gap steps: no negatives, no huge values
const BIG = '(?:0|\\d{1,3}(?:\\.\\d+)?(?:px|rem|em|%))';          // widths, radii
const re = s => new RegExp(`^${NOURL}${s}$`, 'i');
const list = (item, min, max) => `${item}(?: ${item}){${min - 1},${max - 1}}`;
const KW = (...w) => re(`(?:${w.join('|')})`);

const FONT = '[\'"]?(?:Arial|Helvetica|Georgia|Verdana|Tahoma|Trebuchet MS|Times New Roman|Courier New|Archivo|system-ui|sans-serif|serif|monospace)[\'"]?';
const spacing = re(list(`(?:${SMALL}|auto)`, 1, 4));
const gap = re(list(SMALL, 1, 2));
const width = re(`(?:${BIG}|auto)`);
const border = re(`(?:none|0|\\d(?:\\.\\d+)?px (?:solid|dashed|dotted|double) ${COLOR})`);

const STYLE_RULES = {
  color: [re(COLOR)],
  'background-color': [re(COLOR)],
  background: [re(COLOR), re('linear-gradient\\((?:\\d{1,3}deg|to [a-z ]{3,20}), ?[#a-z0-9%.,() ]{3,160}\\)')],
  'font-size': [re('(?:[1-4]\\d(?:\\.\\d+)?px|[0-3](?:\\.\\d+)?(?:rem|em)|\\d{2,3}%)')],
  'font-weight': [KW('normal', 'bold', '[1-9]00')],
  'font-style': [KW('normal', 'italic')],
  'line-height': [re('(?:\\d(?:\\.\\d+)?|\\d{2,3}%|\\d{1,2}px)')],
  'letter-spacing': [re('-?\\d(?:\\.\\d+)?(?:px|em)')],
  'text-align': [KW('left', 'center', 'right', 'justify')],
  'text-decoration': [KW('none', 'underline', 'line-through')],
  'text-transform': [KW('none', 'uppercase', 'lowercase', 'capitalize')],
  'vertical-align': [KW('top', 'middle', 'bottom', 'baseline')],
  padding: [spacing], 'padding-top': [spacing], 'padding-right': [spacing], 'padding-bottom': [spacing], 'padding-left': [spacing],
  margin: [spacing], 'margin-top': [spacing], 'margin-right': [spacing], 'margin-bottom': [spacing], 'margin-left': [spacing],
  border: [border], 'border-top': [border], 'border-right': [border], 'border-bottom': [border], 'border-left': [border],
  'border-color': [re(COLOR)], 'border-collapse': [KW('collapse', 'separate')],
  'border-radius': [re(list(BIG, 1, 4))],
  'box-shadow': [re(`(?:none|(?:(?:0|-?\\d{1,2}px) ){2,3}${COLOR})`)],
  display: [KW('block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid')],
  'flex-direction': [KW('row', 'column', 'row-reverse', 'column-reverse')],
  'flex-wrap': [KW('wrap', 'nowrap', 'wrap-reverse')],
  flex: [re('(?:\\d(?:\\.\\d+)?(?: \\d(?:\\.\\d+)?)?(?: (?:\\d{1,3}(?:px|%)|auto|0))?|auto|none)')],
  'flex-grow': [re('\\d')], 'flex-shrink': [re('\\d')], 'flex-basis': [width],
  gap: [gap], 'row-gap': [gap], 'column-gap': [gap],
  'align-items': [KW('flex-start', 'center', 'flex-end', 'stretch', 'baseline')],
  'align-self': [KW('flex-start', 'center', 'flex-end', 'stretch', 'baseline')],
  'justify-content': [KW('flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly')],
  'grid-template-columns': [
    re('repeat\\((?:[1-6]|auto-fit|auto-fill), ?(?:minmax\\(\\d{2,3}px, ?1fr\\)|1fr|\\d{2,3}px)\\)'),
    re(list('(?:\\d{1,3}(?:px|%|rem)|\\d(?:\\.\\d+)?fr|auto)', 1, 6)),
  ],
  width: [width], 'max-width': [width], 'min-width': [width], 'min-height': [width],
  'list-style': [KW('none', 'disc', 'circle', 'square', 'decimal')],
  opacity: [re('(?:0|1|0?\\.\\d+)')],
  'font-family': [re(`${FONT}(?:, ?${FONT}){0,4}`)],
  'white-space': [KW('normal', 'nowrap', 'pre', 'pre-wrap', 'pre-line')],
  'word-break': [KW('normal', 'break-word', 'break-all', 'keep-all')],
  'overflow-wrap': [KW('normal', 'break-word', 'anywhere')],
  'table-layout': [KW('auto', 'fixed')],
  'border-spacing': [re(list(SMALL, 1, 2))],
  'text-indent': [re(SMALL)],
  'object-fit': [KW('cover', 'contain', 'fill', 'scale-down')],
};

const ALLOWED_TAGS = ['div', 'span', 'p', 'br', 'hr', 'h3', 'h4', 'strong', 'em', 'b', 'i', 'u', 'small', 'mark', 'ul', 'ol', 'li', 'a', 'img',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'blockquote', 'section', 'figure', 'figcaption'];

const SAFE_IMG = /^(?:https:\/\/[^\s"'<>]+|\/uploads\/[\w\-./]+)$/;

// Tags whose text must never leak into the page (a full HTML page pasted with <head><title>…).
const NON_TEXT = ['script', 'style', 'textarea', 'option', 'noscript', 'title', 'head', 'template'];

const BLOCK_OPTIONS = {
  nonTextTags: NON_TEXT,
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    '*': ['style'],
    a: ['href', 'title', 'style'],
    img: ['src', 'alt', 'width', 'height', 'style'],
    th: ['colspan', 'rowspan', 'align', 'style'], td: ['colspan', 'rowspan', 'align', 'style'],
  },
  allowedStyles: { '*': STYLE_RULES },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  transformTags: {
    h1: 'h3', h2: 'h3', h5: 'h4', h6: 'h4',
    // href first, so the site's link post-processing (new tab + noopener for external links) always recognises it
    a: (tag, attribs) => ({ tagName: 'a', attribs: attribs.href === undefined ? attribs : { href: attribs.href, ...attribs } }),
    img: (tag, attribs) => {
      const a = { ...attribs };
      if (!SAFE_IMG.test(a.src || '')) delete a.src;
      if (a.alt === undefined) a.alt = '';
      if (a.width && !/^\d{1,4}$/.test(a.width)) delete a.width;
      if (a.height && !/^\d{1,4}$/.test(a.height)) delete a.height;
      return { tagName: 'img', attribs: a };
    },
  },
  exclusiveFilter: f => f.tag === 'img' && !f.attribs.src,
};

// Reads "what the writer typed" so we can say what was removed (best effort; the sanitiser is the real guard).
const styleProps = html => {
  const out = [];
  for (const m of String(html).matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    for (const decl of (m[1] ?? m[2]).split(';')) {
      const p = decl.split(':')[0].trim().toLowerCase();
      if (p) out.push(p);
    }
  }
  return out;
};
const BLOCK_ALIAS = { h1: 'h3', h2: 'h3', h5: 'h4', h6: 'h4' };
function describeRemoved(input, output, alias = BLOCK_ALIAS) {
  const removed = new Set();
  const inTags = new Set([...input.matchAll(/<\s*([a-z][a-z0-9-]*)/gi)].map(m => m[1].toLowerCase()));
  const outTags = new Set([...output.matchAll(/<\s*([a-z][a-z0-9-]*)/gi)].map(m => m[1].toLowerCase()));
  for (const t of inTags) {
    if (outTags.has(t) || alias[t]) continue;
    if (t === 'style') removed.add('<style> blocks are not supported: put the CSS inline on each element (style="…")');
    else if (['html', 'head', 'body', 'meta', 'link', 'title'].includes(t)) removed.add(`<${t}> was removed (only the article content is kept)`);
    else removed.add(`<${t}> is not allowed and was removed`);
  }
  const count = (x, re) => (x.match(re) || []).length;
  if (count(input, /<iframe\b/gi) > count(output, /<iframe\b/gi) && outTags.has('iframe')) removed.add('An embed was removed: only YouTube and Vimeo videos are allowed');
  if (/\son[a-z]+\s*=/i.test(input)) removed.add('Event handlers such as onclick were removed');
  if (/\s(?:class|id)\s*=/i.test(input)) removed.add('class and id attributes were removed (use style="…" instead)');
  if (/javascript\s*:|vbscript\s*:|data\s*:/i.test(input)) removed.add('javascript:, vbscript: and data: links were removed');
  const left = styleProps(output);
  for (const p of styleProps(input)) {
    const i = left.indexOf(p);
    if (i >= 0) left.splice(i, 1); else removed.add(`Style “${p}” (or the value you gave it) is not allowed and was removed`);
  }
  const srcs = x => (x.match(/<img\b[^>]*?\ssrc\s*=/gi) || []).length;
  if (srcs(input) > srcs(output)) removed.add('An image was removed: use an https:// address or an uploaded /uploads/… image');
  if (/\sh(?:ref)\s*=\s*["']?\s*\/\//i.test(input)) removed.add('A protocol-relative link (//…) was removed');
  return [...removed];
}

/** One block: raw HTML in -> { html (clean, no wrapper), removed: string[] }. Throws BlockError when over the size limit. */
export function sanitizeBlock(raw, { lenient = false } = {}) {
  let input = String(raw ?? '');
  if (lenient) input = input.slice(0, MAX_BLOCK_BYTES);
  else if (Buffer.byteLength(input) > MAX_BLOCK_BYTES) throw new BlockError(`An HTML block is too large (limit ${MAX_BLOCK_BYTES / 1024} KB). Split it into two blocks.`);
  const html = sanitizeHtml(input.replace(/<!--[\s\S]*?-->/g, ''), BLOCK_OPTIONS).trim();
  return { html, removed: describeRemoved(input, html) };
}

export const wrapBlock = html => `<div class="html-block">${html}</div>`;

/**
 * Whole article body from the editor. Blocks arrive as <!--hb-->…<!--/hb-->.
 * Text outside blocks goes through the normal strict sanitiser (no style attributes), blocks through sanitizeBlock.
 * Every piece is sanitised separately, so each piece is balanced and nothing can leak across a block boundary.
 * lenient: skip the limits (only used to show the writer their own content again after a limit error; the result is never saved).
 */
export function sanitizeBody(body, { lenient = false } = {}) {
  const input = String(body ?? '');
  if (!lenient && Buffer.byteLength(input) > MAX_BODY_BYTES) throw new BlockError(`The article is too large (limit ${MAX_BODY_BYTES / 1024} KB of HTML).`);
  const parts = input.split(/<!--hb-->([\s\S]*?)<!--\/hb-->/);
  const blocks = (parts.length - 1) / 2;
  if (!lenient && blocks > MAX_BLOCKS) throw new BlockError(`An article can have at most ${MAX_BLOCKS} HTML blocks (it has ${blocks}).`);
  return parts.map((p, i) => {
    if (i % 2 === 0) return sanitize(p);
    const { html } = sanitizeBlock(p, { lenient });
    return html ? wrapBlock(html) : '';
  }).join('').replace(/(?:<p>(?:\s|<br\s*\/?>)*<\/p>\s*)+$/, ''); // Quill leaves an empty last line after a block; drop it so saving twice gives identical HTML
}

// ---------------------------------------------------------------------------------------------
// HTML code mode: the WHOLE article is written as HTML with inline CSS (not the visual editor).
// Same safety rules as a block (no scripts, no class/id, no <style>, same style allow-list, https/uploads images),
// but a wider set of tags, real headings (h2/h3 build the table of contents) and YouTube/Vimeo embeds.
// Stored as <div class="html-block html-full"> ... </div> so the same layout guard CSS applies to the whole article.
// ---------------------------------------------------------------------------------------------
const RICH_TAGS = ['a', 'abbr', 'article', 'aside', 'b', 'blockquote', 'br', 'caption', 'cite', 'code', 'col', 'colgroup', 'dd', 'del', 'details', 'dfn', 'div', 'dl', 'dt', 'em',
  'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'iframe', 'img', 'ins', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 'q', 's', 'samp', 'section', 'small', 'span',
  'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'time', 'tr', 'u', 'ul', 'var', 'wbr'];
// Not allowed on purpose: header/footer/nav/main (the site's own CSS styles those tags and would restyle the page), form controls, svg, video/audio, script, style.

const RICH_OPTIONS = {
  ...BLOCK_OPTIONS,
  allowedTags: RICH_TAGS,
  allowedAttributes: {
    '*': ['style', 'title', 'lang', 'dir'],
    a: ['href'], img: ['src', 'alt', 'width', 'height'], iframe: ['src', 'width', 'height', 'allowfullscreen'],
    th: ['colspan', 'rowspan', 'align', 'valign', 'scope'], td: ['colspan', 'rowspan', 'align', 'valign'],
    col: ['span'], colgroup: ['span'], ol: ['start', 'reversed', 'type'], li: ['value'], details: ['open'], time: ['datetime'],
  },
  allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
  allowIframeRelativeUrls: false,
  // the page title is the only H1; a / img rules are shared with blocks (headings h2-h6 stay as written)
  transformTags: { h1: 'h2', a: BLOCK_OPTIONS.transformTags.a, img: BLOCK_OPTIONS.transformTags.img },
  exclusiveFilter: f => (f.tag === 'img' || f.tag === 'iframe') && !f.attribs.src,
};

/** Whole article as HTML -> { html (clean, no wrapper), removed }. Throws BlockError when over the size limit. */
export function sanitizeRich(raw, { lenient = false } = {}) {
  let input = String(raw ?? '');
  if (lenient) input = input.slice(0, MAX_BODY_BYTES);
  else if (Buffer.byteLength(input) > MAX_BODY_BYTES) throw new BlockError(`The article is too large (limit ${MAX_BODY_BYTES / 1024} KB of HTML).`);
  const html = sanitizeHtml(input.replace(/<!--[\s\S]*?-->/g, ''), RICH_OPTIONS).trim();
  return { html, removed: describeRemoved(input, html, { h1: 'h2' }) };
}

export const FULL_WRAP_OPEN = '<div class="html-block html-full">';
export const wrapFull = html => (html ? `${FULL_WRAP_OPEN}${html}</div>` : '');
/** Stored body -> the code shown in the editor's HTML mode. */
export const unwrapFull = body => {
  const s = String(body ?? '').trim();
  return s.startsWith(FULL_WRAP_OPEN) && s.endsWith('</div>') ? s.slice(FULL_WRAP_OPEN.length, -6) : s;
};
