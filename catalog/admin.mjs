// Maalbecho team tools: see all companies, stop or turn on a page, block an account, handle "Report this page" messages.
// Only used behind the admin check (role = admin). Every change is written to the audit log with the admin's id.
import { q, one, audit } from './db.mjs';
import { cleanText, cleanMulti } from '../build/lib/sections.mjs';
import { normalizeEmail, isEmail } from './validate.mjs';

export const PER_PAGE = 25;
export const REPORT_REASONS = ['Fake or misleading information', 'Copies another company or brand', 'Offensive or illegal content', 'Spam or scam', 'Other'];

export const openReportCount = async () => (await one("SELECT COUNT(*) n FROM reports WHERE status = 'open'")).n;

export async function overview() {
  const n = async (sql, a = []) => (await one(sql, a)).n;
  return {
    accounts: await n('SELECT COUNT(*) n FROM accounts'), newAccounts: await n('SELECT COUNT(*) n FROM accounts WHERE created_at > UTC_TIMESTAMP() - INTERVAL 7 DAY'),
    live: await n("SELECT COUNT(*) n FROM companies WHERE status = 'live'"), draft: await n("SELECT COUNT(*) n FROM companies WHERE status = 'draft'"), stopped: await n("SELECT COUNT(*) n FROM companies WHERE status = 'stopped'"),
    leads30: await n('SELECT COUNT(*) n FROM leads WHERE created_at > UTC_TIMESTAMP() - INTERVAL 30 DAY'), openReports: await n("SELECT COUNT(*) n FROM reports WHERE status = 'open'"),
  };
}

export async function listCompanies({ search = '', status = '', page = 1 } = {}) {
  const where = ['1 = 1'], args = [];
  if (['draft', 'live', 'stopped'].includes(status)) { where.push('c.status = ?'); args.push(status); }
  const term = cleanText(search, 60);
  if (term) { const like = `%${term.replace(/[%_\\]/g, m => '\\' + m)}%`; where.push('(c.name LIKE ? OR c.slug LIKE ? OR a.email LIKE ? OR a.name LIKE ? OR a.phone LIKE ?)'); args.push(like, like, like, like, like); }
  const w = where.join(' AND '), from = 'FROM companies c JOIN accounts a ON a.id = c.account_id';
  const total = (await one(`SELECT COUNT(*) n ${from} WHERE ${w}`, args)).n;
  const pageNo = Math.max(1, Math.min(Number(page) || 1, Math.ceil(total / PER_PAGE) || 1));
  const rows = await q(`SELECT c.id, c.name, c.slug, c.status, c.city, c.state, c.created_at, a.name owner, a.email, a.status account_status, a.email_verified_at,
      (SELECT COUNT(*) FROM leads l WHERE l.company_id = c.id) leads, (SELECT COUNT(*) FROM reports r WHERE r.company_id = c.id AND r.status = 'open') open_reports
      ${from} WHERE ${w} ORDER BY c.created_at DESC, c.id DESC LIMIT ${PER_PAGE} OFFSET ${(pageNo - 1) * PER_PAGE}`, args);
  return { rows, total, page: pageNo, pages: Math.max(1, Math.ceil(total / PER_PAGE)) };
}

/** Every enquiry sent through any company page, newest first (for the Maalbecho team). */
export async function listAllLeads({ search = '', status = '', page = 1 } = {}) {
  const where = ['1 = 1'], args = [];
  if (['new', 'contacted', 'won'].includes(status)) { where.push('l.status = ?'); args.push(status); }
  const term = cleanText(search, 60);
  if (term) { const like = `%${term.replace(/[%_\\]/g, m => '\\' + m)}%`; where.push('(l.name LIKE ? OR l.phone LIKE ? OR l.email LIKE ? OR l.product LIKE ? OR c.name LIKE ?)'); args.push(like, like, like, like, like); }
  const w = where.join(' AND '), from = 'FROM leads l JOIN companies c ON c.id = l.company_id';
  const total = (await one(`SELECT COUNT(*) n ${from} WHERE ${w}`, args)).n;
  const pageNo = Math.max(1, Math.min(Number(page) || 1, Math.ceil(total / PER_PAGE) || 1));
  const rows = await q(`SELECT l.id, l.name, l.phone, l.email, l.message, l.product, l.source, l.status, l.created_at, c.id company_id, c.name company, c.slug
                        ${from} WHERE ${w} ORDER BY l.created_at DESC, l.id DESC LIMIT ${PER_PAGE} OFFSET ${(pageNo - 1) * PER_PAGE}`, args);
  const counts = Object.fromEntries((await q('SELECT status, COUNT(*) n FROM leads GROUP BY status')).map(r => [r.status, r.n]));
  return { rows, total, page: pageNo, pages: Math.max(1, Math.ceil(total / PER_PAGE)), counts };
}

export async function companyDetail(id) {
  const c = await one(`SELECT c.*, a.id account_id, a.name owner, a.email, a.phone, a.status account_status, a.role, a.email_verified_at, a.created_at account_created, p.deployed_at, (p.published_json IS NOT NULL) has_live
                       FROM companies c JOIN accounts a ON a.id = c.account_id LEFT JOIN pages p ON p.company_id = c.id WHERE c.id = ?`, [Number(id) || 0]);
  if (!c) return null;
  const counts = await one(`SELECT (SELECT COUNT(*) FROM leads WHERE company_id = ?) leads, (SELECT COUNT(*) FROM page_events WHERE company_id = ? AND type = 'view') views`, [c.id, c.id]);
  const reports = await q('SELECT id, reason, details, reporter_email, status, created_at FROM reports WHERE company_id = ? ORDER BY created_at DESC LIMIT 20', [c.id]);
  const history = await q(`SELECT l.action, l.detail, l.created_at, a.email actor FROM audit_log l LEFT JOIN accounts a ON a.id = l.account_id
                           WHERE l.account_id = ? OR l.detail LIKE ? ORDER BY l.id DESC LIMIT 30`, [c.account_id, `%${c.slug}%`]);
  const recentLeads = await q('SELECT name, phone, product, source, status, created_at FROM leads WHERE company_id = ? ORDER BY created_at DESC, id DESC LIMIT 5', [c.id]);
  return { ...c, ...counts, reports, history, recentLeads };
}

/** Takes a page offline. The reason is shown to the owner. Returns the company row (for the email) or null. */
export async function stopCompany(adminId, id, reason) {
  const why = cleanText(reason, 300); if (why.length < 3) return { error: 'Please write the reason. The owner will see it.' };
  const c = await one('SELECT c.id, c.slug, c.name, a.email, a.name owner FROM companies c JOIN accounts a ON a.id = c.account_id WHERE c.id = ?', [Number(id) || 0]);
  if (!c) return { error: 'No such company.' };
  await q("UPDATE companies SET status = 'stopped', stop_reason = ? WHERE id = ?", [why, c.id]);
  await audit(adminId, 'admin_stop', `${c.slug}: ${why}`);
  return { company: c, reason: why };
}
/** Turns a stopped page on again: live if it had a live copy, otherwise back to draft. */
export async function restoreCompany(adminId, id) {
  const c = await one('SELECT c.id, c.slug, c.name, a.email, a.name owner, (p.published_json IS NOT NULL) has_live FROM companies c JOIN accounts a ON a.id = c.account_id LEFT JOIN pages p ON p.company_id = c.id WHERE c.id = ?', [Number(id) || 0]);
  if (!c) return { error: 'No such company.' };
  const status = c.has_live ? 'live' : 'draft';
  await q("UPDATE companies SET status = ?, stop_reason = '' WHERE id = ? AND status = 'stopped'", [status, c.id]);
  await audit(adminId, 'admin_restore', `${c.slug}: ${status}`);
  return { company: c, status };
}
/** Blocks or unblocks an owner. Blocking logs them out and takes their page offline. An admin cannot block themselves. */
export async function setAccountStatus(adminId, accountId, status) {
  if (!['active', 'blocked'].includes(status)) return { error: 'Wrong status.' };
  if (Number(accountId) === Number(adminId)) return { error: 'You cannot block your own account.' };
  const a = await one('SELECT id, email, role FROM accounts WHERE id = ?', [Number(accountId) || 0]);
  if (!a) return { error: 'No such account.' };
  if (a.role === 'admin' && status === 'blocked') return { error: 'Make this person a normal user first (node catalog/cli.mjs), then block.' };
  await q('UPDATE accounts SET status = ? WHERE id = ?', [status, a.id]);
  if (status === 'blocked') {
    await q('DELETE FROM sessions WHERE account_id = ?', [a.id]);
    await q("UPDATE companies SET status = 'stopped', stop_reason = 'This account was blocked by Maalbecho.' WHERE account_id = ? AND status <> 'stopped'", [a.id]);
  }
  await audit(adminId, status === 'blocked' ? 'admin_block' : 'admin_unblock', a.email);
  return { account: a };
}

// ---------- "Report this page" ----------
export function validateReport(b) {
  const reason = REPORT_REASONS.includes(b.reason) ? b.reason : '', email = normalizeEmail(b.email);
  const errors = [];
  if (!reason) errors.push('Please choose what is wrong.');
  if (email && !isEmail(email)) errors.push('That email address does not look right.');
  return { values: { reason, details: cleanMulti(b.details, 1000), email }, errors };
}
export const addReport = (companyId, v, ipHash) => q('INSERT INTO reports (company_id, reason, details, reporter_email, ip_hash) VALUES (?, ?, ?, ?, ?)', [companyId, v.reason, v.details, v.email, ipHash]);
export async function listReports({ status = 'open', page = 1 } = {}) {
  const st = status === 'closed' ? 'closed' : 'open';
  const total = (await one('SELECT COUNT(*) n FROM reports WHERE status = ?', [st])).n;
  const pageNo = Math.max(1, Math.min(Number(page) || 1, Math.ceil(total / PER_PAGE) || 1));
  const rows = await q(`SELECT r.id, r.reason, r.details, r.reporter_email, r.status, r.created_at, c.id company_id, c.name, c.slug, c.status company_status FROM reports r JOIN companies c ON c.id = r.company_id
                        WHERE r.status = ? ORDER BY r.created_at DESC, r.id DESC LIMIT ${PER_PAGE} OFFSET ${(pageNo - 1) * PER_PAGE}`, [st]);
  return { rows, total, status: st, page: pageNo, pages: Math.max(1, Math.ceil(total / PER_PAGE)) };
}
export const closeReport = async (adminId, id) => {
  const r = (await q("UPDATE reports SET status = 'closed' WHERE id = ? AND status = 'open'", [Number(id) || 0])).affectedRows > 0;
  if (r) await audit(adminId, 'admin_close_report', `#${Number(id)}`);
  return r;
};

export const recentAudit = (limit = 40) => q(`SELECT l.action, l.detail, l.created_at, a.email actor FROM audit_log l LEFT JOIN accounts a ON a.id = l.account_id WHERE l.action LIKE 'admin\\_%' ORDER BY l.id DESC LIMIT ${Number(limit) | 0}`);

/** Old counters are removed so the table stays small. */
export const purgeOldEvents = () => q('DELETE FROM page_events WHERE created_at < UTC_TIMESTAMP() - INTERVAL 400 DAY').catch(() => {});
