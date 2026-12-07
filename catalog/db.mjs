// MySQL access: one connection pool, plain SQL, small versioned migrations (table schema_migrations).
import mysql from 'mysql2/promise';
import { MYSQL } from './config.mjs';

export let pool = null;

const T = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

// Add new migrations at the END of the list. Never edit one that has already run.
export const MIGRATIONS = [
  // 1: accounts, companies, pages, sessions, email tokens
  `CREATE TABLE accounts (
     id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
     name VARCHAR(80) NOT NULL,
     email VARCHAR(190) NOT NULL,
     phone VARCHAR(20) NOT NULL,
     password_hash VARCHAR(255) NOT NULL,
     role ENUM('owner','admin') NOT NULL DEFAULT 'owner',
     status ENUM('active','blocked') NOT NULL DEFAULT 'active',
     email_verified_at DATETIME NULL,
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uq_accounts_email (email)
   ) ${T};
   CREATE TABLE companies (
     id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
     account_id BIGINT UNSIGNED NOT NULL,
     name VARCHAR(80) NOT NULL,
     slug VARCHAR(80) NOT NULL,
     category VARCHAR(60) NOT NULL DEFAULT '',
     city VARCHAR(60) NOT NULL DEFAULT '',
     state VARCHAR(60) NOT NULL DEFAULT '',
     logo_path VARCHAR(200) NOT NULL DEFAULT '',
     status ENUM('draft','live','stopped') NOT NULL DEFAULT 'draft',
     stop_reason VARCHAR(300) NOT NULL DEFAULT '',
     published_at DATETIME NULL,
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uq_companies_slug (slug),
     UNIQUE KEY uq_companies_account (account_id),
     CONSTRAINT fk_companies_account FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
   ) ${T};
   CREATE TABLE pages (
     company_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
     template VARCHAR(20) NOT NULL DEFAULT 'clean',
     lang VARCHAR(10) NOT NULL DEFAULT 'en',
     theme_json TEXT NOT NULL,
     sections_json MEDIUMTEXT NOT NULL,
     published_json MEDIUMTEXT NULL,
     seo_title VARCHAR(70) NOT NULL DEFAULT '',
     seo_description VARCHAR(200) NOT NULL DEFAULT '',
     updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     CONSTRAINT fk_pages_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
   ) ${T};
   CREATE TABLE slug_redirects (
     old_slug VARCHAR(80) NOT NULL PRIMARY KEY,
     company_id BIGINT UNSIGNED NOT NULL,
     CONSTRAINT fk_redirects_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
   ) ${T};
   CREATE TABLE sessions (
     token_hash CHAR(64) NOT NULL PRIMARY KEY,
     account_id BIGINT UNSIGNED NOT NULL,
     expires_at BIGINT NOT NULL,
     KEY ix_sessions_account (account_id),
     CONSTRAINT fk_sessions_account FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
   ) ${T};
   CREATE TABLE email_tokens (
     token_hash CHAR(64) NOT NULL PRIMARY KEY,
     account_id BIGINT UNSIGNED NOT NULL,
     purpose ENUM('verify','reset') NOT NULL,
     expires_at BIGINT NOT NULL,
     used_at DATETIME NULL,
     CONSTRAINT fk_tokens_account FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
   ) ${T};`,
  // 2: leads, simple stats, audit log
  `CREATE TABLE leads (
     id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
     company_id BIGINT UNSIGNED NOT NULL,
     name VARCHAR(80) NOT NULL,
     phone VARCHAR(20) NOT NULL DEFAULT '',
     email VARCHAR(190) NOT NULL DEFAULT '',
     message VARCHAR(1000) NOT NULL DEFAULT '',
     product VARCHAR(120) NOT NULL DEFAULT '',
     source VARCHAR(60) NOT NULL DEFAULT '',
     ip_hash CHAR(16) NOT NULL DEFAULT '',
     status ENUM('new','contacted','won') NOT NULL DEFAULT 'new',
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     KEY ix_leads_company (company_id, created_at),
     CONSTRAINT fk_leads_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
   ) ${T};
   CREATE TABLE page_events (
     id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
     company_id BIGINT UNSIGNED NOT NULL,
     type ENUM('view','call','whatsapp','share','download') NOT NULL,
     source VARCHAR(60) NOT NULL DEFAULT '',
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     KEY ix_events_company (company_id, created_at),
     CONSTRAINT fk_events_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
   ) ${T};
   CREATE TABLE audit_log (
     id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
     account_id BIGINT UNSIGNED NULL,
     action VARCHAR(60) NOT NULL,
     detail VARCHAR(300) NOT NULL DEFAULT '',
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     KEY ix_audit_created (created_at)
   ) ${T};`,
  // 3: company details of the page draft (name, contacts, logo, social links)
  `ALTER TABLE pages ADD COLUMN profile_json TEXT NULL AFTER sections_json;`,
  // 4: when the live copy was last deployed (used for the sitemap and "last updated")
  `ALTER TABLE pages ADD COLUMN deployed_at DATETIME NULL AFTER published_json;`,
  // 5: a click on an Enquire button is counted too; leads are listed by status
  `ALTER TABLE page_events MODIFY type ENUM('view','call','whatsapp','share','download','enquire') NOT NULL;
   ALTER TABLE leads ADD KEY ix_leads_status (company_id, status, created_at);`,
  // 6: "Report this page" messages from visitors, handled in the admin panel
  `CREATE TABLE reports (
     id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
     company_id BIGINT UNSIGNED NOT NULL,
     reason VARCHAR(60) NOT NULL,
     details VARCHAR(1000) NOT NULL DEFAULT '',
     reporter_email VARCHAR(190) NOT NULL DEFAULT '',
     ip_hash CHAR(16) NOT NULL DEFAULT '',
     status ENUM('open','closed') NOT NULL DEFAULT 'open',
     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
     KEY ix_reports_status (status, created_at),
     CONSTRAINT fk_reports_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
   ) ${T};`,
  // 7: the company's private note on an enquiry (what was said on the phone, what to do next)
  `ALTER TABLE leads ADD COLUMN note VARCHAR(2000) NOT NULL DEFAULT '' AFTER status;`,
  // 8: more Search and share settings (main search words, share picture, show on Google...)
  `ALTER TABLE pages ADD COLUMN seo_json TEXT NULL AFTER seo_description;`,
  // 9: log in with the mobile number too
  `ALTER TABLE accounts ADD KEY ix_accounts_phone (phone);`,
];

export async function connect({ createDatabase = true } = {}) {
  if (pool) return pool;
  const { database, ...conn } = MYSQL;
  if (createDatabase) {
    // Needs the CREATE privilege. If the database already exists and the user cannot create, this is simply skipped.
    try {
      const c = await mysql.createConnection(conn);
      await c.query(`CREATE DATABASE IF NOT EXISTS \`${database.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
      await c.end();
    } catch (e) { if (e.code === 'ECONNREFUSED') throw e; }
  }
  pool = mysql.createPool({ ...conn, database, connectionLimit: 10, charset: 'utf8mb4', dateStrings: true, multipleStatements: true, timezone: 'Z' });
  pool.on('connection', c => c.query("SET time_zone = '+00:00'")); // every stored time is UTC, whatever the server's own clock setting
  return pool;
}

export async function migrate() {
  await connect();
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (version INT PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  const [rows] = await pool.query('SELECT MAX(version) v FROM schema_migrations');
  const current = rows[0].v || 0;
  for (let v = current; v < MIGRATIONS.length; v++) {
    await pool.query(MIGRATIONS[v]);
    await pool.query('INSERT INTO schema_migrations (version) VALUES (?)', [v + 1]);
    console.log(`Database migration ${v + 1} applied.`);
  }
}

// Small helpers. Always pass values as parameters (?), never build SQL from user input.
export const q = async (sql, params = []) => (await pool.execute(sql, params))[0];
export const one = async (sql, params = []) => (await q(sql, params))[0] || null;
export async function tx(fn) {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const run = async (sql, params = []) => (await c.execute(sql, params))[0];
    const out = await fn(run);
    await c.commit();
    return out;
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}
export const audit = (accountId, action, detail = '') =>
  q('INSERT INTO audit_log (account_id, action, detail) VALUES (?, ?, ?)', [accountId ?? null, action, String(detail).slice(0, 300)]).catch(() => {});
