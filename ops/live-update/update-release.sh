#!/usr/bin/env bash
# Install the product-catalogue release on the already-live MongoDB application.
set -Eeuo pipefail
umask 077
fail() { printf 'Update stopped: %s\n' "$*" >&2; exit 1; }
[[ $EUID == 0 && $# == 0 ]] || fail "Run this script without arguments in the VPS root terminal."

target=dfa4fad7cdfb6388c67e94ee1e52f0efa9144148
before=7b0cefc72492ea48dbd4c92fe8d7047dfc54b85d
unit=akber-impex-main-stage.service
user=akber-live-app
origin=https://akberimpex.ru
dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
state=/var/lib/akber-impex-main-cutover
base=/var/www/akber-impex-release
previous=$base-${before:0:12}
release=$base-${target:0:12}
old_state=akber-impex-live-python-${before:0:12}
new_state=akber-impex-live-python-${target:0:12}
interpreter=/var/lib/$new_state/venv/bin/python
dropdir=/etc/systemd/system/$unit.d
drop=$dropdir/95-akber-catalogue.conf
envfile=/var/lib/akber-impex-main-stage/environment

exec 9>/run/lock/akber-impex-main-cutover.lock
flock -n 9 || fail "Another production update is running."
exec 8>/run/lock/akber-impex-main-stage.lock
flock -n 8 || fail "The AKBER service configuration is being updated."
record_name=$(cat "$state/current")
[[ $record_name =~ ^promotion\.[A-Za-z0-9]{8}$ ]] || fail "Unexpected production receipt."
record=$state/$record_name
[[ $(cat "$record/status") == live ]] || fail "This command needs the existing live MongoDB deployment."
cmp -s "$record/unit.dropin" "$dropdir/90-akber-production.conf" || fail "The original application unit configuration has changed."
[[ -f $envfile && -f $record/production.env ]] || fail "Live application settings could not be located."
signup=$(sed -n 's/^REGISTRATION_ENABLED=//p' "$record/production.env")
[[ $signup == false || $signup == true ]] || fail "Could not read the existing signup setting."
[[ -L /etc/systemd/system/multi-user.target.wants/$unit ]] || fail "The live service boot link is missing."

tmp=$(mktemp -d)
pending=false
temp_drop=
http() { curl --noproxy '*' --max-time 10 --header 'Cache-Control: no-cache' -fsS "$@"; }
health() {
    http "$1/healthz" | python3 -c 'import json, sys; d=json.load(sys.stdin); sys.exit(0 if d.get("status")=="ok" and d.get("database")=="ok" else 1)'
}
wait_health() {
    for _ in {1..30}; do
        if health "$1" 2>/dev/null; then return 0; fi
        sleep 1
    done
    health "$1"
}
running_directory() {
    local pid
    pid=$(systemctl show --value -p MainPID "$unit") || return 1
    [[ $pid =~ ^[1-9][0-9]*$ ]] && readlink -f "/proc/$pid/cwd"
}
runtime_identity() {
    local pid value
    pid=$(systemctl show --value -p MainPID "$unit") || return 1
    [[ $pid =~ ^[1-9][0-9]*$ ]] || return 1
    value=$(python3 -I - "$pid" <<'PY_ID'
from hashlib import sha256
from pathlib import Path
import sys
env = dict(item.split(b"=", 1) for item in Path(f"/proc/{sys.argv[1]}/environ").read_bytes().split(bytes(1)) if b"=" in item)
keys = (b"MONGO_URL", b"DB_NAME", b"JWT_SECRET")
if not all(env.get(key) for key in keys):
    sys.exit("The live service lacks its persistent database or session configuration.")
print(sha256(bytes(1).join(env[key] for key in keys)).hexdigest())
PY_ID
    ) || return 1
    [[ $pid == "$(systemctl show --value -p MainPID "$unit")" ]] || return 1
    printf '%s\n' "$value"
}
finish() {
    local result=$?
    trap - EXIT INT HUP TERM
    if [[ $pending == true && $result != 0 ]]; then
        if cmp -s "$drop" "$tmp/override"; then
            printf 'Restoring the preceding AKBER application release.\n' >&2
            if rm -- "$drop" && systemctl daemon-reload && systemctl restart "$unit" &&
               wait_health http://127.0.0.1:8151 && [[ $(running_directory) == "$previous/backend" ]]; then
                printf 'Previous release is serving the existing MongoDB database again.\n' >&2
            else
                printf 'Recovery requires checking systemctl status %s on the VPS.\n' "$unit" >&2
            fi
        fi
    fi
    if [[ -n $temp_drop ]]; then rm -f -- "$temp_drop"; fi
    rm -rf -- "$tmp"
    exit "$result"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' HUP TERM

cat >"$tmp/override" <<EOF
# Managed AKBER IMPEX catalogue release $target
[Service]
WorkingDirectory=$release/backend
StateDirectory=
StateDirectory=$new_state
ExecStart=
ExecStart=$interpreter -m uvicorn app.main:app --host 127.0.0.1 --port 8151 --workers 1 --proxy-headers --forwarded-allow-ips=127.0.0.1 --no-access-log
EOF

# An exact existing override can be resumed after a disconnected terminal.
installed=false
if [[ -e $drop || -L $drop ]]; then
    [[ ! -L $drop ]] && cmp -s "$drop" "$tmp/override" || fail "A different override already uses $drop."
    installed=true
else
    [[ $(running_directory) == "$previous/backend" ]] && health http://127.0.0.1:8151 ||
        fail "Expected the currently deployed AKBER MongoDB application."
fi
identity_receipt=$state/catalogue-identity-$target
if [[ $(running_directory || true) == "$previous/backend" ]]; then
    expected_identity=$(runtime_identity) || fail "Could not identify the active database and session configuration."
    printf '%s\n' "$expected_identity" >"$identity_receipt.tmp"
    mv -T -- "$identity_receipt.tmp" "$identity_receipt"
elif [[ $installed == true && -f $identity_receipt ]]; then
    expected_identity=$(cat "$identity_receipt")
else
    fail "Could not confirm the previous live database configuration."
fi
[[ $expected_identity =~ ^[0-9a-f]{64}$ ]] || fail "Invalid runtime identity receipt."
bash "$dir/build-release.sh" --main "$target"
[[ $(git -C "$release" rev-parse HEAD) == "$target" && -s $release/frontend/dist/index.html ]] ||
    fail "The new frontend build could not be confirmed."
cmp -s "$previous/backend/requirements.txt" "$release/backend/requirements.txt" ||
    fail "Python requirements changed; this offline runtime copy only supports identical dependencies."

verify() {
    local url=$1 page entry status_code
    health "$url" || return 1
    http "$url/api/public/products" | python3 -c '
import json,sys
categories=json.load(sys.stdin).get("categories")
sys.exit(0 if isinstance(categories,list) and all(isinstance(c,dict) and isinstance(c.get("products"),list) for c in categories) else 1)' || return 1
    http "$url/api/public/site" | python3 -c '
import json,sys
s=json.load(sys.stdin)
sys.exit(0 if s.get("registration_enabled") is (sys.argv[1]=="true") and isinstance(s.get("settings"),dict) else 1)' "$signup" || return 1
    for page in ru en ru/products en/products admin/products; do
        http "$url/$page" >"$tmp/response" && cmp -s "$tmp/response" "$release/frontend/dist/index.html" || return 1
    done
    entry=$(python3 - "$release/frontend/dist/index.html" <<'PY'
from html.parser import HTMLParser
from pathlib import Path
import re, sys
class Entry(HTMLParser):
    def handle_starttag(self, tag, attrs):
        src = dict(attrs).get("src", "")
        if tag == "script" and re.fullmatch(r"/assets/[A-Za-z0-9_.-]+\.js", src):
            print(src)
            raise SystemExit(0)
Entry().feed(Path(sys.argv[1]).read_text())
sys.exit(1)
PY
    ) || return 1
    http "$url$entry" >"$tmp/module" && cmp -s "$tmp/module" "$release/frontend/dist$entry" || return 1
    status_code=$(curl --noproxy '*' -sS --max-time 10 -o /dev/null -w '%{http_code}' "$url/api/admin/product-categories") || return 1
    [[ $status_code == 401 || $status_code == 403 ]]
}
if [[ $installed == true && $(running_directory) == "$release/backend" ]] && verify http://127.0.0.1:8151; then
    [[ $(runtime_identity) == "$expected_identity" ]] || fail "The running database/session configuration changed."
    verify "$origin" || fail "The installed release passed local checks; inspect public HTTPS routing."
    printf 'Products update already live: %s/ru/products\n' "$origin"
    exit 0
fi

# Reuse the exact installed dependency versions without downloads or changes to
# the running venv. Each release has its own StateDirectory and interpreter.
runtime_properties=(-p DynamicUser=yes -p "User=$user" -p StateDirectoryMode=0755
                    -p ProtectHome=yes -p ProtectSystem=strict -p PrivateTmp=yes -p NoNewPrivileges=yes)
if [[ ! -f $state/python-ready-$target ]]; then
    systemd-run --quiet --wait --pipe --collect "${runtime_properties[@]}" \
        -p "StateDirectory=$old_state $new_state" -p UMask=0022 \
        /bin/bash -euc '
            old=$1
            new=$2
            "$old/bin/python" -I -c "import sys; assert sys.version_info[:2] == (3, 12)"
            python3.12 -m venv "$new"
            from=$("$old/bin/python" -I -c "import sysconfig; print(sysconfig.get_path(\"purelib\"))")
            to=$("$new/bin/python" -I -c "import sysconfig; print(sysconfig.get_path(\"purelib\"))")
            cp -a --reflink=auto "$from/." "$to/"
            "$new/bin/python" -m pip check
            "$new/bin/python" -I -c "import argon2,bcrypt,fastapi,pymongo,uvicorn"
        ' akber-catalogue-runtime "/var/lib/$old_state/venv" "/var/lib/$new_state/venv"
    touch "$state/python-ready-$target"
fi
systemd-run --quiet --wait --pipe --collect "${runtime_properties[@]}" \
    -p "StateDirectory=$new_state" -p "WorkingDirectory=$release/backend" \
    -p "EnvironmentFile=$envfile" -p "EnvironmentFile=$record/production.env" \
    "$interpreter" - "$release/backend" "$expected_identity" <"$dir/prepare-catalogue.py"

pending=true
if [[ $installed == false ]]; then
    temp_drop=$(mktemp "$dropdir/.akber-catalogue.XXXXXXXX")
    install -m 0644 "$tmp/override" "$temp_drop"
    mv -T -- "$temp_drop" "$drop"
    temp_drop=
fi
systemctl daemon-reload
systemctl restart "$unit"
wait_health http://127.0.0.1:8151 && [[ $(running_directory) == "$release/backend" && $(runtime_identity) == "$expected_identity" ]] &&
    verify http://127.0.0.1:8151 || fail "The catalogue release did not pass the local service checks."
verify "$origin" || fail "The public site did not serve the updated catalogue."
pending=false
printf 'Products update live: %s/ru/products\nEnglish: %s/en/products\nAdmin: %s/admin/products\n' "$origin" "$origin" "$origin"
