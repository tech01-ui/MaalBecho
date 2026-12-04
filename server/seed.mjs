// Import Markdown posts (front matter + body) into the database. Used by the CLI and on first start.
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { posts } from './db.mjs';
import { ROOT } from './config.mjs';
import { markdownToHtml, slugify } from '../build/lib/content.mjs';

const iso = d => { const t = d instanceof Date ? d : new Date(String(d)); return isNaN(t) ? new Date().toISOString().slice(0, 10) : t.toISOString().slice(0, 10); };

export function importMarkdownDir(dir, { publish = true } = {}) {
  let added = 0;
  if (!fs.existsSync(dir)) return added;
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.md'))) {
    const { data: d, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
    const title = String(d.title || '').trim(); if (!title) continue;
    const slug = slugify(String(d.slug || f.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '') || title));
    if (posts.bySlug(slug)) continue;
    posts.insert({
      slug, title, excerpt: String(d.excerpt || '').slice(0, 200), body_html: markdownToHtml(content), cover_path: '', cover_alt: '',
      tags: Array.isArray(d.tags) ? d.tags.map(String) : [], author_id: null, author_name: String(d.author || 'Maalbecho Team'),
      status: publish && d.draft !== true ? 'published' : 'draft', published_at: iso(d.date),
      seo_title: String(d.seo_title || ''), seo_description: String(d.seo_description || '').slice(0, 200),
    });
    added++;
  }
  return added;
}

export function seedIfEmpty() {
  if (posts.count() > 0) return;
  const n = importMarkdownDir(path.join(ROOT, 'server/seed'));
  if (n) console.log(`Imported ${n} sample post(s) from server/seed (delete them in the admin if you do not want them).`);
}
