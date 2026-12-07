#!/usr/bin/env bash
# Switch the existing AKBER IMPEX HTTPS vhost to its reviewed MongoDB application.
# Run from this release's operations checkout. The old DB and uploads stay intact.
set -Eeuo pipefail
umask 077
fail() { printf 'Cutover stopped: %s\n' "$*" >&2; exit 1; }
exists() { [[ -e $1 || -L $1 ]]; }
[[ $EUID == 0 ]] || fail "Run as root on the VPS."
mode=${1:-apply}
case "$mode" in apply|rollback) ;; *) fail 'Usage: promote-main.sh [apply | rollback --preserve-mongo-writes]';; esac
if [[ $mode == apply && $# -gt 1 ]] || [[ $mode == rollback && $# -gt 2 ]]; then fail 'Unexpected arguments.'; fi
dir=$(cd -- "$(dirname -- "$0")" && pwd -P)
state=/var/lib/akber-impex-main-cutover
stage=/var/lib/akber-impex-main-stage
old=akber-impex.service
new=akber-impex-main-stage.service
port=8151
site=/etc/nginx/sites-available/akber-impex
enabled=/etc/nginx/sites-enabled/akber-impex
dropdir=/etc/systemd/system/$new.d
drop=$dropdir/90-akber-production.conf
want=/etc/systemd/system/multi-user.target.wants/$new
envfile=$stage/environment
origin=https://akberimpex.ru
old_state=/var/lib/akber-impex/install-state
exec 9>/run/lock/akber-impex-main-cutover.lock
flock -n 9 || fail 'Another promotion or rollback is active.'
exec 8>/run/lock/akber-impex-main-stage.lock
flock -n 8 || fail 'Private stage setup is active.'
if ! exists "$state"; then install -d -m 0700 "$state"; fi
[[ -d $state && ! -L $state && $(stat -c '%u:%a' "$state") == 0:700 ]] || fail 'Expected a private cutover directory owned by root.'
[[ -f $old_state && ! -L $old_state && $(stat -c '%u:%a' "$old_state") == 0:600 ]] || fail 'Cannot verify the PostgreSQL installation receipt.'
read -r _ pg_cluster pg_port old_port <"$old_state"
[[ $pg_cluster =~ ^[0-9]+/[[:alnum:]_.-]+$ && $pg_port =~ ^[0-9]+$ && $old_port =~ ^[0-9]+$ && $old_port != "$port" ]] || fail 'Unexpected cluster or port in the old installation receipt.'
pg=/usr/lib/postgresql/${pg_cluster%%/*}/bin
pgargs=(-h /var/run/postgresql -p "$pg_port" -U akber_web -d akber_impex -w)
pguser() { runuser -u akber_web -- env PGOPTIONS='-c default_transaction_read_only=on' "$@"; }
[[ -f $site && ! -L $site && $(readlink -f "$enabled") == "$site" ]] || fail 'The AKBER nginx site is not enabled at the expected path.'
[[ $(head -n1 "$site") == '# Managed by AKBER IMPEX deploy-vps' && $(sed -n '2p' "$site") == '# TLS enabled' ]] || fail 'Unexpected Nginx configuration. Inspect this site before changing it.'
scratch=$(mktemp -d)
record=''
active_transaction=false
status() { printf '%s\n' "$1" >"$record/status.tmp"; mv -T "$record/status.tmp" "$record/status"; }
http() { curl -H 'Cache-Control: no-cache' --noproxy '*' -fsS --max-time 8 "$@"; }
health_old() {
    http "http://127.0.0.1:$old_port/healthz" | python3 -c 'import sys,json; d=json.load(sys.stdin);sys.exit(0 if d.get("database")=="ok" else 1)' 2>/dev/null
}
retry() {
    local _try
    for _try in {1..8}; do if "$@" 2>/dev/null; then return 0; fi; sleep 1; done
    "$@"
}
wait_old() { retry health_old; }
old_https() {
    http "$@" "$origin/healthz" | python3 -c 'import json,sys; d=json.load(sys.stdin);sys.exit(0 if d.get("database")=="ok" else 1)' &&
        http "$@" "$origin/api/config" | python3 -c 'import json,sys;d=json.load(sys.stdin);sys.exit(0 if "registration_enabled" in d and "setup_required" in d else 1)'
}
cors_status() {
    local wanted=$1 base=$2 code
    shift 2
    code=$(curl --noproxy '*' -sS --max-time 6 "$@" -X OPTIONS -H "Origin: $origin" -H 'Access-Control-Request-Method: GET' \
       -D "$scratch/cors-headers" -o /dev/null -w '%{http_code}' "$base/api/public/site") || return 1
    [[ $code == "$wanted" ]] || return 1
    if [[ $wanted == 200 ]]; then
        tr -d '\r' <"$scratch/cors-headers" | grep -Fxi "access-control-allow-origin: $origin" >/dev/null
    fi
}
www_redirect() {
    local result
    result=$(curl --noproxy '*' "$@" -sS --max-time 8 -o /dev/null -w '%{http_code} %{redirect_url}' 'https://www.akberimpex.ru/ru') || return 1
    [[ $result == "308 $origin/ru" || $result == "301 $origin/ru" ]]
}
oursite() {
    for name in site.before site.readonly site.release; do
        if [[ -f $record/$name ]] && cmp -s "$site" "$record/$name"; then return 0; fi
    done
    return 1
}
write_site() {
    local src=$1 temp
    temp=$(mktemp "$(dirname "$site")/.akber-cutover.XXXXXXXX") || return 1
    install -m 0644 "$src" "$temp" && mv -T "$temp" "$site" || { rm -f -- "$temp"; return 1; }
}
restore_old() {
    # Called only from the explicit rollback or the cleanup path before public writes.
    systemctl start "$old" && wait_old || { echo 'Old PostgreSQL backend failed its health check. Inspect its service.' >&2; return 1; }
    oursite || { echo 'The current Nginx file changed independently; inspect it and the saved site.before.' >&2; return 1; }
    write_site "$record/site.before" && nginx -t && systemctl reload nginx || return 1
    retry old_https --resolve akberimpex.ru:443:127.0.0.1 && retry old_https || return 1
    # Restore only the boot link and drop-in this exact operation installed.
    if [[ -e $record/add-boot && -L $want && $(readlink -f "$want") == "/etc/systemd/system/$new" ]]; then rm -- "$want" || return 1; fi
    if exists "$drop"; then
        cmp -s "$drop" "$record/unit.dropin" || { echo 'Preserving independently edited systemd drop-in.' >&2; return 1; }
        rm -- "$drop" || return 1
    fi
    systemctl daemon-reload || return 1
    if [[ -f $record/new-restart-attempted ]]; then
        systemctl restart "$new" || { echo 'Old public site restored; inspect private staging service separately.' >&2; return 1; }
    fi
    status rolled-back
}
finish() {
    local rc=$?
    trap - EXIT HUP INT TERM
    if (( rc != 0 )) && [[ $active_transaction == true ]]; then
        if [[ $(cat "$record/status") == preparing ]]; then
            echo 'Restoring the old service and its HTTPS routing.' >&2
            restore_old || printf 'Recovery requires inspection. Saved configuration: %s/site.before\n' "$record" >&2
        else
            systemctl start "$old" || echo 'Inspect the original service before rollback.' >&2
            echo "New writes may exist in MongoDB. Inspect the running service before using rollback --preserve-mongo-writes." >&2
        fi
    fi
    rm -rf -- "$scratch"
    exit "$rc"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' HUP TERM
if exists "$state/current"; then
    n=$(cat "$state/current")
    [[ $n =~ ^promotion\.[[:alnum:]]{8}$ && -d $state/$n && ! -L $state/$n && -f $state/$n/status ]] || fail 'Invalid promotion receipt.'
    record=$state/$n
fi

# Register a distinct, peer-authenticated read-only snapshot and isolated Mongo helpers.
verify_new() {
    local base=$1 expected_signup
    shift
    expected_signup=$(sed -n 's/^REGISTRATION_ENABLED=//p' "$record/production.env") || return 1
    [[ $expected_signup == true || $expected_signup == false ]] || return 1
    http "$@" "$base/healthz" | python3 -c 'import json,sys;d=json.load(sys.stdin);sys.exit(0 if d.get("status")=="ok" and d.get("database")=="ok" else 1)' || return 1
    http "$@" "$base/api/public/site" >"$scratch/site.json" &&
      python3 - "$scratch/site.json" "$expected_signup" <<'PY' || return 1
import json,sys
with open(sys.argv[1]) as f: d=json.load(f)
sys.exit(0 if isinstance(d,dict) and isinstance(d.get("settings"),dict) and isinstance(d.get("stats"),dict) and isinstance(d.get("departments"),list) and d.get("registration_enabled") is (sys.argv[2]=="true") else 1)
PY
    for page in ru en admin; do
        http "$@" "$base/$page" >"$scratch/page" && cmp -s "$scratch/page" "$release/frontend/dist/index.html" || return 1
    done
    local asset content_type
    asset=$(python3 - "$release/frontend/dist/index.html" <<'PY'
from html.parser import HTMLParser
import re,sys
class Assets(HTMLParser):
    def handle_starttag(self,tag,attrs):
        if tag=="script":
            src=dict(attrs).get("src","")
            if re.fullmatch(r"/assets/[A-Za-z0-9_.-]+\.js",src):
                print(src); raise SystemExit(0)
Assets().feed(open(sys.argv[1]).read()); sys.exit(1)
PY
    ) || return 1
    content_type=$(http "$@" -o "$scratch/module.js" -w '%{content_type}' "$base$asset") || return 1
    [[ $content_type == *javascript* || $content_type == *ecmascript* ]] && cmp -s "$scratch/module.js" "$release/frontend/dist$asset"
}
if [[ $mode == rollback ]]; then
    [[ -n $record ]] || fail 'No promotion was recorded.'
    phase=$(cat "$record/status")
    [[ $phase != rolled-back ]] || { echo 'Rollback already completed.'; exit 0; }
    if [[ $phase != preparing && ${2:-} != --preserve-mongo-writes ]]; then
        fail 'New submissions or changes may be in MongoDB. Run rollback --preserve-mongo-writes to redirect to the old site while retaining MongoDB separately for reconciliation.'
    fi
    restore_old || fail "Inspect both services and $record/site.before."
    echo 'Old PostgreSQL website is live again. MongoDB was retained. Reconcile newer submissions before any later switch.'
    exit 0
fi

release_sha=$(cat "$dir/release-commit")
[[ $release_sha =~ ^[0-9a-f]{40}$ ]] || fail 'Invalid approved release hash.'
release=/var/www/akber-impex-release-${release_sha:0:12}
runtime_state=akber-impex-live-python-${release_sha:0:12}
runtime_user=akber-live-app
runtime_venv=/var/lib/$runtime_state/venv
runtime_python=$runtime_venv/bin/python

if [[ -n $record ]]; then
    phase=$(cat "$record/status")
    if [[ $phase == live ]]; then
        cmp -s "$site" "$record/site.release" && retry verify_new "$origin" --resolve akberimpex.ru:443:127.0.0.1 && retry verify_new "$origin" ||
            fail 'A recorded release is no longer healthy or its nginx configuration changed. Inspect the release.'
        echo "Already live: $origin"; exit 0
    fi
    [[ $phase == rolled-back ]] || fail "Previous switch is incomplete ($phase). Use the rollback mode or inspect $record."
fi
[[ -f $envfile && ! -L $envfile && $(stat -c '%u:%a' "$envfile") == 0:600 ]] || fail 'Staging environment is missing or is not root-private.'
systemctl is-active --quiet "$old" && health_old || fail 'The old service must be healthy before cutover.'
systemctl is-active --quiet "$new" || fail 'The tested staging service is not running.'
[[ ! -e $drop && ! -L $drop ]] || fail 'The production drop-in name is already in use.'
if exists "$want"; then
    [[ -L $want && $(readlink -f "$want") == "/etc/systemd/system/$new" ]] || fail 'The boot link already points to a different service.'
fi
if getent -s files passwd "$runtime_user" >/dev/null || getent -s files group "$runtime_user" >/dev/null; then
    fail "The reserved transient runtime identity $runtime_user is already a local account."
fi
nginx -t
bash "$dir/build-release.sh"
[[ $(git -C "$release" rev-parse HEAD) == "$release_sha" && -s $release/frontend/dist/index.html ]] || fail 'The reviewed release was not built.'
# Different interpreter from private staging. The unit manager allocates a
# transient unprivileged account and a release-specific persistent directory.
if [[ ! -f $state/python-ready-$release_sha ]]; then
    systemd-run --quiet --wait --pipe --collect -p DynamicUser=yes -p "User=$runtime_user" -p "StateDirectory=$runtime_state" \
        -p StateDirectoryMode=0755 -p UMask=0022 -p ProtectHome=yes -p PrivateTmp=yes \
        -p 'InaccessiblePaths=-/run/postgresql -/var/backups -/var/lib/akber-impex -/var/www/akber-impex -/etc/akber-impex.env' \
        /bin/bash -euc '
            python3.12 -m venv "$1"
            "$1/bin/python" -m pip --disable-pip-version-check --no-cache-dir install -r "$2/backend/requirements.txt"
            cd "$2/backend"
            "$1/bin/python" -c "import argon2,bcrypt,uvicorn,pymongo,app.security"
        ' akber-runtime "$runtime_venv" "$release"
    touch "$state/python-ready-$release_sha"
fi
install -d -m 0755 "$stage/cutover-tools"
install -m 0644 "$dir/migrate-legacy-admins.py" "$stage/cutover-tools/migrate-legacy-admins.py"
mongo_runtime() {
    systemd-run --quiet --wait --pipe --collect -p DynamicUser=yes -p "User=$runtime_user" -p "StateDirectory=$runtime_state" -p StateDirectoryMode=0755 \
        -p "EnvironmentFile=$envfile" -p ProtectSystem=strict -p ProtectHome=yes -p PrivateTmp=yes \
        "$runtime_python" "$@"
}
choice=()
legacy() {
    pguser "$pg/psql" "${pgargs[@]}" -X -qAt -v ON_ERROR_STOP=1 -f - <"$dir/legacy-pg-snapshot.sql" |
        mongo_runtime "$stage/cutover-tools/migrate-legacy-admins.py" "$1" --backend-dir "$release/backend" "${choice[@]}"
}
if legacy check; then :; else
    rc=$?
    if [[ $rc == 3 && -t 0 ]]; then
        printf 'The same administrator email exists on both systems. Keep password from (1) old live site or (2) new staging site? [1/2]: ' >/dev/tty
        read -r selection </dev/tty
        case "$selection" in 1) choice=(--same-email=keep-legacy);; 2) choice=(--same-email=keep-staged);; *) fail 'No password choice recorded.';; esac
        legacy check || fail 'Administrator or data preflight failed.'
    else fail 'Legacy records or credentials require review or migration; the current public website is still running.'; fi
fi
mongo_runtime -c '
import os,sys
from pymongo import MongoClient
try:
    with MongoClient(os.environ["MONGO_URL"],serverSelectionTimeoutMS=6000) as c:
        db=c[os.environ["DB_NAME"]]; db.command("ping")
        counts={k:db[k].count_documents({}) for k in ("users","candidates","jobs","applications","messages","files.files")}
        print("MongoDB record counts: "+", ".join(f"{k}={v}" for k,v in counts.items()))
except Exception: sys.exit("Unable to verify the target MongoDB collections.")
'
wants=network-online.target
if [[ $(systemctl show -p LoadState --value mongod.service) == loaded ]]; then
    mongo_host=$(mongo_runtime -c 'import os;from urllib.parse import urlsplit;print("local" if urlsplit(os.environ["MONGO_URL"]).hostname in ("localhost","127.0.0.1","::1") else "other")')
    if [[ $mongo_host == local ]]; then wants+=' mongod.service'; fi
fi
record=$(mktemp -d "$state/promotion.XXXXXXXX")
cp -p -- "$site" "$record/site.before"
python3 - "$record" "$old_port" "$port" <<'PY'
from pathlib import Path
import re, sys
d=Path(sys.argv[1]); old,new=sys.argv[2:]
s=(d/"site.before").read_text()
p=re.compile(r"(?m)^([ \t]*)proxy_pass[ \t]+http://127\.0\.0\.1:"+re.escape(old)+r";[ \t]*$")
if len(p.findall(s))!=1 or len(re.findall(r"(?m)^\s*proxy_pass\s+",s))!=1: sys.exit("Unexpected AKBER upstream; current nginx file preserved.")
new_site=p.sub(lambda m:m[1]+"proxy_pass http://127.0.0.1:"+new+";",s)
ro_site=p.sub(lambda m:m[1]+"limit_except GET { deny all; }\n"+m[1]+"proxy_pass http://127.0.0.1:"+new+";",s)
(d/"site.release").write_text(new_site); (d/"site.readonly").write_text(ro_site)
PY
registration_enabled=$(http "http://127.0.0.1:$old_port/api/config" | python3 -c '
import json,sys
value=json.load(sys.stdin).get("registration_enabled")
if type(value) is not bool: sys.exit("Cannot read the existing candidate registration setting.")
print(str(value).lower())
')
printf 'CORS_ORIGINS=https://akberimpex.ru\nSEED_DEMO_DATA=false\nREGISTRATION_ENABLED=%s\n' "$registration_enabled" >"$record/production.env"
cat >"$record/unit.dropin" <<EOF
[Unit]
After=network-online.target mongod.service
Wants=$wants
[Service]
WorkingDirectory=$release/backend
User=$runtime_user
Group=$runtime_user
StateDirectory=
StateDirectory=$runtime_state
StateDirectoryMode=0755
ExecStart=
ExecStart=$runtime_venv/bin/uvicorn app.main:app --host 127.0.0.1 --port $port --workers 1 --proxy-headers --forwarded-allow-ips=127.0.0.1 --no-access-log
EnvironmentFile=$record/production.env
Restart=on-failure
RestartSec=3
EOF
status preparing
printf '%s\n' "${record##*/}" >"$state/current.tmp"
mv -T "$state/current.tmp" "$state/current"
active_transaction=true
install -d -m 0755 "$dropdir"
install -m 0644 "$record/unit.dropin" "$drop"
if ! exists "$want"; then touch "$record/add-boot"; systemctl add-wants multi-user.target "$new"; fi
systemctl daemon-reload
touch "$record/new-restart-attempted"
systemctl restart "$new"
ready=false
for _ in {1..30}; do
    if verify_new "http://127.0.0.1:$port" 2>/dev/null; then ready=true; break; fi
    sleep 1
done
[[ $ready == true && $(systemctl show -p WorkingDirectory --value "$new") == "$release/backend" && -L $want ]] || fail 'New service failed its private website, API or boot check.'
cors_status 200 "http://127.0.0.1:$port" || fail 'New service did not accept the public origin in its CORS preflight.'
cmp -s "$site" "$record/site.before" || fail 'The AKBER Nginx file changed during preflight.'
write_site "$record/site.readonly"
nginx -t && systemctl reload nginx || fail 'Could not activate the read-only public validation.'
retry verify_new "$origin" --resolve akberimpex.ru:443:127.0.0.1 && retry verify_new "$origin" ||
    fail 'New pages, JavaScript or MongoDB API failed through local or public HTTPS.'
retry www_redirect --resolve www.akberimpex.ru:443:127.0.0.1 && retry www_redirect || fail 'www did not redirect to the primary HTTPS site.'
retry cors_status 403 "$origin" --resolve akberimpex.ru:443:127.0.0.1 || fail 'Could not confirm the public write freeze.'
systemctl stop "$old"
! systemctl is-active --quiet "$old" || fail 'Old service did not stop for the final data snapshot.'
pguser "$pg/pg_dump" "${pgargs[@]}" --format=custom --no-owner --no-acl --lock-wait-timeout=10s >"$record/old-postgres.dump.partial"
"$pg/pg_restore" --list "$record/old-postgres.dump.partial" >"$record/archive.list"
grep -Eq 'TABLE DATA public users([[:space:]]|$)' "$record/archive.list" || fail 'Invalid PostgreSQL archive. Public routing will be restored.'
mv "$record/old-postgres.dump.partial" "$record/old-postgres.dump"
legacy apply || fail 'Frozen-source data or administrator migration failed.'
legacy verify || fail 'Administrator migration verification failed.'
verify_new "$origin" --resolve akberimpex.ru:443:127.0.0.1 || fail 'HTTPS check failed after administrator preservation.'
cmp -s "$site" "$record/site.readonly" || fail 'The AKBER Nginx site changed during cutover.'
# Independent Nginx reloads can pick up a newly written config immediately.
# Persist the data-protection boundary before placing the writable file on disk.
status write-opening
write_site "$record/site.release"
if ! nginx -t; then
    write_site "$record/site.readonly" || echo 'Inspect the Nginx site immediately.' >&2
    systemctl start "$old" || echo 'Inspect the original service.' >&2
    fail 'Final configuration validation failed; the old service is available for rollback after checking MongoDB writes.'
fi
if ! systemctl reload nginx; then
    # A reload result can be ambiguous. If fresh worker responses show the final
    # config, complete verification. Otherwise restore new read-only service and
    # keep the old service ready; neither database is discarded.
    if ! retry cors_status 200 "$origin" --resolve akberimpex.ru:443:127.0.0.1; then
        write_site "$record/site.readonly" && nginx -t && systemctl reload nginx &&
            retry cors_status 403 "$origin" --resolve akberimpex.ru:443:127.0.0.1 ||
            echo "Inspect Nginx and $record/site.before on the VPS." >&2
        systemctl start "$old" || echo 'Inspect the original service.' >&2
        fail 'Final Nginx reload failed. Inspect new writes and run rollback --preserve-mongo-writes to restore the old public route.'
    fi
fi
retry cors_status 200 "$origin" --resolve akberimpex.ru:443:127.0.0.1 && retry verify_new "$origin" ||
    fail 'Inspect public HTTPS and MongoDB before rollback.' 
status live
active_transaction=false
printf 'Public HTTPS route verified: %s\nAdministrator: %s/admin\nPrivate PostgreSQL backup: %s/old-postgres.dump\n' "$origin" "$origin" "$record"
