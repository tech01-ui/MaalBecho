// Shared content helpers, used by the static build (case studies) and the blog server.
// HTML in -> safe HTML out: sanitising, heading ids + table of contents, images, links, reading time.

import sanitizeHtml from 'sanitize-html';
import { marked } from 'marked';

export const SITE = 'https://maalbecho.com';

export function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

export const SANITIZE = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2', 'figure', 'figcaption', 'iframe', 'del', 's', 'u', 'mark']),
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    iframe: ['src', 'title', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder'],
    th: ['colspan', 'rowspan', 'align'], td: ['colspan', 'rowspan', 'align'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
  transformTags: { h1: 'h2' }, // the page title is the only H1
};

export const sanitize = html => sanitizeHtml(String(html || ''), SANITIZE);

marked.setOptions({ gfm: true, breaks: false });
export const markdownToHtml = md => sanitize(marked.parse(md || ''));

export const plainText = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

// html: already sanitised. imgTag(src, alt) -> Promise<string|null> builds the final <img> tag.
export async function finalizeBody(html, { imgTag } = {}) {
  const used = new Set();
  const toc = [];
  // Headings may carry attributes (a styled <h2 style="…"> from an HTML block or HTML code mode); the id is added after them.
  html = html.replace(/<(h[23])((?:\s[^>]*)?)>([\s\S]*?)<\/\1>/g, (m, tag, attrs, inner) => {
    const text = plainText(inner);
    let id = slugify(text) || 'section'; let n = 2;
    while (used.has(id)) id = `${slugify(text)}-${n++}`;
    used.add(id);
    if (tag === 'h2') toc.push({ id, text });
    return `<${tag}${attrs} id="${id}">${inner}</${tag}>`;
  });
  if (imgTag) {
    for (const m of [...html.matchAll(/<img([^>]*?)\/?>/g)]) {
      const unescape = s => (s || '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      const src = unescape((m[1].match(/\ssrc="([^"]*)"/) || [])[1]);
      const alt = unescape((m[1].match(/alt="([^"]*)"/) || [])[1]);
      const style = unescape((m[1].match(/\sstyle="([^"]*)"/) || [])[1]); // inline CSS from HTML blocks must survive the image pipeline
      const tag = await imgTag(src, alt, style ? { style } : {});
      if (tag) html = html.replace(m[0], () => tag);
    }
  }
  // External links open safely; internal links stay.
  html = html.replace(/<a href="(https?:\/\/[^"]+)"/g, (m, href) =>
    href.startsWith(SITE) ? m : `<a href="${href}" target="_blank" rel="noopener"`);
  html = html.replace(/(<a [^>]*target="_blank" rel="noopener")([^>]*?) rel="[^"]*"/g, '$1$2');
  html = html.replace(/<iframe /g, '<iframe loading="lazy" ');
  const words = plainText(html).split(' ').filter(Boolean).length;
  return { html, toc, minutes: Math.max(1, Math.round(words / 200)) };
}
