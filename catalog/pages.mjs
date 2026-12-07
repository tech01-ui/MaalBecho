// Page data in MySQL. Every function takes the company id that came from the signed-in session, never from the request.
import { q, one, tx } from './db.mjs';
import { normalizeDoc, buildDoc } from './sections.mjs';

export const companyOf = accountId => one('SELECT id, account_id, name, slug, category, city, state, status FROM companies WHERE account_id = ?', [accountId]);

const parse = j => { try { return JSON.parse(j); } catch { return null; } };

/** The draft doc, or null when the quick setup has not been finished yet. */
export async function getDraft(company) {
  const r = await one('SELECT sections_json, profile_json, template, lang, theme_json, seo_title, seo_description, seo_json, updated_at FROM pages WHERE company_id = ?', [company.id]);
  if (!r || !r.profile_json) return null;
  const sections = parse(r.sections_json) || [], theme = parse(r.theme_json) || {};
  return { doc: normalizeDoc({ template: r.template, lang: r.lang, accent: theme.accent, profile: parse(r.profile_json), sections, seo: { ...(parse(r.seo_json) || {}), title: r.seo_title, description: r.seo_description } }, { companyId: company.id }).doc, updatedAt: r.updated_at };
}

/** Saves a clean doc as the draft (the live copy is not touched). */
export async function saveDraft(company, doc) {
  await q(`UPDATE pages SET sections_json = ?, profile_json = ?, template = ?, lang = ?, theme_json = ?, seo_title = ?, seo_description = ?, seo_json = ? WHERE company_id = ?`,
    [JSON.stringify(doc.sections), JSON.stringify(doc.profile), doc.template, doc.lang, JSON.stringify({ accent: doc.accent }), doc.seo.title, doc.seo.description,
     JSON.stringify((({ title, description, ...rest }) => rest)(doc.seo)), company.id]);
  // The company name used in emails and on the live page changes on Deploy. Before the first Deploy nobody sees it, so it follows the draft.
  if (doc.profile.name && doc.profile.name !== company.name) await q('UPDATE companies SET name = ? WHERE id = ? AND published_at IS NULL', [doc.profile.name, company.id]);
  return (await one('SELECT updated_at FROM pages WHERE company_id = ?', [company.id])).updated_at;
}

/** Quick-setup answers -> first draft. The caller checks that no draft exists yet (the setup is done once; after that the editor is used). */
export async function createFromSetup(company, account, setup) {
  const doc = buildDoc(setup, { companyId: company.id, defaults: { name: company.name, city: company.city, state: company.state, email: account.email } });
  await saveDraft(company, doc);
  return doc;
}

// ---------------------------------------------------------------- live copy (Deploy / Unpublish / Revert)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The doc that is live (or was live before Unpublish), cleaned again on the way out. */
export async function getPublished(company) {
  const r = await one('SELECT published_json, deployed_at FROM pages WHERE company_id = ?', [company.id]);
  const raw = r?.published_json && parse(r.published_json);
  return raw ? { doc: normalizeDoc(raw, { companyId: company.id }).doc, deployedAt: r.deployed_at } : null;
}
/** True when the draft is not the same as the live copy. */
export async function hasChanges(company, draftDoc) {
  const live = await getPublished(company);
  return !live || !same(live.doc, draftDoc);
}

/** Copies the draft to the live copy and switches the page on. Returns false when the page was stopped by Maalbecho. */
export async function publish(company, doc) {
  return tx(async run => { // both or nothing: never "live" without its live copy
    const r = await run("UPDATE companies SET status = 'live', published_at = COALESCE(published_at, UTC_TIMESTAMP()), name = ? WHERE id = ? AND status <> 'stopped'", [doc.profile.name || company.name, company.id]);
    if (!r.affectedRows) return false;
    await run('UPDATE pages SET published_json = ?, deployed_at = UTC_TIMESTAMP(), updated_at = updated_at WHERE company_id = ?', [JSON.stringify(doc), company.id]);
    return true;
  });
}
/** Takes the page offline. The draft and the last live copy are kept, so it can be deployed again. */
export const unpublish = company => q("UPDATE companies SET status = 'draft' WHERE id = ? AND status = 'live'", [company.id]);
/** Throws away the draft changes: the draft becomes the live copy again. */
export async function revertDraft(company) {
  const live = await getPublished(company);
  if (live) await saveDraft(company, live.doc);
  return live?.doc || null;
}

/** New page address. Once the page has been online, the old address keeps working (it sends visitors to the new one).
 *  Returns { old } or { taken: true }. */
export async function changeSlug(company, slug) {
  try {
    return await tx(async run => {
      const used = (await run('SELECT 1 x FROM companies WHERE slug = ? AND id <> ?', [slug, company.id]))[0]
        || (await run('SELECT 1 x FROM slug_redirects WHERE old_slug = ? AND company_id <> ?', [slug, company.id]))[0];
      if (used) return { taken: true };
      const [c] = await run('SELECT slug, published_at FROM companies WHERE id = ? FOR UPDATE', [company.id]);
      await run('DELETE FROM slug_redirects WHERE old_slug = ? AND company_id = ?', [slug, company.id]); // going back to an old address
      if (c.published_at) await run('INSERT IGNORE INTO slug_redirects (old_slug, company_id) VALUES (?, ?)', [c.slug, company.id]);
      await run('UPDATE companies SET slug = ? WHERE id = ?', [slug, company.id]);
      return { old: c.slug };
    });
  } catch (e) { if (e.code === 'ER_DUP_ENTRY') return { taken: true }; throw e; } // someone took it at the same moment
}
export const slugUsed = async (slug, companyId) => !!(await one('SELECT 1 x FROM companies WHERE slug = ? AND id <> ?', [slug, companyId]))
  || !!(await one('SELECT 1 x FROM slug_redirects WHERE old_slug = ? AND company_id <> ?', [slug, companyId]));

/** For the public page: only companies that are live. */
export async function liveBySlug(slug) {
  const r = await one(`SELECT c.id, c.name, c.slug, p.published_json, p.deployed_at FROM companies c JOIN pages p ON p.company_id = c.id
                       WHERE c.slug = ? AND c.status = 'live' AND p.published_json IS NOT NULL`, [slug]);
  const raw = r && parse(r.published_json);
  return raw ? { company: { id: r.id, name: r.name, slug: r.slug }, doc: normalizeDoc(raw, { companyId: r.id }).doc, deployedAt: r.deployed_at } : null;
}
export const liveList = () => q(`SELECT c.slug, COALESCE(p.deployed_at, c.published_at) AS at FROM companies c JOIN pages p ON p.company_id = c.id WHERE c.status = 'live' AND p.published_json IS NOT NULL AND JSON_VALID(p.published_json)
  AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.published_json, '$.seo.index')), 'yes') <> 'no' ORDER BY c.slug`);
export const redirectTarget = async slug => (await one("SELECT c.slug FROM slug_redirects r JOIN companies c ON c.id = r.company_id WHERE r.old_slug = ? AND c.status = 'live'", [slug]))?.slug || null;
