# Blog panel: one-time server setup

Do these steps **before the first push to `main`**. That push removes the old static `blog/` pages, so the service should be ready to take over.
Everything runs on the same VPS as the website. Blog posts and images live in `/var/www/maalbecho/data/` (not in git, so deploys never touch them).

Replace `deploy` below with the Linux user GitHub Actions logs in as (the `VPS_USER` secret).

## 1. Install Node 22 and build tools
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs build-essential python3 sqlite3
node -v        # should print v22.x
```

## 2. Create the data folder
```bash
sudo mkdir -p /var/www/maalbecho/data/uploads
sudo chown -R deploy:deploy /var/www/maalbecho/data
sudo chmod 751 /var/www/maalbecho/data   # others may pass through (to reach uploads/) but not list it
sudo chmod o+x /var/www/maalbecho          # lets nginx reach data/uploads
sudo chmod -R o+rX /var/www/maalbecho/data/uploads
```

## 3. Get the code on the server and install packages
```bash
cd /var/www/maalbecho
git fetch origin main && git checkout main && git pull   # or just run the first deploy later
sudo -u deploy npm ci --omit=dev
```
Run npm as `deploy`, not root: a root-owned `node_modules` makes the Action's `npm ci` fail.
(If the code is not on the server yet, do this step after the first push; the GitHub Action also runs `npm ci --omit=dev`.)

## 4. Settings file (secrets stay on the server, never in git)
```bash
SECRET=$(openssl rand -hex 32)
sudo tee /etc/maalbecho-blog.env >/dev/null <<EOF
NODE_ENV=production
PORT=3100
HOST=127.0.0.1
DATA_DIR=/var/www/maalbecho/data
SITE_URL=https://maalbecho.com
COOKIE_SECURE=1
SESSION_SECRET=$SECRET
EOF
sudo chmod 640 /etc/maalbecho-blog.env
sudo chown root:deploy /etc/maalbecho-blog.env
```

## 5. systemd service
```bash
sudo cp /var/www/maalbecho/deploy/maalbecho-blog.service /etc/systemd/system/
sudo sed -i 's/^User=deploy/User=YOUR_LINUX_USER/' /etc/systemd/system/maalbecho-blog.service   # only if your user is not "deploy"
sudo systemctl daemon-reload
sudo systemctl enable --now maalbecho-blog
sudo systemctl status maalbecho-blog      # should say "active (running)"
curl -I http://127.0.0.1:3100/blog/       # should say 200
```
Logs: `journalctl -u maalbecho-blog -f`

## 6. Let GitHub Actions restart the service after each deploy
```bash
echo 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart maalbecho-blog' | sudo tee /etc/sudoers.d/maalbecho-blog
sudo chmod 440 /etc/sudoers.d/maalbecho-blog
sudo visudo -c
```

## 7. nginx
Open the maalbecho.com server block (`sudo nano /etc/nginx/sites-enabled/<your-site>`) and paste the `location` blocks from `deploy/nginx-blog.conf` inside it, then:
```bash
sudo nginx -t && sudo systemctl reload nginx
```

## 8. Create the logins
```bash
cd /var/www/maalbecho
sudo -u deploy node server/cli.mjs create-user you@yourcompany.com "Your Name" admin
sudo -u deploy node server/cli.mjs create-user writer@yourcompany.com "Writer Name" writer
```
Always run `cli.mjs` as `deploy`. If you run it as root, SQLite can leave root-owned `blog.sqlite-wal`/`-shm` files, and then the service can no longer save posts.
Each command prints a temporary password. Open `https://maalbecho.com/admin/`, log in, then change it under **Account**.
Forgot a password: `sudo -u deploy node server/cli.mjs reset-password <email>`. Other commands: `list-users`.
Admins can also add and disable people in the panel (**Users**).

## 9. Nightly backup
```bash
sudo -u deploy mkdir -p /var/www/maalbecho/data/backups
( crontab -l -u deploy 2>/dev/null; echo '30 2 * * * sqlite3 /var/www/maalbecho/data/blog.sqlite ".backup /var/www/maalbecho/data/backups/blog-$(date +\%a).sqlite"' ) | sudo crontab -u deploy -
```
This keeps the last 7 days (Mon…Sun are overwritten weekly). Images are plain files in `data/uploads/`; copy `data/` off the server now and then (or use **Users → Download backup** in the panel).

## 10. First push and checks
1. Merge/push to `main`. Watch the GitHub Action: the last step should show `Deployed commit: …` without "not set up yet" messages.
2. Open `https://maalbecho.com/blog/` (the sample post appears), `https://maalbecho.com/sitemap.xml`, and `https://maalbecho.com/admin/`.
3. In the panel create a test post, publish it, view it at `/blog/<url-ending>/`, then delete it.
4. Search Console: submit `https://maalbecho.com/sitemap.xml`.

## Day to day
- New post: **admin → New post**, write, **Publish**. It appears on `/blog/` and in the sitemap immediately.
- Code changes: push to `main`; the Action pulls, installs, and restarts the service. Blog data is untouched.
- Something wrong: `journalctl -u maalbecho-blog -n 50`. If the service is down, `/blog/` and `/admin/` show a 502 but the rest of the site keeps working.

---

# Digital Catalog (`/tools/` and `/manufacturers/`)

The Digital Catalog is a second Node service (`catalog/`, port 3200) with its own MySQL database. Set it up with **[SETUP-CATALOG.md](SETUP-CATALOG.md)**. Do the blog steps above first.
