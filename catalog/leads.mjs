// Enquiries from buyers, simple page statistics, and the CSV file. Every query is limited to one company id
// that comes from the signed-in session (or from the live page address), never from what the browser says it is.
import { q, one } from './db.mjs';
import { cleanText, cleanMulti } from '../build/lib/sections.mjs';
import { normalizePhone, isPhone, normalizeEmail, isEmail } from './validate.mjs';

export const STATUSES = [['new', 'New'], ['contacted', 'Contacted'], ['won', 'Won']];
export const EVENT_TYPES = ['view', 'call', 'whatsapp', 'share', 'download', 'enquire'];
export const PER_PAGE = 25;

/** A buyer's form -> clean values + plain-English problems. Phone is needed so the company can call back. */
export function validateLead(b) {
  const email = normalizeEmail(b.email), phone = normalizePhone(b.phone);
  const values = { name: cleanText(b.name, 80), phone, email, message: cleanMulti(b.message, 1000), product: cleanText(b.product, 120), source: cleanSource(b.source) };
  const errors = [];
  if (values.name.length < 2) errors.push('Please enter your name.');
  if (!isPhone(phone)) errors.push('Please enter a mobile number we can call, for example 98765 43210.');
  if (email && !isEmail(email)) errors.push('That email address does not look right.');
  return { values, errors };
}
/** "utm_source" values: short, lowercase letters, numbers, dash, underscore. */
export const cleanSource = v => { const s = String(v ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40); return s || 'direct'; };

/** Saves a lead. The SAME enquiry (same phone, product and message) twice within 10 minutes counts once (double taps, page reloads).
 *  A new question from the same buyer is a new enquiry. */
export async function addLead(companyId, v, ipHash) {
  const dup = await one("SELECT id FROM leads WHERE company_id = ? AND phone = ? AND product = ? AND message = ? AND created_at > UTC_TIMESTAMP() - INTERVAL 10 MINUTE",
    [companyId, v.phone, v.product, v.message]);
  if (dup) return { id: dup.id, duplicate: true };
  const r = await q('INSERT INTO leads (company_id, name, phone, email, message, product, source, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [companyId, v.name, v.phone, v.email, v.message, v.product, v.source, ipHash]);
  return { id: r.insertId, duplicate: false };
}

export const RANGES = [['', 'All time'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']];

/** One place builds the WHERE part, so the list, the CSV and the counts always agree on what "filtered" means. */
function where(companyId, { status = '', search = '', source = '', range = '' } = {}) {
  const w = ['company_id = ?'], args = [companyId];
  if (STATUSES.some(s => s[0] === status)) { w.push('status = ?'); args.push(status); }
  if (String(source || '').trim()) { w.push('source = ?'); args.push(cleanSource(source)); }
  if (RANGES.some(r => r[0] === String(range) && r[0])) { w.push('created_at > UTC_TIMESTAMP() - INTERVAL ? DAY'); args.push(Number(range)); }
  const term = cleanText(search, 60);
  if (term) { w.push('(name LIKE ? OR phone LIKE ? OR email LIKE ? OR product LIKE ? OR message LIKE ?)'); const like = `%${term.replace(/[%_\\]/g, m => '\\' + m)}%`; args.push(like, like, like, like, like); }
  return { sql: w.join(' AND '), args };
}

export async function listLeads(companyId, { status = '', search = '', source = '', range = '', page = 1 } = {}) {
  const { sql, args } = where(companyId, { status, search, source, range });
  const total = (await one(`SELECT COUNT(*) n FROM leads WHERE ${sql}`, args)).n;
  const pageNo = Math.max(1, Math.min(Number(page) || 1, Math.ceil(total / PER_PAGE) || 1));
  const rows = await q(`SELECT id, name, phone, email, message, product, source, status, note, created_at FROM leads WHERE ${sql} ORDER BY created_at DESC, id DESC LIMIT ${PER_PAGE} OFFSET ${(pageNo - 1) * PER_PAGE}`, args);
  // the tab numbers follow the other filters (search, source, period) but not the status tab itself
  const other = where(companyId, { search, source, range });
  const counts = Object.fromEntries((await q(`SELECT status, COUNT(*) n FROM leads WHERE ${other.sql} GROUP BY status`, other.args)).map(r => [r.status, r.n]));
  return { rows, total, page: pageNo, pages: Math.max(1, Math.ceil(total / PER_PAGE)), counts };
}
/** For the CSV: the same filters, no paging. */
export const allLeads = (companyId, filters = {}, limit = 5000) => { const { sql, args } = where(companyId, filters);
  return q(`SELECT name, phone, email, product, message, source, status, note, created_at FROM leads WHERE ${sql} ORDER BY created_at DESC, id DESC LIMIT ${Number(limit) | 0}`, args); };
/** Where the enquiries came from (for the source filter), most common first. */
export const sourcesOf = async companyId => (await q('SELECT source, COUNT(*) n FROM leads WHERE company_id = ? GROUP BY source ORDER BY n DESC, source LIMIT 20', [companyId])).map(r => r.source);
/** The numbers at the top of the page. */
export async function summary(companyId) {
  const r = await one(`SELECT COUNT(*) total, COALESCE(SUM(status = 'new'), 0) new_n, COALESCE(SUM(status = 'won'), 0) won,
                       COALESCE(SUM(created_at > UTC_TIMESTAMP() - INTERVAL 7 DAY), 0) week FROM leads WHERE company_id = ?`, [companyId]);
  const total = Number(r.total), won = Number(r.won);
  return { total, new: Number(r.new_n), week: Number(r.week), won, winRate: total ? Math.round(100 * won / total) : 0 };
}
export const setNote = async (companyId, id, note) => (await q('UPDATE leads SET note = ? WHERE id = ? AND company_id = ?', [cleanMulti(note, 2000), Number(id) || 0, companyId])).affectedRows > 0;

/** "just now", "5 minutes ago", "3 hours ago", "Yesterday", "4 days ago"; older dates are shown as a date by the caller (returns '' then). */
export function ago(d, now = Date.now()) {
  const t = new Date(String(d).replace(' ', 'T') + 'Z').getTime(); if (isNaN(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60), days = Math.floor(h / 24);
  if (s < 60) return 'just now'; if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`; if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  if (days === 1) return 'Yesterday'; if (days < 14) return `${days} days ago`; return '';
}
export const newCount = async companyId => (await one("SELECT COUNT(*) n FROM leads WHERE company_id = ? AND status = 'new'", [companyId])).n;
/** New enquiries over all of one owner's companies (the badge in the left menu). */
export const newCountForAccount = async accountId => (await one("SELECT COUNT(*) n FROM leads l JOIN companies c ON c.id = l.company_id WHERE c.account_id = ? AND l.status = 'new'", [accountId])).n;
export async function setStatus(companyId, id, status) {
  if (!STATUSES.some(s => s[0] === status)) return false;
  return (await q('UPDATE leads SET status = ? WHERE id = ? AND company_id = ?', [status, Number(id) || 0, companyId])).affectedRows > 0;
}
export const deleteLead = async (companyId, id) => (await q('DELETE FROM leads WHERE id = ? AND company_id = ?', [Number(id) || 0, companyId])).affectedRows > 0;

// ---------- CSV (opens in Excel and Google Sheets) ----------
/** Cells that start with = + - @ could run as a formula in Excel, so they get a leading apostrophe. */
export function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const istTime = d => new Date(String(d).replace(' ', 'T') + 'Z').toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
export function leadsCsv(rows) {
  const head = ['Date (India time)', 'Name', 'Phone', 'Email', 'Product', 'Message', 'Source', 'Status', 'Note'];
  const lines = rows.map(r => [istTime(r.created_at), r.name, r.phone, r.email, r.product, r.message, r.source, r.status, r.note].map(csvCell).join(','));
  return '﻿' + [head.join(','), ...lines].join('\r\n') + '\r\n'; // the BOM makes Excel read names in any language correctly
}

// ---------- page statistics ----------
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|monitor|curl|wget|^node|python|axios|go-http|libwww|java\//i;
export const isBot = ua => !ua || BOT.test(ua);
// A visitor who opens the same page again the same day is counted once (kept in memory; a restart only means one extra count).
const seen = { day: '', keys: new Set() };
export function firstVisitToday(key, now = new Date()) {
  const day = new Date(now.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10); // the day in India
  if (seen.day !== day || seen.keys.size > 200000) { seen.day = day; seen.keys = new Set(); }
  if (seen.keys.has(key)) return false;
  seen.keys.add(key); return true;
}
export const recordEvent = (companyId, type, source) => EVENT_TYPES.includes(type)
  ? q('INSERT INTO page_events (company_id, type, source) VALUES (?, ?, ?)', [companyId, type, cleanSource(source)]).catch(() => {}) : Promise.resolve();

/** Counts for the last N days: views, clicks, enquiries and the sources that brought the most visits. */
export async function stats(companyId, days = 30) {
  const ev = Object.fromEntries((await q("SELECT type, COUNT(*) n FROM page_events WHERE company_id = ? AND created_at > UTC_TIMESTAMP() - INTERVAL ? DAY GROUP BY type", [companyId, days])).map(r => [r.type, r.n]));
  const leads = (await one('SELECT COUNT(*) n FROM leads WHERE company_id = ? AND created_at > UTC_TIMESTAMP() - INTERVAL ? DAY', [companyId, days])).n;
  const sources = await q("SELECT source, COUNT(*) n FROM page_events WHERE company_id = ? AND type = 'view' AND created_at > UTC_TIMESTAMP() - INTERVAL ? DAY GROUP BY source ORDER BY n DESC LIMIT 5", [companyId, days]);
  return { views: ev.view || 0, calls: ev.call || 0, whatsapp: ev.whatsapp || 0, enquireClicks: ev.enquire || 0, downloads: ev.download || 0, leads, sources };
}
