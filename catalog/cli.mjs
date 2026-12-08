#!/usr/bin/env node
// Server admin tool for the Digital Catalog.  Usage (from the project folder):
//   node catalog/cli.mjs migrate                 create or update the database tables
//   node catalog/cli.mjs make-admin <email>      let this account use the admin panel
//   node catalog/cli.mjs list-accounts
import { connect, migrate, q } from './db.mjs';

const [cmd, ...args] = process.argv.slice(2);
await connect();
try {
  switch (cmd) {
    case 'migrate': await migrate(); console.log('Database is up to date.'); break;
    case 'make-admin': {
      const r = await q("UPDATE accounts SET role = 'admin' WHERE email = ?", [String(args[0] || '').toLowerCase()]);
      console.log(r.affectedRows ? `${args[0]} is now an admin.` : 'No account with that email.');
      break;
    }
    case 'list-accounts':
      for (const a of await q('SELECT a.id, a.email, a.role, a.status, c.slug, c.status cs FROM accounts a LEFT JOIN companies c ON c.account_id = a.id ORDER BY a.id'))
        console.log(`${a.id}\t${a.email}\t${a.role}\t${a.status}\t${a.slug || '-'} (${a.cs || '-'})`);
      break;
    default: console.log('Commands: migrate, make-admin <email>, list-accounts'); process.exitCode = cmd ? 1 : 0;
  }
} finally { process.exit(process.exitCode || 0); }
