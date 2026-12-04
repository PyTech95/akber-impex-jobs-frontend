# AKBER IMPEX — direct VPS deployment

This guide deploys the complete website, candidate portal, admin panel and API
on one HTTPS origin. Render is optional and is not used by these instructions.
The application stores accounts, applications and private uploaded files in
PostgreSQL; keep that database separate from other client projects.


## Install on the AKBER IMPEX Ubuntu VPS

For a new installation on the Ubuntu 24.04 server that already runs Nginx,
use the following commands as root. The two A records for `akberimpex.ru` and
`www.akberimpex.ru` must point to this server. Replace `VPS_PUBLIC_IPV4` in the last
command with the server's public IPv4 address.

```bash
git clone --branch feature/recruitment-platform --single-branch https://github.com/PyTech95/akber-impex-jobs-frontend.git /var/www/akber-impex
cd /var/www/akber-impex
bash scripts/deploy-vps.sh && bash scripts/enable-vps-https.sh VPS_PUBLIC_IPV4
```

The first script installs the application and checks its private health endpoint.
It uses an isolated PostgreSQL database (`akber_impex`), a matching OS/database
role (`akber_web`) with local socket authentication, a root-owned checkout, a
virtual environment under `/var/lib/akber-impex`, and an unused loopback port
in 8040–8060. Existing nonstandard database installations may need manual setup.
Public HTTP initially exposes only the ACME challenge directory.

The second script checks both names against the supplied IPv4 address and serves
a temporary challenge at both names before requesting a certificate. If DNS is
still propagating, rerun just the second script after the records resolve. A
published AAAA record must also route HTTP to this server. On a new Certbot account,
complete the prompts in your terminal. The script enables HTTPS, redirects
`www` to the apex, and checks database health, both language pages and the setup page.

On your own VPS terminal use `sed -n 's/^ADMIN_BOOTSTRAP_TOKEN=//p' /etc/akber-impex.env`
to view the setup token, then open `https://akberimpex.ru/admin/setup` and
create the administrator. Keep the token private. After checking company settings,
privacy wording and the first vacancy, enable candidate signups:

```bash
sed -i '/^ADMIN_BOOTSTRAP_TOKEN=/d; s/^REGISTRATION_ENABLED=false$/REGISTRATION_ENABLED=true/' /etc/akber-impex.env
systemctl restart akber-impex
curl -fsS https://akberimpex.ru/healthz
```

On this installation the checkout is `/var/www/akber-impex` and the database
role is `akber_web`. Back up the database before updating code. The first-install
script resumes interrupted runs of the same release. The manual walkthrough below
uses example resource names and supports other layouts.

Examples below use the proposed names `akber-web` (Linux account),
`akber_impex_app` (database role), `akber_impex` (database),
`/opt/akber-impex` (checkout) and `akber-impex.service`. Check that these names and
paths are unused first. Replace every uppercase placeholder before running a
command or installing a configuration. No live domain, port or password is
provided in this repository.

## 1. Prepare the server and source

Use Python 3.12 with venv, Git, Nginx and PostgreSQL 17 (the tested production
database version). Install them using the server's normal package-management
process. Reuse an existing PostgreSQL installation only after checking its
version and capacity; do not reinstall or reset shared services.

Check current listeners and existing Nginx sites before selecting an unused
application port:

```bash
sudo ss -ltnp
sudo nginx -T
```

Keep the application bound to `127.0.0.1`; only Nginx should reach it. Review
configuration output privately because an existing server may contain secrets.

Create the dedicated service account and checkout, only if they do not exist:

```bash
sudo useradd --system --user-group --home-dir /opt/akber-impex --shell /usr/sbin/nologin akber-web
sudo install -d -o akber-web -g akber-web -m 0750 /opt/akber-impex
sudo -u akber-web git clone --branch feature/recruitment-platform --single-branch https://github.com/PyTech95/akber-impex-jobs-frontend.git /opt/akber-impex
sudo -u akber-web python3.12 -m venv /opt/akber-impex/.venv
sudo -u akber-web /opt/akber-impex/.venv/bin/python -m pip install --requirement /opt/akber-impex/requirements.lock
sudo -u akber-web git -C /opt/akber-impex rev-parse HEAD
```

Record and review that commit before release. The full platform is on
`feature/recruitment-platform`; `main` contains the earlier static website.
The committed `dist/` is served directly by FastAPI. Node/npm are needed for
frontend development and UI tests, not for this production runtime.

## 2. Create an isolated database and private environment

Open a local PostgreSQL administrator terminal, using the actual PostgreSQL
port on this server:

```bash
sudo -u postgres psql --port YOUR_POSTGRES_PORT
```

If the proposed role and database are unused, run:

```sql
CREATE ROLE akber_impex_app LOGIN;
\password akber_impex_app
CREATE DATABASE akber_impex OWNER akber_impex_app;
\connect akber_impex
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO akber_impex_app;
\quit
```

The `\password` command prompts privately; use a unique strong password.
For a local database, retain loopback listening and SCRAM password authentication
for the application role. Do not expose PostgreSQL publicly or change another
project's database, role or authentication rules. For a separate database server,
use its private network and verified TLS connection settings.

Create `/etc/akber-impex.env` as a root-owned file with mode `0600`, then edit it
privately. The application reads process environment variables; it does **not**
automatically load a repository `.env` file. The systemd unit below loads this
file explicitly.

```dotenv
APP_ENV=production
DATABASE_URL=postgresql+psycopg://akber_impex_app:URL_ENCODED_PASSWORD@127.0.0.1:YOUR_POSTGRES_PORT/akber_impex
PUBLIC_BASE_URL=https://YOUR_APPROVED_DOMAIN
AKBER_PORT=YOUR_UNUSED_APPLICATION_PORT
ADMIN_BOOTSTRAP_TOKEN=YOUR_FRESH_RANDOM_SETUP_TOKEN
REGISTRATION_ENABLED=false
RATE_LIMIT_ENABLED=true
TRUST_PROXY_HEADERS=true
PYTHONUNBUFFERED=1
PYTHONDONTWRITEBYTECODE=1
```

Use a fresh random setup token of at least 32 characters. Percent-encode special
characters in the database password when constructing `DATABASE_URL`.
`PUBLIC_BASE_URL` must be the final HTTPS origin, with no path/query/fragment.
Keep registration disabled until the administrator, verified contact details and
privacy wording are ready. Never commit the environment file, setup token,
database exports or real applicant data.

## 3. Run one application worker with systemd

Create a new `/etc/systemd/system/akber-impex.service`:

```ini
[Unit]
Description=AKBER IMPEX recruitment website
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=120
StartLimitBurst=5

[Service]
Type=simple
User=akber-web
Group=akber-web
WorkingDirectory=/opt/akber-impex
EnvironmentFile=/etc/akber-impex.env
ExecStartPre=/opt/akber-impex/.venv/bin/python -m backend.migrate
ExecStart=/opt/akber-impex/.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port ${AKBER_PORT} --workers 1 --proxy-headers --forwarded-allow-ips=127.0.0.1 --no-access-log
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict

[Install]
WantedBy=multi-user.target
```

`ExecStartPre` applies the versioned, idempotent database migration before this
single worker starts. Do not run another migration process concurrently. One
worker preserves the tested password-hashing memory limit; additional workers
need a reviewed memory budget. Uploaded documents live in PostgreSQL, so the app
does not need a writable public upload directory.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now akber-impex.service
sudo systemctl status akber-impex.service --no-pager
curl --fail http://127.0.0.1:YOUR_UNUSED_APPLICATION_PORT/healthz
```

The health check must return HTTP 200 and confirms database connectivity. Inspect
failures with `sudo journalctl -u akber-impex.service -n 80 --no-pager` privately;
do not post unredacted environment or database output publicly.

## 4. Configure the domain and HTTPS proxy

Point the approved domain to this VPS and obtain its certificate through the
server's existing TLS/ACME process. Add a **new, domain-specific** Nginx server
block; do not replace the default site or another client's configuration.
The following HTTPS template assumes the certificate already exists:

```nginx
server {
    listen 443 ssl;
    server_name YOUR_APPROVED_DOMAIN;

    ssl_certificate /YOUR_ACTUAL_CERTIFICATE_PATH/fullchain.pem;
    ssl_certificate_key /YOUR_ACTUAL_CERTIFICATE_PATH/privkey.pem;

    client_max_body_size 12m;
    access_log off;

    location / {
        proxy_pass http://127.0.0.1:YOUR_UNUSED_APPLICATION_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header Connection "";
        proxy_read_timeout 60s;
        proxy_redirect off;
    }
}
```

Add the corresponding domain-specific HTTP-to-HTTPS redirect, preserving any
ACME challenge configuration used for renewal. The proxy **replaces** forwarded
client addresses; it does not accept a visitor-supplied address chain. Uvicorn
trusts forwarded headers only from the loopback proxy. Do not enable a public
upload alias, shared caching of `/api/`, or wildcard CORS.

Validate before reloading the shared Nginx service:

```bash
sudo nginx -t
sudo systemctl reload nginx
curl --fail https://YOUR_APPROVED_DOMAIN/healthz
```

Only reload after the configuration check succeeds. Access logs are disabled in
both this server block and Uvicorn because admin search URLs can contain personal
data. Keep operational error logs access-controlled.

## 5. Administrator setup and launch

Open `https://YOUR_APPROVED_DOMAIN/admin/setup`. Enter the private bootstrap
token, administrator name/email and a unique password of at least 12 characters.
No default administrator or password is shipped. The setup endpoint locks after
the first administrator exists.

Remove `ADMIN_BOOTSTRAP_TOKEN` from the environment file after setup. Fill verified
company/support details in Admin → Settings, confirm privacy wording and add real
vacancies with both Russian and English content. Then set
`REGISTRATION_ENABLED=true` and restart `akber-impex.service`.

On this exact HTTPS domain, verify RU/EN switching, candidate registration/login,
résumé/photo upload, a job application, admin review and private document access.
Check that logging out prevents document access. Email notifications and emailed
password resets are not connected; status tracking works inside the portal.

## 6. Back up before an update; restore separately

The database contains uploaded documents as well as application records. Before
changing a running release, record its Git commit and take a private database
export. For a local PostgreSQL server, a practical maintenance sequence is:

```bash
sudo -u akber-web git -C /opt/akber-impex rev-parse HEAD
sudo systemctl stop akber-impex.service
sudo install -d -o postgres -g postgres -m 0700 /var/backups/akber-impex
sudo -u postgres pg_dump --port YOUR_POSTGRES_PORT --format=custom --no-owner --no-acl --file=/var/backups/akber-impex/YOUR_UNIQUE_TIMESTAMP.dump akber_impex
sudo chmod 0600 /var/backups/akber-impex/YOUR_UNIQUE_TIMESTAMP.dump
sudo pg_restore --list /var/backups/akber-impex/YOUR_UNIQUE_TIMESTAMP.dump
```

Use a new filename every time. If export fails, stop the release procedure and
restart the unchanged application. Keep an encrypted copy outside the VPS with
restricted access. An archive listing checks readability, not recoverability:
periodically restore with `pg_restore --no-owner --no-acl` into a **separate empty
database**, then verify accounts, applications and a private document.

After a successful backup, fetch and review the intended release commit. Update
the checkout and pinned dependencies, then start `akber-impex.service` so its
migration runs once. Check `/healthz` and the actual HTTPS user flows. Do not run
tests against the live database. Code rollback does not reverse schema changes;
keep the export and previous release until the new version is verified. Never
restore over the live database as a routine deployment step.
