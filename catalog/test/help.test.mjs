// The help guide: every page of it, its links and who may read which part.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE, TEAM_GUIDE } from '../guide.mjs';
import { SECTION_TYPES } from '../sections.mjs';
import { help } from '../views.mjs';
import { layout } from '../shell.mjs';
import { readFileSync } from 'node:fs';

const page = user => help({ user, csrf: 'x' });
const owner = { name: 'Asha Rao', email: 'a@example.com', role: 'owner' };
const admin = { name: 'Boss', email: 'b@example.com', role: 'admin' };

test('help: every section has an id, a title and text, and ids are unique', () => {
  const ids = GUIDE.map(g => g.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const g of [...GUIDE, TEAM_GUIDE]) assert.ok(g.id && g.title && g.intro && g.html.length > 50, g.id);
});

test('help: the contents list links to every section that exists on the page', () => {
  const html = page(null);
  for (const g of GUIDE) {
    assert.ok(html.includes(`href="#${g.id}"`), 'toc ' + g.id);
    assert.ok(html.includes(`id="${g.id}"`), 'section ' + g.id);
  }
});

test('help: the team section is for admins only', () => {
  assert.ok(!page(null).includes(`id="${TEAM_GUIDE.id}"`));
  assert.ok(!page(owner).includes(`id="${TEAM_GUIDE.id}"`));
  assert.ok(page(admin).includes(`id="${TEAM_GUIDE.id}"`));
});

test('help: it names every section type and the editor tabs', () => {
  const all = GUIDE.map(g => g.html).join(' ');
  for (const t of SECTION_TYPES) assert.ok(all.includes(t.label), 'missing ' + t.label);
  for (const tab of ['Sections', 'Company details', 'Look', 'Search and share']) assert.ok(all.includes(tab), 'missing tab ' + tab);
});

test('help: links inside the guide go to real places', () => {
  const ids = new Set([...GUIDE, TEAM_GUIDE].flatMap(g => [g.id, ...[...g.html.matchAll(/id="([^"]+)"/g)].map(m => m[1])]));
  const ok = /^\/tools\/(editor|setup|app|leads|share|profile|signup|login|preview|help|terms|digital-catalog|admin[\w/]*)?(#[\w-]+)?$/;
  for (const g of [...GUIDE, TEAM_GUIDE]) for (const m of g.html.matchAll(/href="([^"]+)"/g)) {
    const h = m[1];
    if (h.startsWith('#')) assert.ok(ids.has(h.slice(1)), 'anchor ' + h);
    else if (h.startsWith('/')) assert.ok(ok.test(h) || h === '/' || h === '/privacy.html', 'link ' + h);
  }
});

test('help: the left menu, editor bar and quick setup link to it', () => {
  const side = layout({ title: 't', body: '', user: owner, csrf: 'x', mode: 'app', active: 'help' });
  assert.ok(side.includes('href="/tools/help"') && side.includes('Help guide'));
  const views = readFileSync(new URL('../views.mjs', import.meta.url), 'utf8');
  assert.ok(views.includes('/tools/help#editor') && views.includes('/tools/help#setup'));
});
