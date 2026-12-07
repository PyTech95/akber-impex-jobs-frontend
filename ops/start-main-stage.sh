#!/usr/bin/env bash
# Start the new application privately for review on the existing Ubuntu VPS.
set -Eeuo pipefail
umask 077
fail() { printf 'Stopped: %s\n' "$*" >&2; exit 1; }
[[ $EUID == 0 && -t 0 ]] || fail "Run interactively in the VPS root terminal."
release=/var/www/akber-impex-main-8b7c8b9daa30
state=/var/lib/akber-impex-main-stage
unit=akber-impex-main-stage.service
unitfile=/etc/systemd/system/$unit
port=8151
[[ -s $release/frontend/dist/index.html && -s $release/backend/requirements.txt ]] || fail "Complete prepare-main.sh first."
[[ $(git -C "$release" rev-parse HEAD) == 8b7c8b9daa30d91653dcd7ffc5790ba21fb83f45 ]] || fail "Unexpected staging checkout."
exec 9>/run/lock/akber-impex-main-stage.lock
flock -n 9 || fail "A staging setup is in progress."
if [[ -e $state || -L $state ]]; then
    [[ -d $state && ! -L $state && $(stat -c '%u:%a' "$state") == 0:755 && -f $state/prepared-by-akber ]] || fail "Existing staging directory belongs to another installation."
else
    [[ ! -e $unitfile && ! -L $unitfile ]] || fail "The staging service name is in use."
    [[ $(systemctl show -p LoadState --value "$unit") == not-found ]] || fail "An existing service uses the staging name."
    install -d -m 0755 "$state"
    touch "$state/prepared-by-akber"
fi
if ! systemctl is-active --quiet "$unit" && [[ -n $(ss -Hltn "sport = :$port") ]]; then
    fail "Port 8151 is occupied. The listener was left in place."
fi
if [[ ! -f $state/venv-ready ]]; then
    systemd-run --quiet --wait --pipe --collect --property=DynamicUser=yes \
        --property=StateDirectory=akber-impex-stage-python --property=StateDirectoryMode=0755 \
        --property=UMask=0022 --property=ProtectHome=yes --property=PrivateTmp=yes \
        /bin/bash -ec 'python3.12 -m venv /var/lib/akber-impex-stage-python/venv
          /var/lib/akber-impex-stage-python/venv/bin/pip --disable-pip-version-check --no-cache-dir install -r "$1"' bash "$release/backend/requirements.txt"
    touch "$state/venv-ready"
fi
# DynamicUser's private StateDirectory is readable by root and the service with
# the same StateDirectory. Its Python process does not use the live app's UID.
if [[ ! -f $state/environment ]]; then
    python3 - "$state/environment" <<'PY'
import getpass, os, re, secrets, sys, tempfile, warnings
from pathlib import Path
warnings.simplefilter("error", getpass.GetPassWarning)
path = Path(sys.argv[1])
uri = getpass.getpass("Staging MongoDB URI (Enter for local mongodb://127.0.0.1:27017): ") or "mongodb://127.0.0.1:27017"
if not uri.startswith(("mongodb://", "mongodb+srv://")): sys.exit("Invalid MongoDB URI.")
with open("/dev/tty", "r") as tty:
    print("Fresh staging database name [akber_impex_stage_8b7c8b9]: ", end="", file=sys.stderr, flush=True)
    db_name = tty.readline().strip() or "akber_impex_stage_8b7c8b9"
    if not re.fullmatch(r"akber_impex_stage_[A-Za-z0-9_]{1,35}", db_name):
        sys.exit("Use an isolated database with prefix akber_impex_stage_.")
    print("Staging admin email: ", end="", file=sys.stderr, flush=True)
    email = tty.readline().strip().lower()
if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email): sys.exit("Invalid admin email.")
password = getpass.getpass("New staging admin password (hidden): ")
if password != password.strip() or len(password) < 12 or len(password.encode()) > 72 or password != getpass.getpass("Repeat password: "):
    sys.exit("Password must match, have at least 12 characters and at most 72 UTF-8 bytes, without leading/trailing spaces.")
values = dict(MONGO_URL=uri, DB_NAME=db_name, JWT_SECRET=secrets.token_hex(48),
              ADMIN_EMAIL=email, ADMIN_PASSWORD=password, SEED_DEMO_DATA="false", CORS_ORIGINS="http://localhost:8151")
def quote(value):
    if any(ord(c) < 32 or ord(c) == 127 for c in value): raise SystemExit("Control characters are unsupported.")
    return '"' + value.replace(chr(92), chr(92)*2).replace('"', chr(92)+'"') + '"'
with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as f:
    try:
        for key, value in values.items(): f.write(f"{key}={quote(value)}\n")
        f.flush(); os.fsync(f.fileno()); os.replace(f.name, path)
    finally: Path(f.name).unlink(missing_ok=True)
print("Private staging configuration saved. Staging database:", values["DB_NAME"])
PY
fi
[[ ! -L $state/environment && $(stat -c '%u:%a' "$state/environment") == 0:600 ]] || fail "Staging environment must be private to root."
if [[ ! -f $state/mongo-ready ]]; then
    systemd-run --quiet --wait --pipe --collect --property=DynamicUser=yes \
        --property=StateDirectory=akber-impex-stage-python --property=StateDirectoryMode=0755 \
        --property="EnvironmentFile=$state/environment" --property=ProtectHome=yes \
        /var/lib/akber-impex-stage-python/venv/bin/python -c '
import os, sys
from pymongo import MongoClient
try:
    with MongoClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=5000) as c:
        db = c[os.environ["DB_NAME"]]
        if db.list_collection_names(): sys.exit("This staging database already contains collections. Choose a new empty staging database.")
except Exception:
    sys.exit("Unable to contact or authenticate to the staging database. Check the private staging URI and its database permissions.")
' || fail "Staging database preflight failed. Correct $state/environment privately and rerun."
    touch "$state/mongo-ready"
fi
temp=$(mktemp); trap 'rm -f -- "$temp"' EXIT
cat >"$temp" <<EOF
[Unit]
Description=AKBER IMPEX private main release review
After=network-online.target
[Service]
DynamicUser=yes
StateDirectory=akber-impex-stage-python
StateDirectoryMode=0755
WorkingDirectory=$release/backend
EnvironmentFile=$state/environment
Environment=PYTHONDONTWRITEBYTECODE=1
ExecStart=/var/lib/akber-impex-stage-python/venv/bin/uvicorn app.main:app --host 127.0.0.1 --port $port --workers 1 --no-access-log
UMask=0077
NoNewPrivileges=yes
ProtectHome=yes
ProtectSystem=strict
PrivateTmp=yes
EOF
if [[ -e $unitfile || -L $unitfile ]]; then
    [[ ! -L $unitfile ]] && cmp -s "$temp" "$unitfile" || fail "The staging unit has been customised."
else
    install -m 0644 "$temp" "$unitfile"
fi
systemctl daemon-reload
systemctl start "$unit"
for attempt in {1..25}; do
    if curl --noproxy '*' -fsS --max-time 4 "http://127.0.0.1:$port/api/public/site" 2>/dev/null |
       python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(0 if all(k in d for k in ("settings","departments","stats")) else 1)' 2>/dev/null; then
        curl --noproxy '*' -fsS "http://127.0.0.1:$port/api/health"
        for page in ru en admin; do
            curl --noproxy '*' -fsS -o /dev/null "http://127.0.0.1:$port/$page"
        done
        printf '\nPrivate preview ready on 127.0.0.1:%s. Production routing has not changed.\n' "$port"
        exit 0
    fi
    if systemctl is-failed --quiet "$unit"; then break; fi
    sleep 1
done
fail "Check journalctl -u $unit -n 25 on the VPS and the staging MongoDB credentials. Keep secrets private."
