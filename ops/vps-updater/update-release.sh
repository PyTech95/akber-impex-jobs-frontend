#!/usr/bin/env bash
# Update the existing single-host recruitment service from an immutable Git commit.
set -Eeuo pipefail
umask 077
stop() { echo "Update stopped: $*" >&2; exit 1; }
target=${1:-}
[[ $EUID == 0 && $# == 1 && $target =~ ^[a-f0-9]{40}$ ]] || stop 'Use the installed akber-update command.'
dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
unit=akber-impex-main-stage.service
dropdir=/etc/systemd/system/$unit.d
backend_drop=$dropdir/96-akber-app.conf
ui_drop=$dropdir/97-akber-frontend.conf
state=/var/lib/akber-impex-main-cutover
receipt=$state/universal-update-$target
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
        if { matches "$receipt/old96" "$backend_drop" || matches "$tmp/new96" "$backend_drop"; } &&
           { matches "$receipt/old97" "$ui_drop" || matches "$tmp/new97" "$ui_drop"; } &&
           set_file "$receipt/old96" "$backend_drop" && set_file "$receipt/old97" "$ui_drop" &&
           systemctl daemon-reload && systemctl restart "$unit" && wait_app "$old_live"; then
            clear_inflight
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
verify() {
    local url=$1 page item
    health "$url" || return 1
    http "$url/api/public/site" >"$tmp/api" && python3 - "$tmp/api" "${expected_signup:-}" <<'PY' || return 1
import json,sys
from pathlib import Path
site=json.loads(Path(sys.argv[1]).read_text())
s=site["settings"]
assert type(site["registration_enabled"]) is bool
if sys.argv[2]: assert site["registration_enabled"] is (sys.argv[2]=="true")
assert isinstance(s,dict)
PY
    for page in ru en admin; do http "$url/$page" | cmp -s - "$dist/index.html" || return 1; done
    while read -r item; do http "$url$item" | cmp -s - "$dist$item" || return 1; done <"$tmp/assets"
}
read_assets() {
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
grep -Eq '\.js$' "$tmp/assets" && grep -Eq '\.css$' "$tmp/assets" || return 1
}

inflight=$state/universal-update-inflight
clear_inflight() {
    if [[ -f $inflight && $(cat "$inflight") == "$target" ]]; then rm -- "$inflight"; fi
}
# A previous session may have lost power after one of the two override writes.
# If main advanced in the meantime, restore the last known-good unit first.
if [[ -f $inflight ]]; then
    abandoned=$(cat "$inflight")
    [[ $abandoned =~ ^[0-9a-f]{40}$ ]] || stop 'Invalid in-progress release record.'
    if [[ $abandoned != "$target" ]]; then
        saved=$state/universal-update-$abandoned
        if [[ ! -f $saved/confirmed ]]; then
            [[ -f $saved/old96 && -f $saved/old97 && -s $saved/old-live ]] || stop 'Incomplete recovery receipt.'
            app_config "$abandoned" >"$tmp/interrupted96"
            ui_config "/var/www/akber-impex-ui-${abandoned:0:12}" >"$tmp/interrupted97"
            for pair in "old96:interrupted96:$backend_drop" "old97:interrupted97:$ui_drop"; do
                IFS=: read -r old new dest <<<"$pair"
                matches "$saved/$old" "$dest" || matches "$tmp/$new" "$dest" || stop 'An override changed independently after interruption.'
            done
            echo 'Recovering the previous production release before applying the new one.'
            set_file "$saved/old96" "$backend_drop"
            set_file "$saved/old97" "$ui_drop"
            systemctl daemon-reload
            systemctl restart "$unit"
            wait_app "$(cat "$saved/old-live")" || stop 'Inspect the recovered service before retrying.'
        fi
        rm -- "$inflight"
    fi
fi
current=$(live_state || true)
if [[ ${current%% *} == "$release/backend" && -f $dist/index.html &&
      ( ! -d $receipt || -f $receipt/confirmed ) ]]; then
    read_assets && verify "$local_url" && verify "$origin" || stop 'The current release did not pass website, asset or database checks.'
    clear_inflight
    printf 'Already up to date: %.12s  %s\n' "$target" "$origin"
    exit 0
fi
app_config "$target" >"$tmp/new96"
ui_config "$public" >"$tmp/new97"
if [[ ! -d $receipt ]]; then
    current=$(live_state) || stop 'Cannot identify the running application.'
    read -r cwd digest <<<"$current"
    [[ $cwd =~ ^/var/www/akber-impex-release-([a-f0-9]{12})/backend$ && $digest =~ ^[a-f0-9]{64}$ ]] || stop 'Unexpected running backend.'
    old_sha=$(git -C "${cwd%/backend}" rev-parse HEAD)
    [[ $old_sha =~ ^[a-f0-9]{40}$ && $cwd == "$base-${old_sha:0:12}/backend" ]] || stop 'Unexpected active source revision.'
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
        # Retain the immediately preceding release's original hashed chunks,
        # rather than accumulating every historical bundle in each new release.
        original_dist=$base-${old_frontend##*-}/frontend/dist
        if [[ -d $original_dist/assets ]] && cmp -s "$original_dist/index.html" "$old_frontend/index.html"; then
            old_frontend=$original_dist
        fi
    fi
    printf '%s\n' "$old_frontend" >"$stage/old-frontend"
    http "$local_url/api/public/site" | python3 -c 'import json,sys; v=json.load(sys.stdin)["registration_enabled"]; assert type(v) is bool; print(str(v).lower())' >"$stage/signup"
    mv -T "$stage" "$receipt"
fi
old_sha=$(cat "$receipt/old-sha"); old_live=$(cat "$receipt/old-live"); old_frontend=$(cat "$receipt/old-frontend")
read -r cwd digest <<<"$old_live"
# A retry after a clean rollback may follow a deliberate key rotation.
# Refresh the baseline only when the old service and both original overrides
# are in effect. Never change the expected database identity mid-switch.
if [[ ! -e $inflight && ${current%% *} == "$cwd" && $old_sha != "$target" ]] &&
   matches "$receipt/old96" "$backend_drop" && matches "$receipt/old97" "$ui_drop"; then
    old_live=$current
    read -r cwd digest <<<"$old_live"
    printf '%s\n' "$old_live" >"$receipt/old-live.tmp" && mv -T "$receipt/old-live.tmp" "$receipt/old-live"
    http "$local_url/api/public/site" | python3 -c 'import json,sys; v=json.load(sys.stdin)["registration_enabled"]; assert type(v) is bool; print(str(v).lower())' >"$receipt/signup.tmp"
    mv -T "$receipt/signup.tmp" "$receipt/signup"
fi
old_st=akber-impex-live-python-${old_sha:0:12}
for pair in "old96:new96:$backend_drop" "old97:new97:$ui_drop"; do
    IFS=: read -r old new dest <<<"$pair"
    matches "$receipt/$old" "$dest" || matches "$tmp/$new" "$dest" || stop "An override changed independently: $dest"
done
bash "$dir/build-release.sh" --main "$target"
[[ $(git -C "$release" rev-parse HEAD) == "$target" ]] || stop 'Unexpected release.'
git -C "$release" merge-base --is-ancestor "$old_sha" "$target" || stop 'Expected a forward update from the active release.'
git -C "${cwd%/backend}" diff --quiet HEAD -- backend || stop 'The preceding backend has local edits.'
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
expected_signup=$(cat "$receipt/signup")
read_assets || stop 'Missing built frontend entries.'
new_live="$release/backend $digest"
if [[ ! -f $receipt/confirmed ]] && matches "$tmp/new96" "$backend_drop"; then pending=true; fi
if ! { matches "$tmp/new96" "$backend_drop" && matches "$tmp/new97" "$ui_drop" && [[ $(live_state) == "$new_live" ]] && verify "$local_url"; }; then
    # Verify the effective service environment separately. Dependency installation
    # and import checks never receive the production secrets.
    systemd-run --quiet --wait --pipe --collect -p DynamicUser=yes -p PrivateNetwork=yes \
        -p ProtectHome=yes -p ProtectSystem=strict -p NoNewPrivileges=yes \
        -p "EnvironmentFile=/var/lib/akber-impex-main-stage/environment" -p "EnvironmentFile=$state/$ref/production.env" \
        /usr/bin/python3 -I -c '
import hashlib, os, sys
keys = [os.environb.get(k) for k in (b"MONGO_URL", b"DB_NAME", b"JWT_SECRET")]
if not all(keys) or hashlib.sha256(bytes(1).join(keys)).hexdigest() != sys.argv[1]:
    sys.exit("The database or session settings differ from the running app.")
' "$digest"
    if [[ ! -f $receipt/venv-ready && $old_sha != "$target" ]]; then
        [[ $(live_state || true) != "$new_live" ]] || stop 'The requested interpreter is in use.'
        bash "$dir/prepare-runtime.sh" "$old_sha" "$target"
        touch "$receipt/venv-ready"
    fi
    for pair in "old96:new96:$backend_drop" "old97:new97:$ui_drop"; do
        IFS=: read -r old new dest <<<"$pair"
        matches "$receipt/$old" "$dest" || matches "$tmp/$new" "$dest" || stop 'An override changed while building.'
    done
    latest_state=$(live_state || true)
    [[ $latest_state == "$old_live" || $latest_state == "$new_live" ||
       ( -e $inflight && -z $latest_state ) ]] || stop 'The running app changed while preparing the release.'
    printf '%s\n' "$target" >"$inflight.tmp"
    mv -T "$inflight.tmp" "$inflight"
    pending=true
    set_file "$tmp/new96" "$backend_drop"
    set_file "$tmp/new97" "$ui_drop"
    systemctl daemon-reload
    systemctl restart "$unit"
    wait_app "$new_live" && verify "$local_url" || stop 'New service failed its local checks.'
fi
verify "$origin" || stop 'The public website or API did not pass verification.'
touch "$receipt/confirmed"
pending=false
clear_inflight
printf 'AKBER update live: %.12s  %s\n' "$target" "$origin"
