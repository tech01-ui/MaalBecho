#!/usr/bin/env node
// Digital Catalog server tool. Usage (from the project folder, as the same Linux user as the service):
//   node catalog/cli.mjs create-staff <email> "<Full name>"     Maalbecho team member (admin panel)
//   node catalog/cli.mjs reset-password <email>
//   node catalog/cli.mjs list-staff
//   node catalog/cli.mjs verify-email <email>                  mark an email as confirmed (support cases)
//   node catalog/cli.mjs send-mail                             send waiting emails now
import crypto from 'node:crypto';
import { accounts } from './db.mjs';
import { hashPassword } from './auth.mjs';
import { flush } from './mail.mjs';
import { cleanEmail } from './lib/sections.mjs';

const [cmd, ...args] = process.argv.slice(2);
const pw = () => crypto.randomBytes(12).toString('base64url');

switch (cmd) {
  case 'create-staff': {
    const [email, name] = args;
    if (!cleanEmail(email) || !name) { console.error('Usage: create-staff <email> "<Full name>"'); process.exit(1); }
    if (accounts.byEmail(email)) { console.error('That email already has an account.'); process.exit(1); }
    const p = pw();
    accounts.create({ email: cleanEmail(email), name, passwordHash: hashPassword(p), role: 'staff', verified: true });
    console.log(`Created staff ${email}\nTemporary password: ${p}\nLog in at /tools/catalog/login and change it under Settings.`);
    break;
  }
  case 'reset-password': {
    const a = accounts.byEmail(args[0]);
    if (!a) { console.error('No such account.'); process.exit(1); }
    const p = pw(); accounts.setPassword(a.id, hashPassword(p));
    console.log(`New temporary password for ${a.email}: ${p}`);
    break;
  }
  case 'list-staff':
    for (const a of accounts.staff()) console.log(`${a.id}\t${a.email}\t${a.name}\t${a.active ? 'active' : 'disabled'}`);
    break;
  case 'verify-email': {
    const a = accounts.byEmail(args[0]);
    if (!a) { console.error('No such account.'); process.exit(1); }
    accounts.setVerified(a.id); console.log(`Marked ${a.email} as confirmed.`);
    break;
  }
  case 'send-mail':
    await flush(); console.log('Done.');
    break;
  default:
    console.log('Commands: create-staff, reset-password, list-staff, verify-email, send-mail');
    process.exit(cmd ? 1 : 0);
}
