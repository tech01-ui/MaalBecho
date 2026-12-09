// Settings for the Digital Catalog service. Everything comes from environment variables (see deploy/SETUP-CATALOG.md).
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// `--production` on the command line works like NODE_ENV=production, also on Windows (npm start, npm run start:catalog).
if (process.argv.includes('--production')) process.env.NODE_ENV = 'production';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PORT = Number(process.env.CATALOG_PORT) || 3200;
export const HOST = process.env.HOST || '127.0.0.1';
export const SITE_URL = (process.env.SITE_URL || 'https://maalbecho.com').replace(/\/$/, '');
export const PRODUCTION = process.env.NODE_ENV === 'production';
export const COOKIE_SECURE = process.env.COOKIE_SECURE === '1';
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads', 'tools');

export const MYSQL = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'maalbecho_tools',
};
// MySQL 8 logs in with caching_sha2_password. After MySQL restarts, the first login needs the server's public key.
// When MySQL runs on this same machine (local work, and our server), fetching that key is safe: it never crosses a network.
// For a MySQL on another machine, use TLS instead (or set MYSQL_ALLOW_PUBLIC_KEY=1 if you accept the risk).
if (['127.0.0.1', 'localhost', '::1'].includes(MYSQL.host) || process.env.MYSQL_ALLOW_PUBLIC_KEY === '1') MYSQL.allowPublicKeyRetrieval = true;

// Email. Without a host the emails are only written to the console and data/outbox.log (fine for local work).
// Both naming styles work: SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_ENCRYPTION, or MAIL_HOST / MAIL_PORT / MAIL_USERNAME / MAIL_PASSWORD / MAIL_ENCRYPTION.
const env = (...names) => names.map(n => process.env[n]).find(v => v !== undefined && v !== '') ?? '';
const encryption = String(env('SMTP_ENCRYPTION', 'MAIL_ENCRYPTION')).toLowerCase();
const mailPort = Number(env('SMTP_PORT', 'MAIL_PORT')) || 587;
export const MAIL = {
  host: env('SMTP_HOST', 'MAIL_HOST'),
  port: mailPort,
  secure: process.env.SMTP_SECURE === '1' || encryption === 'ssl' || encryption === 'smtps' || mailPort === 465, // the whole connection is encrypted (port 465)
  requireTls: encryption === 'tls' || encryption === 'starttls',                                                 // start plain, then upgrade (port 587); never send without it
  user: env('SMTP_USER', 'MAIL_USERNAME'),
  pass: env('SMTP_PASS', 'MAIL_PASSWORD'),
  from: env('MAIL_FROM') || 'Maalbecho <no-reply@maalbecho.com>',
};

// Optional: Maalbecho gets a copy of every enquiry (blind copy), for follow-up and quality checks.
export const LEADS_BCC = process.env.LEADS_BCC || '';
// Where "Report this page" messages are also emailed, and the address shown to companies for help. Empty = only the admin panel.
export const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || '';

let secret = process.env.SESSION_SECRET || '';
if (secret.length < 32) {
  if (PRODUCTION) { console.error('SESSION_SECRET must be set (32+ characters) in production. See deploy/SETUP-CATALOG.md.'); process.exit(1); }
  secret = crypto.randomBytes(32).toString('hex');
  console.warn('! SESSION_SECRET not set: using a temporary one. Logins reset on every restart.');
}
export const SESSION_SECRET = secret;
