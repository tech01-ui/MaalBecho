# Digital Catalog: one-time server setup

The Digital Catalog is a separate Node service (port 3200) with its own MySQL database. The blog service is not touched.
Do these steps before the first deploy that contains the `catalog/` folder. Replace `deploy` with the Linux user GitHub Actions logs in as.

**Order matters:** the nginx rule that hides the code folders (`catalog`, `server`, `data`… in `deploy/nginx-blog.conf`) must be live on the server **before** the catalog code is merged to `main`. Without it, `https://maalbecho.com/catalog/config.mjs` would show source code. Check: `curl -I https://maalbecho.com/catalog/config.mjs` must say 404.

**Fonts:** `sudo apt-get install -y fonts-noto-core` so share pictures and brochures can draw more letters.

**Email:** add your email provider's SPF and DKIM records for `maalbecho.com`, and verify the sender address there, or confirm emails land in spam.

## 1. MySQL
```bash
sudo apt-get install -y mysql-server
sudo mysql <<'SQL'
CREATE DATABASE maalbecho_tools CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'maalbecho_tools'@'localhost' IDENTIFIED BY 'CHOOSE_A_LONG_PASSWORD';
GRANT ALL ON maalbecho_tools.* TO 'maalbecho_tools'@'localhost';
SQL
```
Backups: add a daily `mysqldump maalbecho_tools | gzip > /var/backups/maalbecho_tools-$(date +%F).sql.gz` to cron.

## 2. Settings file (secrets stay on the server, never in git)
```bash
SECRET=$(openssl rand -hex 32)
sudo tee /etc/maalbecho-catalog.env >/dev/null <<EOF
NODE_ENV=production
CATALOG_PORT=3200
HOST=127.0.0.1
DATA_DIR=/var/www/maalbecho/data
SITE_URL=https://maalbecho.com
COOKIE_SECURE=1
SESSION_SECRET=$SECRET
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=maalbecho_tools
MYSQL_PASSWORD=CHOOSE_A_LONG_PASSWORD
MYSQL_DATABASE=maalbecho_tools
SMTP_HOST=smtp.your-email-service.com
SMTP_PORT=587
SMTP_ENCRYPTION=tls
SMTP_USER=your-smtp-user
SMTP_PASS=your-smtp-password
MAIL_FROM=Maalbecho <no-reply@maalbecho.com>
# Optional: Maalbecho gets a blind copy of every enquiry a company receives
LEADS_BCC=
# Optional: "Report this page" messages are also emailed here, and company owners are told to write to it
SUPPORT_EMAIL=
EOF
sudo chmod 640 /etc/maalbecho-catalog.env && sudo chown root:deploy /etc/maalbecho-catalog.env
```
Without `SMTP_HOST` the service only writes emails to `data/outbox.log`, so nobody would get a confirmation email. Set it before launch.

## 3. Tables, service and nginx
```bash
cd /var/www/maalbecho
sudo -u deploy bash -c 'set -a; . /etc/maalbecho-catalog.env; set +a; node catalog/cli.mjs migrate'
sudo mkdir -p data/uploads/tools && sudo chown -R deploy:deploy data/uploads
sudo cp deploy/maalbecho-catalog.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now maalbecho-catalog
curl -I http://127.0.0.1:3200/tools/      # should say 200
echo 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart maalbecho-catalog' | sudo tee /etc/sudoers.d/maalbecho-catalog
sudo chmod 440 /etc/sudoers.d/maalbecho-catalog && sudo visudo -c
```
Paste the blocks from `deploy/nginx-catalog.conf` into the maalbecho.com server block, then `sudo nginx -t && sudo systemctl reload nginx`.
(`nginx-blog.conf` now also hides the `catalog/` and `docs/` folders from the web.)

## 4. First admin
Sign up on `/tools/signup`, then:
```bash
sudo -u deploy bash -c 'set -a; . /etc/maalbecho-catalog.env; set +a; node catalog/cli.mjs make-admin you@yourcompany.com'
```

## Local work
```powershell
$env:MYSQL_PORT = 3306        # your local MySQL (Laragon), user root, no password by default
npm run dev:catalog           # http://127.0.0.1:3200/tools/  (emails are written to data/outbox.log)
$env:CATALOG_DB_TESTS = 1; npm test   # also runs the database tests (uses the database maalbecho_tools_test, which is dropped first)
```
