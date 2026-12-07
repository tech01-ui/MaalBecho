// Public blog rendering: DB rows -> the same templates the static site uses. Pages are cached in memory
// and the cache is cleared on every save (and expires after 10 minutes so scheduled posts appear).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import * as T from '../build/templates.mjs';
import { finalizeBody, slugify, plainText } from '../build/lib/content.mjs';
import { ctaHidden } from '../build/lib/sections.mjs';
import { posts as postsDb, todayIST } from './db.mjs';
import { ROOT, UPLOAD_DIR, SITE_URL } from './config.mjs';

const PER_PAGE = 9;
const esc = T.esc;

// ---------- Cache ----------
const cache = new Map();
const dimCache = new Map(), variantCache = new Map();
const TTL = 10 * 60 * 1000;
export function clearCache() { cache.clear(); dimCache.clear(); variantCache.clear(); }
export function cached(key, build) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  return Promise.resolve(build()).then(value => { if (value) cache.set(key, { at: Date.now(), value }); return value; });
}
export const etag = body => 'W/"' + crypto.createHash('sha1').update(body).digest('base64url').slice(0, 20) + '"';

// ---------- Images (uploads: <hash>-<w>.webp siblings) ----------
const UP = /^(\/uploads\/\d{4}\/[a-f0-9]{12})-(\d+)\.webp$/;
function variants(prefix) {
  if (variantCache.has(prefix)) return variantCache.get(prefix);
  const dir = path.join(UPLOAD_DIR, path.basename(path.dirname(prefix)));
  const name = path.basename(prefix);
  let out = [];
  try {
    out = fs.readdirSync(dir).map(f => { const m = new RegExp(`^${name}-(\\d+)\\.webp$`).exec(f); return m && { w: +m[1], url: `${prefix}-${m[1]}.webp`, file: path.join(dir, f) }; })
      .filter(Boolean).sort((a, b) => a.w - b.w);
  } catch { /* folder missing */ }
  variantCache.set(prefix, out);
  return out;
}
async function dims(v) {
  if (!dimCache.has(v.file)) { const m = await sharp(v.file).metadata().catch(() => null); dimCache.set(v.file, m ? { w: m.width, h: m.height } : null); }
  return dimCache.get(v.file);
}
export async function imgTag(src, alt, { sizes = '100vw', eager = false, style = '' } = {}) {
  if (!src) return '';
  const st = style ? ` style="${esc(style)}"` : ''; // inline CSS from HTML blocks / HTML code mode (already filtered by the sanitiser)
  const loading = eager ? 'fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"';
  const m = UP.exec(src);
  const vs = m ? variants(m[1]) : [];
  if (!vs.length) return `<img src="${esc(src)}" alt="${esc(alt || '')}"${st} ${loading}>`;
  const big = vs.at(-1), d = await dims(big);
  const wh = d ? ` width="${d.w}" height="${d.h}"` : '';
  const pick = vs.find(v => v.w >= 960) || big;
  return `<img src="${pick.url}" srcset="${vs.map(v => `${v.url} ${v.w}w`).join(', ')}" sizes="${sizes}"${wh} alt="${esc(alt || '')}"${st} ${loading}>`;
}
function ogFor(cover) {
  const m = UP.exec(cover || '');
  if (m && fs.existsSync(path.join(UPLOAD_DIR, path.basename(path.dirname(m[1])), `${path.basename(m[1])}-og.jpg`))) return `${SITE_URL}${m[1]}-og.jpg`;
  return `${SITE_URL}/assets/generated/og-default.png`;
}

// ---------- Row -> template shape ----------
async function shape(row) {
  const body = await finalizeBody(row.body_html, { imgTag: (src, alt, extra) => imgTag(src, alt, { sizes: '(max-width: 760px) 100vw, 720px', ...extra }) });
  const date = row.published_at.slice(0, 10), updated = row.updated_at.slice(0, 10);
  return {
    title: row.title, slug: row.slug, date, updated: updated > date ? updated : null, lastmod: updated, author: row.author_name,
    excerpt: row.excerpt || plainText(row.body_html).slice(0, 155) + '…', tags: row.tags, cover: row.cover_path, coverAlt: row.cover_alt || row.title,
    seoTitle: row.seo_title, seoDescription: row.seo_description, url: `/blog/${row.slug}/`, body, hideCta: ctaHidden(row), hero: row.hero_path || '', showLead: row.show_lead !== 0,
    cardImg: await imgTag(row.cover_path, row.cover_alt || row.title, { sizes: '(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 360px' }),
  };
}
async function allPosts() { return Promise.all(postsDb.published().map(shape)); }

function tagInfo(list) {
  const map = new Map();
  for (const ps of list) for (const t of ps.tags) {
    const k = slugify(t); if (!k) continue;
    if (!map.has(k)) map.set(k, { slug: k, name: t, posts: [] });
    map.get(k).posts.push(ps);
  }
  return { map, tagPages: new Set([...map.values()].filter(t => t.posts.length >= 2).map(t => t.slug)) };
}

// ---------- Pages ----------
export const renderIndex = n => cached(`index:${n}`, async () => {
  const list = await allPosts(), pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  if (n < 1 || n > pages) return null;
  const { tagPages } = tagInfo(list);
  return T.blogIndex({ posts: list.slice((n - 1) * PER_PAGE, n * PER_PAGE), page: n, pages, url: n === 1 ? '/blog/' : `/blog/page/${n}/`, tagPages });
});

async function postHtml(row, list, robots) {
  const ps = await shape(row), { tagPages } = tagInfo(list);
  const mine = ps.tags.map(slugify);
  const related = list.filter(o => o.slug !== ps.slug)
    .map(o => ({ o, score: o.tags.filter(t => mine.includes(slugify(t))).length }))
    .sort((a, b) => b.score - a.score || b.o.date.localeCompare(a.o.date)).slice(0, 3).map(x => x.o);
  const cover = await imgTag(ps.cover, ps.coverAlt, { sizes: '(max-width: 1000px) 100vw, 840px', eager: true });
  const heroImg = ps.hero ? await imgTag(ps.hero, '', { sizes: '100vw', eager: true }) : '';
  return T.post({ ps, related: related, cover: cover && `${cover}`, heroImg, og: ogFor(ps.cover), tagPages, robots })
    .replace(/<div class="article-cover">\s*<\/div>/, '');
}
export const renderPost = slug => cached(`post:${slug}`, async () => {
  const row = postsDb.publishedBySlug(slug); if (!row) return null;
  return postHtml(row, await allPosts());
});
export async function renderPreview(row, { bar = true } = {}) {
  const html = await postHtml(row, await allPosts(), 'noindex,nofollow');
  const barHtml = `<div style="background:#ed8136;color:#12283d;text-align:center;font:700 14px Arial,sans-serif;padding:10px">PREVIEW: ${row.status === 'published' ? 'live post' : 'draft, not published'}. Only you can see this page.</div>`;
  // The bar is not sticky: the site header is sticky at the top and must never be covered by it.
  return html.replace('<body', '<body data-preview="1"').replace(/(<body[^>]*>)/, bar ? `$1${barHtml}` : '$1');
}

export const renderTag = slug => cached(`tag:${slug}`, async () => {
  const list = await allPosts(), { map, tagPages } = tagInfo(list);
  const tag = map.get(slug);
  return tag && tagPages.has(slug) ? T.tagPage({ tag, tagPages }) : null;
});
export const renderFeed = () => cached('feed', async () => T.feed((await allPosts()).slice(0, 20)));

export const renderSitemap = () => cached('sitemap', async () => {
  let base = [];
  try { base = JSON.parse(fs.readFileSync(path.join(ROOT, 'sitemap-pages.json'), 'utf8')); } catch { /* build not run yet */ }
  const list = await allPosts(), { map, tagPages } = tagInfo(list);
  const urls = base.filter(u => !u.loc.startsWith('/blog'));
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  urls.push({ loc: '/blog/', lastmod: list[0]?.lastmod || todayIST(), priority: '0.8' });
  for (const ps of list) urls.push({ loc: ps.url, lastmod: ps.updated || ps.lastmod, priority: '0.7' });
  for (const t of map.values()) if (tagPages.has(t.slug)) urls.push({ loc: `/blog/tag/${t.slug}/`, lastmod: t.posts[0].lastmod, priority: '0.4' });
  void pages;
  return T.sitemap(urls);
});

export const renderNotFound = () => cached('404', async () => T.notFound());
