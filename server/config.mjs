import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// `--production` on the command line works like NODE_ENV=production, also on Windows (npm start, npm run start:catalog).
if (process.argv.includes('--production')) process.env.NODE_ENV = 'production';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PORT = Number(process.env.PORT) || 3100;
export const HOST = process.env.HOST || '127.0.0.1';
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const SITE_URL = (process.env.SITE_URL || 'https://maalbecho.com').replace(/\/$/, '');
export const COOKIE_SECURE = process.env.COOKIE_SECURE === '1';

let secret = process.env.SESSION_SECRET || '';
if (secret.length < 32) {
  if (process.env.NODE_ENV === 'production') {
    console.error('SESSION_SECRET must be set (32+ characters) in production. See deploy/SETUP.md.');
    process.exit(1);
  }
  secret = crypto.randomBytes(32).toString('hex');
  console.warn('! SESSION_SECRET not set: using a temporary one. Logins reset on every restart.');
}
export const SESSION_SECRET = secret;
