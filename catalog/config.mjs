// Digital Catalog service settings. Everything comes from the environment (see deploy/SETUP.md, "Digital Catalog").
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PROD = process.env.NODE_ENV === 'production';
export const TEST = process.env.CATALOG_TEST === '1';
export const PORT = Number(process.env.CATALOG_PORT) || 3200;
export const HOST = process.env.CATALOG_HOST || '127.0.0.1';
export const DATA_DIR = path.resolve(process.env.CATALOG_DATA_DIR || process.env.DATA_DIR || path.join(ROOT, 'data'));
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');          // shared with the blog; catalog files live in uploads/c/<companyId>/
export const CACHE_DIR = path.join(DATA_DIR, 'catalog-cache');     // generated share images
export const SITE_URL = (process.env.SITE_URL || 'https://maalbecho.com').replace(/\/$/, '');
export const COOKIE_SECURE = process.env.COOKIE_SECURE === '1';

// Email. SMTP_URL like smtps://user:pass@smtp.provider.com:465. Without it, emails are printed to the log (development).
export const SMTP_URL = process.env.SMTP_URL || '';
export const MAIL_FROM = process.env.MAIL_FROM || 'Maalbecho <no-reply@maalbecho.com>';
export const SUPPORT_EMAIL = process.env.CATALOG_SUPPORT_EMAIL || 'support@maalbecho.com';
export const LEADS_COPY_TO = process.env.CATALOG_LEADS_COPY_TO || ''; // optional: Maalbecho gets a copy of every lead
export const GTM_ID = /^GTM-[A-Z0-9]{4,12}$/.test(process.env.CATALOG_GTM || '') ? process.env.CATALOG_GTM : ''; // optional, off by default

// Forms must be open at least this long before they can be sent (simple bot check).
export const FORM_MIN_MS = TEST ? 0 : 2500;

let secret = process.env.CATALOG_SESSION_SECRET || process.env.SESSION_SECRET || '';
if (secret.length < 32) {
  if (PROD) {
    console.error('CATALOG_SESSION_SECRET must be set (32+ characters) in production. See deploy/SETUP.md.');
    process.exit(1);
  }
  secret = crypto.randomBytes(32).toString('hex');
  if (!TEST) console.warn('! CATALOG_SESSION_SECRET not set: using a temporary one. Logins reset on every restart.');
}
export const SESSION_SECRET = secret;

export const BASE = '/tools/catalog';      // app, login, admin
export const PUBLIC_BASE = '/manufacturers'; // company pages
