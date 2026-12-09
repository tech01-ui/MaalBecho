# Rules for working on this project

Read this before you change anything. It tells you how to get the project, run it, and send your work so it goes live safely.
The full setup details are in [README.md](README.md). This page is the short version plus the rules.

---

## 1. First time on a new computer (about 20 minutes)

| # | Do this | Command |
|---|---|---|
| 1 | Install **Node.js 22**, **Git** and **Laragon** (gives MySQL 8 and Mailpit). In Laragon press **Start All**. | `node -v` should say v22 or newer |
| 2 | Get the code | `git clone https://github.com/tech01-ui/MaalBecho.git` then `cd MaalBecho` |
| 3 | Install packages | `npm install` |
| 4 | Make your own settings file | `copy .env.catalog.example .env.catalog` |
| 5 | Open `.env.catalog` and set `MYSQL_PASSWORD` (your Laragon MySQL password, often empty) and a `SESSION_SECRET` of 32 or more random letters | |
| 6 | Create the database tables | `node --env-file=.env.catalog catalog/cli.mjs migrate` |
| 7 | Start the Digital Catalog | `npm run dev:catalog` then open http://127.0.0.1:3200/tools/ |
| 8 | Check emails (confirm links, enquiries) | http://localhost:8025 (Mailpit) |
| 9 | Make yourself an admin (after you sign up on the site) | `node --env-file=.env.catalog catalog/cli.mjs make-admin you@example.com` |

Other parts:

| Part | Command | Address |
|---|---|---|
| Blog and blog admin | `npm run start:dev` | http://127.0.0.1:3100/blog/ |
| Static pages (home, privacy, `/lp/`) | open with the Laragon web server, or `npx serve .` | |
| Rebuild case studies and sitemap | `npm run build` | |

Something does not work? See **Problems and fixes** in [README.md](README.md#7-problems-and-fixes).

---

## 2. Every day

```powershell
git checkout main
git pull                      # get the newest code
npm install                   # only needed when package.json changed
git checkout -b yourname/short-task-name
npm run dev:catalog           # the server also adds new database tables by itself when it starts
```

When you are done:

```powershell
npm test                      # must pass
git add <the files you changed>
git commit -m "Say in one line what you changed"
git push -u origin yourname/short-task-name
```

Then open a **Pull Request** to `main` on GitHub. Someone else looks at it and merges it.

---

## 3. Git rules

1. **Never push straight to `main`.** A push to `main` goes **live on maalbecho.com at once** (GitHub Actions builds and deploys it). Always use a branch and a Pull Request.
2. **One task = one branch = one Pull Request.** Name it `yourname/what-it-does`, for example `anish/seo-tab`.
3. **Pull before you start**, and again before you open the Pull Request (`git pull origin main`), so you work on the newest code.
4. **Never commit secrets.** These must never be in git: `.env.catalog`, any password, API key, SMTP password or `SESSION_SECRET`. `.gitignore` already blocks `.env.catalog`, `data/` and `node_modules/`. Do not force-add them.
5. **Build pages must match the code.** Some pages are made by `npm run build` from `build/templates.mjs` and `content/`: `case-studies/**/index.html`, `404.html`, `50x.html`, `assets/generated/`, `sitemap.xml`, `sitemap-pages.json` (and the asset version in `index.html` / `privacy.html`).
   If you change the header, footer, styles (`assets/css`), templates or a case study, **run `npm run build` and commit those pages together with your change**. Otherwise the pages on your computer (and in the Pull Request) still show the old design. GitHub also runs the build on every deploy, so nothing breaks if you forget, but it confuses anyone who opens the files locally.
6. **Use `git add <file>`, not `git add .`**, so nothing extra (logs, test files, settings) slips in.
7. **Write a clear commit message** in one line: what changed and why. Example: `Editor: keep unsaved changes when the login ends`.
8. **Never use `git push --force` on `main`**, and never rewrite history that others already have.

---

## 4. Code rules

**Every change**
- **Tests must pass:** `npm test`. If you touched the Digital Catalog, also run the database tests (section 5).
- **Add a test for every bug you fix and every new feature** (`catalog/test/`, `server/test/`).
- **Check on a phone size** (390 px wide) and a computer (1280 px). No sideways scrolling.

**Database (catalog/db.mjs)**
- **Never change a migration that already exists.** Add a new one at the end of the list. The server runs new ones by itself when it starts.
- Every query uses `?` placeholders. Never put user text inside SQL.
- Every query about a company uses the company id from the login session, never an id sent by the browser.

**Safety**
- **Escape everything a user types** before it goes into HTML (`esc()`). Company pages are built from data, never from raw HTML.
- **No inline scripts** (`<script>…</script>` or `onclick=`) in pages. The browser blocks them (Content-Security-Policy). Put JavaScript in `catalog/public/*.js`.
- Forms that change something need the CSRF token (`csrfField`) or a signed form token (`_ft`).

**Text people read**
- **Simple English**, short sentences. Our users are busy company owners, often on a phone.
- Use the words the tool already uses: **Deploy**, **Take offline**, **Enquiries**, **Company details**.
- If you change a screen or a step, update the help guide too (`catalog/guide.mjs`, shown at `/tools/help`).

---

## 5. Tests

| What | Command |
|---|---|
| Fast tests (no database) | `npm test` |
| All tests with MySQL (PowerShell) | `$env:CATALOG_DB_TESTS = "1"; $env:MYSQL_PASSWORD = "your-mysql-password"; npm test` |

The database tests use their own database `maalbecho_tools_test`. **It is deleted and made again on every run.** Your normal data in `maalbecho_tools` is not touched. Never point the tests at the live database.

---

## 6. Before you open a Pull Request: checklist

- [ ] `git pull origin main` done, no conflicts
- [ ] `npm test` passes (and the database tests, if you changed `catalog/`)
- [ ] `npm run build` works, and the pages it changed are in the commit
- [ ] Checked in the browser on phone size and computer size
- [ ] No secrets and no `data/` in the commit (`git status` before `git commit`)
- [ ] Help guide and README updated if a screen, a step or a command changed
- [ ] New database change = a **new** migration at the end

---

## 7. Going live

- Merging a Pull Request into `main` **is** the deploy. GitHub Actions tests, builds, updates the server and restarts the blog and catalog services. A new database migration runs by itself when the catalog restarts.
- Something broke after a deploy? Do not fix it on the server. Revert the Pull Request on GitHub (it makes a new Pull Request that undoes it) and merge that. Then fix it on a branch.
- The server is set up once, by the person who has access to it: [deploy/SETUP.md](deploy/SETUP.md) (blog) and [deploy/SETUP-CATALOG.md](deploy/SETUP-CATALOG.md) (Digital Catalog). Passwords live only in `/etc/maalbecho-catalog.env` on the server.
- **Never** change files directly on the server. The next deploy throws those changes away (`git reset --hard`).
