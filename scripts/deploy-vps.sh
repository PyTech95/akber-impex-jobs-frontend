#!/usr/bin/env bash
# First installation on an Ubuntu 24.04 VPS with the standard Nginx layout.
# Run as root after cloning the full application into /var/www/akber-impex.
set -Eeuo pipefail
umask 022

fail() { echo "Stopped: $*" >&2; exit 1; }
exists() { [[ -e $1 || -L $1 ]]; }
[[ $(id -u) == 0 ]] || fail "Run from the VPS root terminal."
project=/var/www/akber-impex
state_dir=/var/lib/akber-impex
state=$state_dir/install-state
venv=$state_dir/venv
env_file=/etc/akber-impex.env
unit=/etc/systemd/system/akber-impex.service
site=/etc/nginx/sites-available/akber-impex
enabled=/etc/nginx/sites-enabled/akber-impex
role=akber_web
database=akber_impex
marker='# Managed by AKBER IMPEX deploy-vps'
exec 9>/run/lock/akber-impex-deploy.lock
flock -n 9 || fail "An AKBER IMPEX deployment is already running."
for file in backend/app.py backend/migrate.py requirements.lock dist/index.html; do
    [[ -r $project/$file ]] || fail "Missing $project/$file. Clone feature/recruitment-platform first."
done
command -v ss >/dev/null || fail "Install the Ubuntu iproute2 package (ss) and rerun."
commit=$(git -C "$project" rev-parse --verify HEAD)
[[ -z $(git -C "$project" status --porcelain --untracked-files=no) ]] || fail "The checkout has tracked changes. Review them first."
[[ $(stat -c %u "$project") == 0 ]] || fail "$project must be the root-managed release checkout."
[[ -d /etc/nginx/sites-available && -d /etc/nginx/sites-enabled ]] || fail "This installer needs an existing Ubuntu Nginx installation."
systemctl is-active --quiet nginx || fail "Inspect the existing nginx service before installing."
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
nginx -T >"$tmp/nginx-dump" 2>"$tmp/nginx-test" || { cat "$tmp/nginx-test" >&2; fail "Fix the existing Nginx configuration first."; }

# Reserve only fresh names, then keep a private receipt so a partial install can resume.
if ! exists "$state"; then
    for path in "$state_dir" "$env_file" "$unit" "$site" "$enabled"; do
        ! exists "$path" || fail "Existing $path is outside this installer. Inspect it before proceeding."
    done
    ! getent passwd "$role" >/dev/null || fail "Linux user $role already exists."
    ! getent group "$role" >/dev/null || fail "Linux group $role already exists."
    [[ $(systemctl show -p LoadState --value akber-impex.service) == not-found ]] || fail "Service name akber-impex is already in use."
    if awk '{sub(/#.*/, ""); printf "%s ",$0}' "$tmp/nginx-dump" |
       grep -Ei '(^|[;{}[:space:]])server_name([[:space:]]+[^;[:space:]]+)*[[:space:]]+(www\.)?akberimpex\.ru([[:space:]]|;)' >/dev/null; then
        fail "An existing enabled Nginx site already names akberimpex.ru. Inspect it before proceeding."
    fi
else
    [[ -f $state && ! -L $state && $(stat -c '%u:%a' "$state") == 0:600 ]] || fail "Invalid installation receipt: $state"
fi

# Only install missing packages. Leave existing PostgreSQL clusters and system settings intact.
packages=()
for package in python3.12-venv curl openssl; do
    [[ $(dpkg-query -W -f='${db:Status-Status}' "$package" 2>/dev/null || :) == installed ]] || packages+=("$package")
done
clusters=''
if command -v pg_lsclusters >/dev/null; then clusters=$(pg_lsclusters --no-header); fi
if [[ -z $clusters ]]; then
    ! pgrep -x postgres >/dev/null || fail "Unmanaged PostgreSQL is already running; use the manual database setup."
    if ss -Hltn 'sport = :5432' | grep . >/dev/null; then fail "Port 5432 is already in use. Inspect the existing database first."; fi
    packages+=(postgresql)
fi
if (( ${#packages[@]} )); then
    apt-get update
    env DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l apt-get install --no-install-recommends -y "${packages[@]}"
fi
clusters=$(pg_lsclusters --no-header)
[[ -n $clusters ]] || fail "No PostgreSQL cluster is configured. Set one up and rerun."
if [[ -n ${AKBER_PG_CLUSTER:-} ]]; then
    clusters=$(awk -v name="$AKBER_PG_CLUSTER" '$1 "/" $2 == name' <<<"$clusters")
    [[ -n $clusters ]] || fail "Unknown cluster $AKBER_PG_CLUSTER."
fi
[[ $(wc -l <<<"$clusters") == 1 ]] || fail "Multiple PostgreSQL clusters. Set AKBER_PG_CLUSTER=17/main (use the intended version/name from pg_lsclusters)."
read -r pg_version pg_cluster pg_port pg_status _ <<<"$clusters"
[[ $pg_status == online && $pg_version =~ ^[0-9]+$ && $pg_port =~ ^[0-9]+$ ]] || fail "Inspect the selected PostgreSQL cluster; it must be online and writable."
(( pg_version >= 16 )) || fail "Use PostgreSQL 16 or later; the project CI uses PostgreSQL 17."
pg_args=(-X -w -h /var/run/postgresql -p "$pg_port" -v ON_ERROR_STOP=1)
pgadmin() { runuser -u postgres -- psql "${pg_args[@]}" -d postgres "$@"; }
role_exists=$(pgadmin -Atc "SELECT 1 FROM pg_roles WHERE rolname='akber_web'")
db_owner=$(pgadmin -Atc "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='akber_impex'")
if ! exists "$state"; then
    [[ -z $role_exists && -z $db_owner ]] || fail "Database or role name already exists. Nothing in that database was changed."
    port=''
    for candidate in {8040..8060}; do
        if [[ -z $(ss -Hltn "sport = :$candidate") ]]; then port=$candidate; break; fi
    done
    [[ -n $port ]] || fail "No free application port in 8040–8060."
    printf '%s %s/%s %s %s\n' "$commit" "$pg_version" "$pg_cluster" "$pg_port" "$port" >"$tmp/receipt"
    install -d -m 0755 "$state_dir"
    install -m 0600 "$tmp/receipt" "$state"
else
    read -r original_commit original_cluster original_pg_port port <"$state"
    [[ $original_commit == "$commit" ]] || fail "A different release was installed. Use the backup/update procedure in docs/VPS_DEPLOYMENT.md."
    [[ $original_cluster == "$pg_version/$pg_cluster" && $original_pg_port == "$pg_port" ]] || fail "PostgreSQL cluster changed since installation."
    [[ $port =~ ^80(4[0-9]|5[0-9]|60)$ ]] || fail "Invalid port in $state."
fi

if [[ -e $state_dir/install-complete && ( -z $role_exists || -z $db_owner ) ]]; then
    fail "A previously installed database or role is missing. Inspect the cluster and backups before restarting."
fi
if ! id "$role" >/dev/null 2>&1; then
    useradd --system --user-group --no-create-home --home-dir "$state_dir" --shell /usr/sbin/nologin "$role"
fi
if [[ -z $role_exists ]]; then pgadmin -c 'CREATE ROLE akber_web LOGIN'; fi
if [[ -z $db_owner ]]; then
    pgadmin -c 'CREATE DATABASE akber_impex OWNER akber_web'
elif [[ $db_owner != "$role" ]]; then
    fail "Database ownership changed. No tables were modified."
fi
runuser -u "$role" -- psql "${pg_args[@]}" -d "$database" -qc 'SELECT 1' >/dev/null ||
    fail "Local PostgreSQL peer authentication for akber_web is unavailable. Check this cluster's local authentication."
runuser -u postgres -- psql "${pg_args[@]}" -d "$database" -qc 'REVOKE CREATE ON SCHEMA public FROM PUBLIC; GRANT USAGE,CREATE ON SCHEMA public TO akber_web'
runuser -u "$role" -- test -r "$project/backend/app.py" || fail "The service user cannot read the checkout."

if [[ ! -f $state_dir/python-ready ]]; then
    install -d -o "$role" -g "$role" -m 0750 "$venv"
    runuser -u "$role" -- python3.12 -m venv "$venv"
    runuser -u "$role" -- "$venv/bin/python" -m pip --disable-pip-version-check --no-cache-dir install -r "$project/requirements.lock"
    touch "$state_dir/python-ready"
fi
if ! exists "$env_file"; then
    bootstrap_token=$(openssl rand -hex 32)
    {
        printf 'APP_ENV=production\nPUBLIC_BASE_URL=https://akberimpex.ru\nAKBER_PORT=%s\n' "$port"
        printf 'DATABASE_URL=postgresql+psycopg://akber_web@/akber_impex?host=/var/run/postgresql&port=%s\n' "$pg_port"
        printf 'ADMIN_BOOTSTRAP_TOKEN=%s\n' "$bootstrap_token"
        printf '%s\n' REGISTRATION_ENABLED=false RATE_LIMIT_ENABLED=true TRUST_PROXY_HEADERS=true PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
    } >"$tmp/environment"
    install -m 0600 "$tmp/environment" "$env_file"
fi
[[ -f "$env_file" && ! -L "$env_file" && $(stat -c '%u:%a' "$env_file") == 0:600 ]] || fail "Expected a root-only $env_file."
grep -Fxq "AKBER_PORT=$port" "$env_file" || fail "AKBER_PORT no longer matches the installation receipt."
cat >"$tmp/service" <<EOF
[Unit]
Description=AKBER IMPEX recruitment website
After=network-online.target postgresql.service postgresql@$pg_version-$pg_cluster.service
Wants=network-online.target
StartLimitIntervalSec=120
StartLimitBurst=5

[Service]
Type=simple
User=$role
Group=$role
WorkingDirectory=$project
EnvironmentFile=$env_file
ExecStartPre=$venv/bin/python -m backend.migrate
ExecStart=$venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port \${AKBER_PORT} --workers 1 --proxy-headers --forwarded-allow-ips=127.0.0.1 --no-access-log
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict

[Install]
WantedBy=multi-user.target
EOF
if exists "$unit"; then
    cmp -s "$tmp/service" "$unit" || fail "Service configuration was customised. Inspect $unit."
else
    install -m 0644 "$tmp/service" "$unit"
fi
if ! systemctl is-active --quiet akber-impex && [[ -n $(ss -Hltn "sport = :$port") ]]; then
    fail "Selected port $port is now occupied. Inspect the listener."
fi
systemctl daemon-reload
systemctl enable --now akber-impex.service
healthy=false
for _ in {1..30}; do
    if curl -fsS --max-time 2 "http://127.0.0.1:$port/healthz" 2>/dev/null | grep -Eq '"database"[[:space:]]*:[[:space:]]*"ok"'; then healthy=true; break; fi
    sleep 1
done
[[ $healthy == true ]] || fail "Inspect journalctl -u akber-impex -n 40 --no-pager on this server."

install -d -m 0755 "$state_dir/acme/.well-known/acme-challenge"
ipv6_listener=''
if [[ -r /proc/net/if_inet6 ]] && grep . /proc/net/if_inet6 >/dev/null; then ipv6_listener='    listen [::]:80;'; fi
cat >"$tmp/http-site" <<EOF
$marker
server {
    listen 80;
$ipv6_listener
    server_name akberimpex.ru www.akberimpex.ru;
    access_log off;
    location ^~ /.well-known/acme-challenge/ {
        root $state_dir/acme;
        try_files \$uri =404;
    }
    location / { return 503; }
}
EOF
if exists "$site"; then
    [[ ! -L $site && $(head -n 1 "$site") == "$marker" ]] || fail "Existing site is unmanaged: $site."
    if [[ $(sed -n '2p' "$site") != '# TLS enabled' ]]; then
        cmp -s "$tmp/http-site" "$site" || fail "Existing HTTP site was customised; inspect $site."
    fi
else
    install -m 0644 "$tmp/http-site" "$site"
fi
linked_now=false
if exists "$enabled"; then
    [[ -L $enabled && $(readlink -f "$enabled") == "$site" ]] || fail "Different site enabled at $enabled."
else
    ln -s "$site" "$enabled"
    linked_now=true
fi
if ! nginx -t; then
    if [[ $linked_now == true ]]; then rm -- "$enabled"; fi
    fail "Nginx test failed; check the configuration before reload."
fi
systemctl reload nginx
touch "$state_dir/install-complete"
printf 'Backend healthy at 127.0.0.1:%s. ACME webroot %s/acme is ready.\n' "$port" "$state_dir"
