#!/usr/bin/env bash
# Activate the production hostname after the backend and ACME webroot are ready.
set -Eeuo pipefail
fail() { echo "HTTPS setup: $*" >&2; exit 1; }
[[ $EUID == 0 ]] || fail "Run as root on the VPS."
expected_ip=${1:?Usage: bash scripts/enable-vps-https.sh VPS_PUBLIC_IPV4}
domain=akberimpex.ru
site=/etc/nginx/sites-available/akber-impex
envfile=/etc/akber-impex.env
webroot=/var/lib/akber-impex/acme
certdir=/etc/letsencrypt/live/$domain
[[ -f $site && ! -L $site && -f $envfile ]] || fail "Run scripts/deploy-vps.sh first."
[[ $(head -n 1 "$site") == '# Managed by AKBER IMPEX deploy-vps' ]] || fail "Existing Nginx file is managed separately."
[[ $(readlink -f /etc/nginx/sites-enabled/akber-impex) == "$site" ]] || fail "The prepared Nginx site is not enabled."
exec 9>/run/lock/akber-impex-https.lock
flock -n 9 || fail "Another HTTPS setup is running."
port=$(sed -n 's/^AKBER_PORT=//p' "$envfile")
[[ $port =~ ^[0-9]{1,5}$ ]] || fail "Missing or invalid application port."
systemctl is-active --quiet akber-impex || fail "Check systemctl status akber-impex before enabling HTTPS."
check_health() {
    curl -fsS --noproxy '*' --max-time 10 "$@" | python3 -c 'import json,sys; data=json.load(sys.stdin); sys.exit(0 if data.get("database")=="ok" and data.get("status")=="ok" else 1)'
}
check_health "http://127.0.0.1:$port/healthz" || fail "Local application/database health check failed."
nginx -t
python3 - "$expected_ip" "$domain" <<'PY'
import ipaddress, socket, sys
expected, domain = str(ipaddress.IPv4Address(sys.argv[1])), sys.argv[2]
for host in (domain, "www." + domain):
    try:
        records = socket.getaddrinfo(host, 80, socket.AF_UNSPEC, socket.SOCK_STREAM)
    except socket.gaierror as error:
        sys.exit(f"DNS lookup for {host} failed: {error}. Retry the HTTPS command after propagation.")
    addresses = {record[4][0] for record in records if record[0] == socket.AF_INET}
    if addresses != {expected}:
        sys.exit(f"DNS for {host} returned {sorted(addresses)}, expected {expected}. Check its A record and retry.")
PY
if ! command -v certbot >/dev/null; then
    apt-get update
    env DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l apt-get install -y --no-install-recommends certbot
fi
# Don't reuse a certificate lineage that protects a different site's names.
if [[ -e $certdir/fullchain.pem ]]; then
    actual=$(openssl x509 -in "$certdir/fullchain.pem" -noout -ext subjectAltName | tail -n +2 | tr ',' '\n' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//' | sort)
    allowed=$(printf '%s\n' "DNS:$domain" "DNS:www.$domain" | sort)
    [[ $actual == "$allowed" ]] || fail "The existing certificate contains other or different names. Inspect it before proceeding."
fi
install -d -m 0755 "$webroot/.well-known/acme-challenge"
work=$(mktemp -d)
tokenfile=$(mktemp "$webroot/.well-known/acme-challenge/akber-XXXXXXXXXXXX")
cleanup() { rm -f -- "$tokenfile"; rm -rf -- "$work"; }
trap cleanup EXIT
nonce=$(openssl rand -hex 18)
printf '%s' "$nonce" > "$tokenfile"
chmod 0644 "$tokenfile"
for host in "$domain" "www.$domain"; do
    probe="http://$host/.well-known/acme-challenge/${tokenfile##*/}"
    body=$(curl -4fsS --noproxy '*' --max-time 12 "$probe") && [[ $body == "$nonce" ]] ||
        fail "HTTP challenge for $host did not reach this VPS. Check DNS, port 80 and the Nginx site, then rerun HTTPS."
    if python3 - "$host" <<'PY'
import socket, sys
try:
    result = socket.getaddrinfo(sys.argv[1], 80, socket.AF_INET6, socket.SOCK_STREAM)
except socket.gaierror:
    result = []
sys.exit(0 if result else 1)
PY
    then
        body=$(curl -6fsS --noproxy '*' --max-time 12 "$probe") && [[ $body == "$nonce" ]] ||
            fail "An AAAA record exists for $host but its HTTP challenge failed. Correct IPv6 routing/DNS before retrying."
    fi
done
certbot certonly --webroot -w "$webroot" --cert-name "$domain" --keep-until-expiring \
    --deploy-hook 'nginx -t && systemctl reload nginx' -d "$domain" -d "www.$domain"
[[ -r $certdir/fullchain.pem && -r $certdir/privkey.pem ]] || fail "Certificate was not issued."
if [[ $(sed -n '2p' "$site") != '# TLS enabled' ]]; then
    # Include IPv6 only when this kernel supports an IPv6 listener.
    listen6_http= listen6_tls=
    if grep -q . /proc/net/if_inet6 2>/dev/null; then
        listen6_http='listen [::]:80;'
        listen6_tls='listen [::]:443 ssl;'
    fi
    cat > "$work/site" <<NGINX
# Managed by AKBER IMPEX deploy-vps
# TLS enabled
server {
    listen 80;
    $listen6_http
    server_name $domain www.$domain;
    access_log off;
    location ^~ /.well-known/acme-challenge/ { root $webroot; try_files \$uri =404; }
    location / { return 308 https://$domain\$request_uri; }
}
server {
    listen 443 ssl;
    $listen6_tls
    server_name $domain www.$domain;
    ssl_certificate $certdir/fullchain.pem;
    ssl_certificate_key $certdir/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    if (\$host = www.$domain) { return 308 https://$domain\$request_uri; }
    client_max_body_size 12m;
    access_log off;
    location / {
        proxy_pass http://127.0.0.1:$port;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header Connection "";
        proxy_read_timeout 60s;
        proxy_redirect off;
    }
}
NGINX
    cp -p "$site" "$work/previous"
    install -m 0644 "$work/site" "$site"
    if ! nginx -t || ! systemctl reload nginx; then
        cp -p "$work/previous" "$site"
        nginx -t && systemctl reload nginx
        fail "Restored the previous site after Nginx failed configuration validation or reload."
    fi
fi
check_health "https://$domain/healthz" || fail "Public HTTPS health check failed."
result=$(curl -sS --noproxy '*' --max-time 10 -o /dev/null -w '%{http_code} %{redirect_url}' "https://www.$domain/healthz")
[[ $result == "308 https://$domain/healthz" ]] || fail "www HTTPS redirect check failed."
for lang in ru en; do
    curl -fsS --noproxy '*' --max-time 12 "https://$domain/$lang/" -o "$work/page"
    grep -Fq "<html lang=\"$lang\"" "$work/page" || fail "Unexpected content for /$lang/."
done
curl -fsS --noproxy '*' --max-time 12 "https://$domain/admin/setup" -o "$work/page"
grep -Fq '/admin.js' "$work/page" || fail "Administrator setup page did not load."
printf 'HTTPS, database, RU/EN pages and admin setup checks passed.\nSite: https://%s/\nAdministrator setup: https://%s/admin/setup\n' "$domain" "$domain"
