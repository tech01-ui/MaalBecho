# Maalbecho website: setup and run guide

This project is the website **maalbecho.com**. It has four parts:

| Part | What it is | Folder | Local address |
|---|---|---|---|
| Static site | Home page, privacy page, landing page `/lp/`, case studies | `index.html`, `privacy.html`, `lp/`, `case-studies/` | plain files |
| Build script | Makes the case-study pages, sitemap and images from Markdown | `build/`, `content/` | `npm run build` |
| Blog service | Public blog `/blog/` and blog admin `/admin/` (SQLite database) | `server/` | http://127.0.0.1:3100 |
| **Digital Catalog service** | Free tool: companies sign up, build a page, get enquiries (`/tools/`, `/manufacturers/`, MySQL database) | `catalog/` | http://127.0.0.1:3200 |

In production, nginx sends each address to the right service. On your computer you open each service on its own port.

> **Working on this project?** Read the rules first: [CONTRIBUTING.md](CONTRIBUTING.md) (setup in short, Git rules, code rules, checklist before a Pull Request, how going live works).

---

## 1. What you need

| Tool | Version | Why |
|---|---|---|
| Node.js | 22 or newer (`node -v`) | runs everything |
| Git | any | get the code |
| MySQL | 8.x | database of the Digital Catalog |
| Mailpit (optional) | any | catches emails on your computer |

**Laragon (Windows)** gives you MySQL and Mailpit. Start Laragon, click **Start All**, and check that MySQL (port 3306) and Mailpit (1025 / 8025) are running.

---

## 2. First-time setup

Run these in a terminal inside the project folder.

### Step 1. Get the code and install packages
```powershell
git clone https://github.com/tech01-ui/MaalBecho.git MaalBecho
cd MaalBecho
npm install
```
`npm install` also builds the image library (`sharp`) and the SQLite library. If it fails on Windows, install the "Desktop development with C++" build tools, or use Node 22 LTS.

### Step 2. Local settings for the Digital Catalog
Copy the example file and fill it in:
```powershell
copy .env.catalog.example .env.catalog
```
Open `.env.catalog` and set at least:
```
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your-mysql-password
MYSQL_DATABASE=maalbecho_tools
SESSION_SECRET=any-random-text-of-32-or-more-characters
SITE_URL=http://127.0.0.1:3200
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
MAIL_FROM=Maalbecho <no-reply@maalbecho.local>
```
- `.env.catalog` is in `.gitignore`. **Never commit it** (it holds passwords).
- With `SMTP_HOST=127.0.0.1` and `SMTP_PORT=1025`, every email goes to Mailpit. Read them at **http://localhost:8025**.
- Without `SMTP_HOST`, emails are only written to `data/outbox.log`.

### Step 3. Create the database and tables
```powershell
node --env-file=.env.catalog catalog/cli.mjs migrate
```
This creates the database `maalbecho_tools` (if missing) and all its tables. Run it again any time after you pull new code; it only adds what is missing.
The catalog server also runs new migrations by itself when it starts, so after you pull new code a **restart** is enough. (Migration 8 adds the Search and share settings: main search words, share picture, show on Google.)

Check it worked:
```powershell
node --env-file=.env.catalog catalog/cli.mjs list-accounts
```
(An empty list is correct for a new database.)

### Step 4. Blog service (optional, only if you work on the blog)
The blog uses a small SQLite file in `data/` that is created by itself.
```powershell
npm run user -- create-user you@example.com "Your Name" admin
```
This prints a temporary password. Log in at http://127.0.0.1:3100/admin/ and change it under **Account**.

---

## 3. Run it

### Digital Catalog
```powershell
npm run dev:catalog
```
Open **http://127.0.0.1:3200/tools/**

| Address | What you see |
|---|---|
| `/tools/` | Free tools hub |
| `/tools/digital-catalog/` | Digital Catalog page |
| `/tools/signup` | Sign up |
| `/tools/app` | My page (dashboard) |
| `/tools/editor` | Page editor |
| `/tools/leads` | Enquiries |
| `/tools/profile` | Profile: name, phone, email, password |
| `/tools/share` | Share links and QR code |
| `/tools/help` | Help guide in simple English (public; admins also see a team section). Text lives in `catalog/guide.mjs` |
| `/tools/admin` | Admin panel (admins only) |
| `/manufacturers/<company>/` | A company's public page |

**Try the whole flow**
1. Open `/tools/signup` and create an account.
2. Open **http://localhost:8025** (Mailpit) and click the "Confirm your email" link.
3. Do the quick setup (it opens by itself after sign up), then press **Put online** in the editor.
4. Open the public page, send an enquiry, and see it in `/tools/leads`.

**Make yourself an admin**
```powershell
node --env-file=.env.catalog catalog/cli.mjs make-admin you@example.com
```
Then log out and in again. A **Maalbecho team** group (Companies, All enquiries, Reports) appears in the left menu.

### Blog service
```powershell
npm run start:dev
```
Open http://127.0.0.1:3100/blog/ and http://127.0.0.1:3100/admin/

### Static pages and build
The home page, privacy page and `/lp/` are plain files. Open them with any static server (for example the Laragon web server pointing to this folder, or `npx serve .`).

Rebuild the case-study pages, sitemap and images:
```powershell
npm run build
```
Edit case studies in `content/case-studies/*.md`.

---

## 4. Tests
```powershell
npm test
```
This runs about 160 fast tests (no database needed). The database tests (about 70) are skipped.

To run **all** tests, including the Digital Catalog tests that use MySQL:
```powershell
$env:CATALOG_DB_TESTS = "1"
$env:MYSQL_PASSWORD = "your-mysql-password"
npm test
```
These tests use their own database `maalbecho_tools_test`. **It is deleted and created again on every run.** Your real `maalbecho_tools` data is not touched.

---

## 5. Folder map

```
index.html, privacy.html, lp/      Static pages
assets/                            CSS, JS, images of the static site
build/                             Build script and page templates
content/case-studies/              Case studies in Markdown
server/                            Blog service (Express + SQLite) and blog admin
catalog/                           Digital Catalog service (Express + MySQL)
  index.mjs                        All web addresses (routes)
  db.mjs                           Database tables (migrations 1 to 8)
  auth.mjs, security.mjs           Accounts, sessions, passwords, tokens
  sections.mjs                     What a company page is made of
  render.mjs, publicpage.mjs       Draws the page, search and share tags
  leads.mjs, brochure.mjs, og.mjs  Enquiries, PDF brochure, share picture
  admin.mjs                        Admin panel actions
  views.mjs, shell.mjs             Screens of the tool and the frame around them (left menu, header, user icon)
  color.mjs, avatar.mjs            Brand colour helpers, initials for the user icon
  public/                          CSS and JS of the tool and of company pages
  test/                            Tests
deploy/                            Server setup files (nginx, systemd, guides)
docs/                              Project documents (plan PDF)
data/                              Local databases and uploads (not in git)
```

---

## 6. Useful commands

| Command | What it does |
|---|---|
| `npm run dev:catalog` | Run the Digital Catalog (uses `.env.catalog`) |
| `npm run start:dev` | Run the blog service |
| `npm run build` | Build case studies, sitemap, images |
| `npm test` | Run the tests |
| `node --env-file=.env.catalog catalog/cli.mjs migrate` | Create or update the database tables |
| `node --env-file=.env.catalog catalog/cli.mjs make-admin <email>` | Give an account admin rights |
| `node --env-file=.env.catalog catalog/cli.mjs list-accounts` | List accounts |
| `npm run user -- list-users` | List blog admin users |

---

## 7. Problems and fixes

| Problem | Fix |
|---|---|
| `ECONNREFUSED 127.0.0.1:3306` | MySQL is not running. Start it in Laragon. |
| `Access denied for user 'root'` | `MYSQL_PASSWORD` in `.env.catalog` is wrong. |
| `Unknown database` | Run the `migrate` command in step 3. |
| No emails arrive | Start Mailpit and check `SMTP_HOST` and `SMTP_PORT` in `.env.catalog`. Look in http://localhost:8025. |
| "Logins reset on every restart" warning | `SESSION_SECRET` is missing or shorter than 32 characters. |
| "Address already in use" | Another program uses port 3200 (or 3100). Close it, or set `CATALOG_PORT` / `PORT`. |
| Styles or images missing on a tool page | Open the page through the service address (`127.0.0.1:3200`), not as a file. |
| The brochure form is missing on a company page | The brochure is made only when all text is in Latin letters, there is at least one product, and it is switched on in the contact section. |

---

## 8. Going live

Pushing to the `main` branch starts GitHub Actions (`.github/workflows/deploy.yml`): it runs the tests, builds the site, and updates the server.

Before the first launch, follow these guides **once** on the server:
1. `deploy/SETUP.md` for the blog service.
2. `deploy/SETUP-CATALOG.md` for the Digital Catalog: MySQL, settings file, service, nginx and the first admin.

Important for production:
- Use a **separate MySQL user and a long password** (not `root`).
- Set a real email service (`SMTP_*`). Without it nobody gets confirmation or enquiry emails.
- Set `SESSION_SECRET` to a long random text and keep it secret.

More about the Digital Catalog plan: `docs/Maalbecho-Digital-Catalog-Plan.pdf`.
