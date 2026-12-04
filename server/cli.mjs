#!/usr/bin/env node
// Server admin tool.  Usage (from the project folder):
//   node server/cli.mjs create-user <email> "<Full name>" [admin|writer]
//   node server/cli.mjs reset-password <email>
//   node server/cli.mjs list-users
//   node server/cli.mjs import-md <folder>
import crypto from 'node:crypto';
import { users } from './db.mjs';
import { hashPassword } from './auth.mjs';
import { importMarkdownDir } from './seed.mjs';

const [cmd, ...args] = process.argv.slice(2);
const pw = () => crypto.randomBytes(12).toString('base64url');

switch (cmd) {
  case 'create-user': {
    const [email, name, role = 'admin'] = args;
    if (!email || !name || !['admin', 'writer'].includes(role)) { console.error('Usage: create-user <email> "<Full name>" [admin|writer]'); process.exit(1); }
    if (users.byEmail(email)) { console.error('That email already exists.'); process.exit(1); }
    const p = pw();
    users.create({ email: email.toLowerCase(), name, role, passwordHash: hashPassword(p) });
    console.log(`Created ${role} ${email}\nTemporary password: ${p}\nLog in at /admin/ and change it under Account.`);
    break;
  }
  case 'reset-password': {
    const u = users.byEmail(args[0]);
    if (!u) { console.error('No such user.'); process.exit(1); }
    const p = pw(); users.setPassword(u.id, hashPassword(p));
    console.log(`New temporary password for ${u.email}: ${p}`);
    break;
  }
  case 'list-users':
    for (const u of users.all()) console.log(`${u.id}\t${u.email}\t${u.name}\t${u.role}\t${u.active ? 'active' : 'disabled'}`);
    break;
  case 'import-md':
    console.log(`Imported ${importMarkdownDir(args[0] || 'content/blog')} post(s).`);
    break;
  default:
    console.log('Commands: create-user, reset-password, list-users, import-md');
    process.exit(cmd ? 1 : 0);
}
