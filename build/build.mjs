// Static build for maalbecho.com.
// Reads Markdown from content/blog and content/case-studies, writes:
//   blog/ (index, pagination, posts, tag pages, feed.xml), case-studies/ (index + pages),
//   sitemap.xml, robots.txt and responsive WebP images in assets/generated/.
// Run: npm run build      (set DRAFTS=1 to preview draft posts locally; never in CI)

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import sharp from 'sharp';
import * as T from './templates.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = T.SITE;
const SHOW_DRAFTS = process.env.DRAFTS === '1';
const PER_PAGE = 9;
const GEN_DIR = 'assets/generated';
const usedGenerated = new Set();

const p = (...a) => path.join(ROOT, ...a);
const read = f => fs.readFileSync(p(f), 'utf8');
const exists = f => fs.existsSync(p(f));
function write(rel, content) {
  const full = p(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}
function rmrf(rel) { fs.rmSync(p(rel), { recursive: true, force: true }); }

export function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
function isoDate(d) {
  if (!d) return null;
  const dt = d instanceof Date ? d : new Date(String(d));
  return isNaN(dt) ? null : dt.toISOString().slice(0, 10);
}
function gitDate(rel) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cI', '--', rel], { cwd: ROOT, encoding: 'utf8' }).trim();
    return out ? out.slice(0, 10) : null;
  } catch { return null; }
}
const today = new Date().toISOString().slice(0, 10);

// ---------- Images ----------
const RASTER = /\.(jpe?g|png|webp|avif|gif)$/i;
// Turn a local image path ("/assets/uploads/x.jpg") into WebP variants. Returns null for remote/missing files.
async function responsive(src, widths = [480, 960, 1440]) {
  if (!src || /^https?:/i.test(src) || !RASTER.test(src)) return null;
  const rel = decodeURI(src).replace(/^\//, '');
  if (!exists(rel)) { console.warn(`  ! image not found: ${src}`); return null; }
  const buf = fs.readFileSync(p(rel));
  const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
  const base = slugify(path.basename(rel).replace(/\.[^.]+$/, '')) || 'img';
  const meta = await sharp(buf).metadata();
  const ratio = meta.height / meta.width;
  const sizes = [...new Set(widths.filter(w => w < meta.width).concat(Math.min(meta.width, widths.at(-1))))].sort((a, b) => a - b);
  const variants = [];
  for (const w of sizes) {
    const out = `${GEN_DIR}/${base}-${hash}-${w}.webp`;
    usedGenerated.add(out);
    if (!exists(out)) {
      fs.mkdirSync(p(GEN_DIR), { recursive: true });
      await sharp(buf).rotate().resize({ width: w }).webp({ quality: 78 }).toFile(p(out));
    }
    variants.push({ w, url: '/' + out });
  }
  const largest = variants.at(-1);
  return { srcset: variants.map(v => `${v.url} ${v.w}w`).join(', '), src: variants.find(v => v.w >= 960)?.url || largest.url,
    width: largest.w, height: Math.round(largest.w * ratio), hash, base, buf };
}
async function imgTag(src, alt, { sizes = '100vw', eager = false, cls = '' } = {}) {
  const r = await responsive(src);
  const loading = eager ? 'fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"';
  const c = cls ? ` class="${cls}"` : '';
  if (!r) return src ? `<img${c} src="${T.esc(src)}" alt="${T.esc(alt || '')}" ${loading}>` : '';
  return `<img${c} src="${r.src}" srcset="${r.srcset}" sizes="${sizes}" width="${r.width}" height="${r.height}" alt="${T.esc(alt || '')}" ${loading}>`;
}
// 1200x630 Open Graph image for social sharing.
async function ogImage(src) {
  const r = await responsive(src);
  if (!r) return `${SITE}/${GEN_DIR}/og-default.png`;
  const out = `${GEN_DIR}/og-${r.base}-${r.hash}.jpg`;
  usedGenerated.add(out);
  if (!exists(out)) await sharp(r.buf).rotate().resize(1200, 630, { fit: 'cover', position: 'top' }).jpeg({ quality: 82 }).toFile(p(out));
  return `${SITE}/${out}`;
}
async function defaultOg() {
  const out = `${GEN_DIR}/og-default.png`;
  usedGenerated.add(out);
  if (exists(out)) return;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="#12283d"/>
    <circle cx="1080" cy="80" r="260" fill="none" stroke="#ffffff14" stroke-width="2"/>
    <text x="90" y="300" font-family="Arial, Helvetica, sans-serif" font-size="110" font-weight="900" fill="#ffffff" letter-spacing="-3">maalbecho<tspan fill="#ed8136">.</tspan></text>
    <text x="94" y="380" font-family="Arial, Helvetica, sans-serif" font-size="38" fill="#b9c9d4">Sales growth for manufacturers, distributors &amp; wholesalers</text>
    <rect x="94" y="450" width="120" height="6" fill="#ed8136"/></svg>`;
  fs.mkdirSync(p(GEN_DIR), { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(p(out));
}

// ---------- Markdown ----------
marked.setOptions({ gfm: true, breaks: false });
const SANITIZE = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2', 'figure', 'figcaption', 'iframe', 'del', 's', 'u', 'mark']),
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    iframe: ['src', 'title', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder'],
    th: ['colspan', 'rowspan', 'align'], td: ['colspan', 'rowspan', 'align'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
  transformTags: { h1: 'h2' }, // the page title is the only H1
};
async function renderBody(md) {
  let html = sanitizeHtml(marked.parse(md || ''), SANITIZE);
  // Heading ids for the table of contents / deep links.
  const used = new Set();
  const toc = [];
  html = html.replace(/<(h[23])>([\s\S]*?)<\/\1>/g, (m, tag, inner) => {
    const text = inner.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&[a-z#0-9]+;/gi, ' ').trim();
    let id = slugify(text) || 'section'; let n = 2;
    while (used.has(id)) id = `${slugify(text)}-${n++}`;
    used.add(id);
    if (tag === 'h2') toc.push({ id, text });
    return `<${tag} id="${id}">${inner}</${tag}>`;
  });
  // Responsive, lazy images.
  const imgs = [...html.matchAll(/<img([^>]*?)\/?>/g)];
  for (const m of imgs) {
    const attrs = m[1];
    const src = (attrs.match(/src="([^"]*)"/) || [])[1];
    const alt = ((attrs.match(/alt="([^"]*)"/) || [])[1] || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    const tag = await imgTag(src, alt, { sizes: '(max-width: 760px) 100vw, 720px' });
    if (tag) html = html.replace(m[0], tag);
  }
  // External links open safely; internal links stay.
  html = html.replace(/<a href="(https?:\/\/[^"]+)"/g, (m, href) =>
    href.startsWith(SITE) ? m : `<a href="${href}" target="_blank" rel="noopener"`);
  html = html.replace(/(<a [^>]*target="_blank" rel="noopener")([^>]*?) rel="[^"]*"/g, '$1$2');
  html = html.replace(/<iframe /g, '<iframe loading="lazy" ');
  const words = (md || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return { html, toc, minutes: Math.max(1, Math.round(words / 200)) };
}

// ---------- Load content ----------
function loadDir(dir) {
  if (!exists(dir)) return [];
  return fs.readdirSync(p(dir)).filter(f => f.endsWith('.md')).map(f => {
    const raw = read(`${dir}/${f}`);
    const { data, content } = matter(raw);
    return { file: `${dir}/${f}`, name: f.replace(/\.md$/, ''), data, content };
  });
}
const str = v => (v == null ? '' : String(v).trim());
const list = v => (Array.isArray(v) ? v : str(v) ? String(v).split(',') : []).map(str).filter(Boolean);

async function loadPosts() {
  const posts = [];
  for (const it of loadDir('content/blog')) {
    const d = it.data;
    if (d.draft === true && !SHOW_DRAFTS) continue;
    const title = str(d.title);
    if (!title) { console.warn(`  ! skipped ${it.file}: missing title`); continue; }
    const slug = slugify(str(d.slug) || it.name.replace(/^\d{4}-\d{2}-\d{2}-/, '') || title);
    const date = isoDate(d.date) || gitDate(it.file) || today;
    const body = await renderBody(it.content);
    const excerpt = str(d.excerpt) || body.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 155) + '…';
    posts.push({
      ...it, title, slug, date, updated: isoDate(d.updated) || null, author: str(d.author) || 'Maalbecho Team',
      excerpt, tags: list(d.tags), cover: str(d.cover), coverAlt: str(d.cover_alt) || title,
      seoTitle: str(d.seo_title), seoDescription: str(d.seo_description), draft: d.draft === true,
      url: `/blog/${slug}/`, body, lastmod: gitDate(it.file) || date,
    });
  }
  const seen = new Set();
  for (const ps of posts) { if (seen.has(ps.slug)) throw new Error(`Two blog posts use the same slug "${ps.slug}". Change one slug.`); seen.add(ps.slug); }
  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}
async function loadCaseStudies() {
  const out = [];
  for (const it of loadDir('content/case-studies')) {
    const d = it.data;
    if (d.draft === true && !SHOW_DRAFTS) continue;
    const slug = slugify(str(d.slug) || it.name);
    out.push({
      ...it, slug, title: str(d.title), headline: str(d.headline) || str(d.title), industry: str(d.industry),
      summary: str(d.summary), cover: str(d.cover), coverAlt: str(d.cover_alt) || `${str(d.title)} case study`,
      pdf: str(d.pdf), order: Number(d.order) || 99, services: list(d.services),
      stats: (Array.isArray(d.stats) ? d.stats : []).filter(s => s && s.value).map(s => ({ value: str(s.value), label: str(s.label) })),
      seoTitle: str(d.seo_title), seoDescription: str(d.seo_description),
      url: `/case-studies/${slug}/`, body: await renderBody(it.content), lastmod: gitDate(it.file) || today,
    });
  }
  return out.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

const assetVersion = () => crypto.createHash('md5').update(read('assets/css/site.css') + read('assets/js/site.js') + read('assets/js/case-study.js')).digest('hex').slice(0, 8);

// ---------- Build ----------
async function main() {
  const t0 = Date.now();
  T.setAssetVersion(assetVersion());
  // Cache-bust the static pages' CSS/JS links whenever the assets change.
  for (const f of ['index.html', 'privacy.html']) {
    const html = read(f), next = html.replace(/(\/assets\/(?:css\/site\.css|js\/site\.js))\?v=\w+/g, `$1?v=${assetVersion()}`);
    if (next !== html) write(f, next);
  }
  await defaultOg();
  const posts = await loadPosts();
  const cases = await loadCaseStudies();

  rmrf('blog'); rmrf('case-studies');
  const sitemap = [
    { loc: '/', lastmod: gitDate('index.html') || today, priority: '1.0' },
    { loc: '/privacy.html', lastmod: gitDate('privacy.html') || today, priority: '0.2' },
  ];

  // Cards (shared by listing pages)
  for (const ps of posts) ps.cardImg = ps.cover ? await imgTag(ps.cover, ps.coverAlt, { sizes: '(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 360px' }) : '';
  for (const cs of cases) cs.cardImg = await imgTag(cs.cover, cs.coverAlt, { sizes: '(max-width: 850px) 100vw, 360px' });

  // Tags: archive pages only for tags with 2+ posts (avoids thin pages).
  const tagMap = new Map();
  for (const ps of posts) for (const t of ps.tags) {
    const k = slugify(t); if (!k) continue;
    if (!tagMap.has(k)) tagMap.set(k, { slug: k, name: t, posts: [] });
    tagMap.get(k).posts.push(ps);
  }
  const tagPages = new Set([...tagMap.values()].filter(t => t.posts.length >= 2).map(t => t.slug));

  // Blog index + pagination
  const pages = Math.max(1, Math.ceil(posts.length / PER_PAGE));
  for (let n = 1; n <= pages; n++) {
    const url = n === 1 ? '/blog/' : `/blog/page/${n}/`;
    write(url.slice(1) + 'index.html', T.blogIndex({ posts: posts.slice((n - 1) * PER_PAGE, n * PER_PAGE), page: n, pages, url, tagPages }));
    sitemap.push({ loc: url, lastmod: posts[0]?.lastmod || today, priority: n === 1 ? '0.8' : '0.4' });
  }
  // Posts
  for (const ps of posts) {
    const related = posts.filter(o => o !== ps)
      .map(o => ({ o, score: o.tags.filter(t => ps.tags.map(slugify).includes(slugify(t))).length }))
      .sort((a, b) => b.score - a.score || b.o.date.localeCompare(a.o.date)).slice(0, 3).map(x => x.o);
    const cover = ps.cover ? await imgTag(ps.cover, ps.coverAlt, { sizes: '(max-width: 1000px) 100vw, 840px', eager: true }) : '';
    write(`blog/${ps.slug}/index.html`, T.post({ ps, related, cover, og: await ogImage(ps.cover), tagPages }));
    sitemap.push({ loc: ps.url, lastmod: ps.updated || ps.lastmod, priority: '0.7' });
  }
  // Tag archives
  for (const t of tagMap.values()) {
    if (!tagPages.has(t.slug)) continue;
    write(`blog/tag/${t.slug}/index.html`, T.tagPage({ tag: t, tagPages }));
    sitemap.push({ loc: `/blog/tag/${t.slug}/`, lastmod: t.posts[0].lastmod, priority: '0.4' });
  }
  write('blog/feed.xml', T.feed(posts.slice(0, 20)));

  // Case studies
  write('case-studies/index.html', T.caseIndex({ cases }));
  sitemap.push({ loc: '/case-studies/', lastmod: cases.map(c => c.lastmod).sort().at(-1) || today, priority: '0.8' });
  for (const cs of cases) {
    const cover = await imgTag(cs.cover, cs.coverAlt, { sizes: '(max-width: 1220px) 100vw, 1160px', eager: true });
    write(`case-studies/${cs.slug}/index.html`, T.casePage({ cs, cover, others: cases.filter(o => o !== cs), og: await ogImage(cs.cover) }));
    sitemap.push({ loc: cs.url, lastmod: cs.lastmod, priority: '0.7' });
  }

  write('sitemap.xml', T.sitemap(sitemap));
  write('robots.txt', T.robots());

  // Remove generated images no longer used.
  if (exists(GEN_DIR)) for (const f of fs.readdirSync(p(GEN_DIR))) {
    if (!usedGenerated.has(`${GEN_DIR}/${f}`)) fs.rmSync(p(GEN_DIR, f));
  }
  console.log(`Built ${posts.length} post(s), ${tagPages.size} tag page(s), ${cases.length} case stud${cases.length === 1 ? 'y' : 'ies'}, ${sitemap.length} sitemap URLs in ${Date.now() - t0} ms${SHOW_DRAFTS ? ' (drafts included)' : ''}.`);
}

main().catch(e => { console.error(e); process.exit(1); });
