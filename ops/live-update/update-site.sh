#!/usr/bin/env bash
# Update the existing single-host recruitment service from an immutable Git commit.
set -Eeuo pipefail
umask 077
stop() { echo "Update stopped: $*" >&2; exit 1; }
target=${1:-aafc23b779227e5c2ff98d0a62e374cae7a7d1b7}
[[ $EUID == 0 && $# -le 1 && $target =~ ^[a-f0-9]{40}$ ]] || stop 'Run as root with an optional full main commit SHA.'
dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
unit=akber-impex-main-stage.service
dropdir=/etc/systemd/system/$unit.d
backend_drop=$dropdir/96-akber-app.conf
ui_drop=$dropdir/97-akber-frontend.conf
state=/var/lib/akber-impex-main-cutover
receipt=$state/app-update-$target
origin=https://akberimpex.ru
local_url=http://127.0.0.1:8151
base=/var/www/akber-impex-release
release=$base-${target:0:12}
dist=$release/frontend/dist
public=/var/www/akber-impex-ui-${target:0:12}
py_state=akber-impex-live-python-${target:0:12}
venv=/var/lib/$py_state/venv
exec 9>/run/lock/akber-impex-main-cutover.lock
flock -n 9 || stop 'Another AKBER update is running.'
exec 8>/run/lock/akber-impex-main-stage.lock
flock -n 8 || stop 'The AKBER configuration is being updated.'
ref=$(cat "$state/current")
[[ $ref =~ ^promotion\.[A-Za-z0-9]{8}$ && $(cat "$state/$ref/status") == live ]] || stop 'Expected the live MongoDB deployment.'
tmp=$(mktemp -d /var/www/.akber-update.XXXXXXXX)
pending=false
http() { curl --noproxy '*' --max-time 10 -H 'Cache-Control: no-cache' -fsS "$@"; }
health() { http "$1/healthz" | python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(d.get("database")!="ok" or d.get("status")!="ok")'; }
live_state() {
    local pid
    pid=$(systemctl show -p MainPID --value "$unit") || return 1
    [[ $pid =~ ^[1-9][0-9]*$ ]] || return 1
    python3 -I - "$pid" <<'PY'
import hashlib, os, pathlib, sys
p=pathlib.Path("/proc")/sys.argv[1]
env=dict(item.split(b"=",1) for item in (p/"environ").read_bytes().split(b"\0") if b"=" in item)
keys=[env.get(k) for k in (b"MONGO_URL", b"DB_NAME", b"JWT_SECRET")]
if not all(keys): sys.exit("Missing persistent application environment.")
print(os.readlink(p/"cwd"), hashlib.sha256(b"\0".join(keys)).hexdigest())
PY
}
app_config() {
    local sha=$1 st=akber-impex-live-python-${1:0:12}
    cat <<EOF
# Managed AKBER IMPEX application $sha
[Service]
WorkingDirectory=$base-${sha:0:12}/backend
StateDirectory=
StateDirectory=$st
ExecStart=
ExecStart=/var/lib/$st/venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8151 --workers 1 --proxy-headers --forwarded-allow-ips=127.0.0.1 --no-access-log
EOF
}
ui_config() { printf '# Managed AKBER IMPEX frontend\n[Service]\nEnvironment=FRONTEND_DIST=%s\n' "$1"; }
set_file() {
    local source=$1 dest=$2 staging
    if [[ ! -s $source ]]; then rm -f -- "$dest" || return 1; return 0; fi
    staging=$(mktemp "$dropdir/.akber-override.XXXXXXXX") || return 1
    install -m 0644 "$source" "$staging" && mv -T -- "$staging" "$dest" || { rm -f -- "$staging"; return 1; }
}
matches() { if [[ -s $1 ]]; then [[ -f $2 && ! -L $2 ]] && cmp -s "$1" "$2"; else [[ ! -e $2 && ! -L $2 ]]; fi; }
wait_app() {
    local expected=$1
    for _ in {1..25}; do
        if [[ $(live_state 2>/dev/null) == "$expected" ]] && health "$local_url" 2>/dev/null; then return 0; fi
        sleep 1
    done
    return 1
}
finish() {
    local rc=$?
    trap - EXIT HUP INT TERM
    if [[ $pending == true && $rc != 0 ]]; then
        echo 'Restoring the preceding release.' >&2
        if set_file "$receipt/old96" "$backend_drop" && set_file "$receipt/old97" "$ui_drop" &&
           systemctl daemon-reload && systemctl restart "$unit" && wait_app "$old_live"; then
            echo 'Previous release healthy.' >&2
        else
            printf 'Inspect %s on the VPS. Original overrides: %s\n' "$unit" "$receipt" >&2
        fi
    fi
    rm -rf -- "$tmp"
    exit "$rc"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' HUP TERM
app_config "$target" >"$tmp/new96"
ui_config "$public" >"$tmp/new97"
if [[ ! -d $receipt ]]; then
    current=$(live_state) || stop 'Cannot identify the running application.'
    read -r cwd digest <<<"$current"
    [[ $cwd =~ ^/var/www/akber-impex-release-([a-f0-9]{12})/backend$ && $digest =~ ^[a-f0-9]{64}$ ]] || stop 'Unexpected running backend.'
    old_sha=$(git -C "${cwd%/backend}" rev-parse HEAD)
    [[ $old_sha =~ ^[a-f0-9]{40}$ && $cwd == "$base-${old_sha:0:12}/backend" && $old_sha != "$target" ]] || stop 'Unexpected active source revision.'
    stage=$(mktemp -d "$state/.app-update.XXXXXXXX")
    printf '%s\n' "$current" >"$stage/old-live"
    printf '%s\n' "$old_sha" >"$stage/old-sha"
    : >"$stage/old96"; : >"$stage/old97"
    if [[ -e $backend_drop || -L $backend_drop ]]; then
        [[ ! -L $backend_drop ]] && app_config "$old_sha" | cmp -s - "$backend_drop" || stop 'An independently managed backend override exists.'
        cp -- "$backend_drop" "$stage/old96"
    fi
    old_frontend=${cwd%/backend}/frontend/dist
    if [[ -e $ui_drop || -L $ui_drop ]]; then
        old_frontend=$(sed -n 's/^Environment=FRONTEND_DIST=//p' "$ui_drop")
        [[ ! -L $ui_drop && $old_frontend =~ ^/var/www/akber-impex-ui-[a-f0-9]{12}$ ]] &&
            ui_config "$old_frontend" | cmp -s - "$ui_drop" || stop 'The frontend override has custom settings.'
        cp -- "$ui_drop" "$stage/old97"
    fi
    printf '%s\n' "$old_frontend" >"$stage/old-frontend"
    http "$local_url/api/public/site" | python3 -c 'import json,sys; v=json.load(sys.stdin)["registration_enabled"]; assert type(v) is bool; print(str(v).lower())' >"$stage/signup"
    http "$local_url/api/public/products" | python3 -c 'import json,sys; assert isinstance(json.load(sys.stdin)["categories"],list)'
    mv -T "$stage" "$receipt"
fi
old_sha=$(cat "$receipt/old-sha"); old_live=$(cat "$receipt/old-live"); old_frontend=$(cat "$receipt/old-frontend")
read -r cwd digest <<<"$old_live"
old_st=akber-impex-live-python-${old_sha:0:12}
for pair in "old96:new96:$backend_drop" "old97:new97:$ui_drop"; do
    IFS=: read -r old new dest <<<"$pair"
    matches "$receipt/$old" "$dest" || matches "$tmp/$new" "$dest" || stop "An override changed independently: $dest"
done
bash "$dir/build-release.sh" --main "$target"
[[ $(git -C "$release" rev-parse HEAD) == "$target" ]] || stop 'Unexpected release.'
git -C "$release" merge-base --is-ancestor "$old_sha" "$target" || stop 'Expected a forward update from the active release.'
git -C "${cwd%/backend}" diff --quiet HEAD -- backend || stop 'The preceding backend has local edits.'
git -C "$release" diff --name-only "$old_sha" "$target" -- backend >"$tmp/backend-changes"
while read -r path; do
    case "$path" in backend/app/defaults.py|backend/app/schemas.py|backend/tests/*|'') ;; *) stop "Review backend compatibility first: $path";; esac
done <"$tmp/backend-changes"
if [[ ! -e $public ]]; then
    mkdir -m 0755 "$tmp/public"
    cp -al "$dist/." "$tmp/public/"
    python3 - "$old_frontend/assets" "$tmp/public/assets" <<'PY'
import filecmp, os, re, sys
from pathlib import Path
old,new=map(Path,sys.argv[1:])
os.umask(0o022)
for p in old.rglob("*"):
    if not p.is_file() or p.is_symlink() or not re.search(r"-[\w-]{8,}\.[\w]+$",p.name): continue
    dst=new/p.relative_to(old)
    if dst.exists():
        if not filecmp.cmp(p,dst,shallow=False): sys.exit("Versioned asset collision.")
    else:
        dst.parent.mkdir(parents=True,exist_ok=True)
        os.link(p,dst)
PY
    mv -T "$tmp/public" "$public"
fi
[[ ! -L $public ]] && cmp -s "$public/index.html" "$dist/index.html" || stop 'The prepared frontend differs from the build.'
verify() {
    local url=$1 page item
    health "$url" || return 1
    http "$url/api/public/site" >"$tmp/api" && python3 - "$tmp/api" "$receipt/signup" <<'PY' || return 1
import json,sys
from pathlib import Path
site=json.loads(Path(sys.argv[1]).read_text())
s=site["settings"]
assert site["registration_enabled"] is (Path(sys.argv[2]).read_text().strip()=="true")
assert all(isinstance(s[k],str) for k in ("phone","phone_label_ru","phone_label_en"))
PY
    http "$url/api/public/products" | python3 -c 'import json,sys; assert isinstance(json.load(sys.stdin)["categories"],list)' || return 1
    for page in ru/contact en/contact; do http "$url/$page" | cmp -s - "$dist/index.html" || return 1; done
    while read -r item; do http "$url$item" | cmp -s - "$dist$item" || return 1; done <"$tmp/assets"
}
python3 - "$dist/index.html" >"$tmp/assets" <<'PY'
from html.parser import HTMLParser
from pathlib import Path
import re,sys
class Entries(HTMLParser):
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        value=a.get("src") if tag=="script" and a.get("type")=="module" else a.get("href") if tag=="link" and "stylesheet" in a.get("rel","").split() else None
        if value:
            if not re.fullmatch(r"/assets/[\w.-]+\.(js|css)",value):sys.exit("Unexpected asset path")
            print(value)
Entries().feed(Path(sys.argv[1]).read_text())
PY
grep -Eq '\.js$' "$tmp/assets" && grep -Eq '\.css$' "$tmp/assets" || stop 'Missing built frontend entries.'
new_live="$release/backend $digest"
if [[ ! -f $receipt/confirmed ]] && matches "$tmp/new96" "$backend_drop"; then pending=true; fi
if ! { matches "$tmp/new96" "$backend_drop" && matches "$tmp/new97" "$ui_drop" && [[ $(live_state) == "$new_live" ]] && verify "$local_url"; }; then
    create_venv=false
    if [[ ! -f $receipt/venv-ready ]]; then
        [[ $(live_state || true) != "$new_live" ]] || stop 'Refusing to replace the running application interpreter.'
        create_venv=true
    fi
    systemd-run --quiet --wait --pipe --collect -p DynamicUser=yes -p User=akber-live-app -p "StateDirectory=$old_st $py_state" \
        -p StateDirectoryMode=0755 -p UMask=0022 -p PrivateTmp=yes -p ProtectHome=yes -p ProtectSystem=strict \
        -p "EnvironmentFile=/var/lib/akber-impex-main-stage/environment" -p "EnvironmentFile=$state/$ref/production.env" \
        -p "WorkingDirectory=$release/backend" /bin/bash -euc '
        python3.12 -I -c "import os,sys,hashlib; ks=(b\"MONGO_URL\",b\"DB_NAME\",b\"JWT_SECRET\"); assert hashlib.sha256(bytes(1).join(os.environb[k] for k in ks)).hexdigest()==sys.argv[1]" "$3"
        if [[ $4 == true ]]; then
            python3.12 -m venv "$2"
            from=$("$1/bin/python" -I -c "import sysconfig; print(sysconfig.get_path(\"purelib\"))")
            to=$("$2/bin/python" -I -c "import sysconfig; print(sysconfig.get_path(\"purelib\"))")
            cp -a --reflink=auto "$from/." "$to/"
        fi
        "$2/bin/python" -m pip check
        "$2/bin/python" -c "from app.main import app"
        ' akber-prepare "/var/lib/$old_st/venv" "$venv" "$digest" "$create_venv"
    touch "$receipt/venv-ready"
    pending=true
    set_file "$tmp/new96" "$backend_drop"
    set_file "$tmp/new97" "$ui_drop"
    systemctl daemon-reload
    systemctl restart "$unit"
    wait_app "$new_live" && verify "$local_url" || stop 'New service failed its local checks.'
fi
verify "$origin" || stop 'Public contact page or API check failed.'
touch "$receipt/confirmed"
pending=false
printf 'Contact update live: %s/ru/contact\nEnglish: %s/en/contact\n' "$origin" "$origin"
python3 - "$tmp/api" <<'PY'
import json,sys
from pathlib import Path
phone=json.loads(Path(sys.argv[1]).read_text())["settings"]["phone"]
if "".join(c for c in phone if c.isdigit())=="79623099861": print("Published phone: +7 962 309-98-61")
elif phone: print("Your existing published phone is active. Manage it in /admin/content.")
else: print("The saved phone is blank. To display a number, enter it in /admin/content.")
PY
