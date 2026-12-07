#!/usr/bin/env bash
# Inventory and back up the current PostgreSQL deployment, then build the reviewed
# replacement in its own checkout. This script never starts the replacement app.
set -Eeuo pipefail
umask 077
fail() { echo "Stopped: $*" >&2; exit 1; }
exists() { [[ -e $1 || -L $1 ]]; }

[[ $EUID == 0 ]] || fail "Run as root on the VPS."
repo=https://github.com/PyTech95/akber-impex-jobs-frontend.git
sha=8b7c8b9daa30d91653dcd7ffc5790ba21fb83f45
release=/var/www/akber-impex-main-${sha:0:12}
backupdir=/var/backups/akber-impex-review
state=/var/lib/akber-impex/install-state
exec 9>/run/lock/akber-impex-prepare-main.lock
flock -n 9 || fail "Another preparation is running."
[[ -f $state && ! -L $state && $(stat -c '%u:%a' "$state") == 0:600 ]] || fail "Existing installer receipt $state was not found or is not root-private."
read -r previous_commit pg_cluster pg_port app_port <"$state"
[[ $previous_commit =~ ^[0-9a-f]{40}$ && $pg_cluster =~ ^([0-9]+)/[[:alnum:]_.-]+$ && $pg_port =~ ^[0-9]+$ && $app_port =~ ^[0-9]+$ ]] ||
    fail "Unexpected format in $state."
pg_bin=/usr/lib/postgresql/${pg_cluster%%/*}/bin
for prog in psql pg_dump pg_restore; do [[ -x $pg_bin/$prog ]] || fail "Missing PostgreSQL client $pg_bin/$prog."; done
getent passwd akber_web >/dev/null || fail "The existing akber_web account was not found."
if ! exists "$backupdir"; then install -d -m 0700 "$backupdir"; fi
[[ -d $backupdir && ! -L $backupdir && $(stat -c '%u:%a' "$backupdir") == 0:700 ]] || fail "$backupdir must be a root-owned private directory."

work=$(mktemp -d /var/www/.akber-main-prep.XXXXXXXX)
partial=''
cleanup() {
    if [[ -n $partial ]]; then rm -f -- "$partial"; fi
    rm -rf -- "$work"
}
trap cleanup EXIT
cd /
pg_args=(-h /var/run/postgresql -p "$pg_port" -U akber_web -d akber_impex --no-password)
peer() { runuser -u akber_web -- env PGOPTIONS='-c default_transaction_read_only=on' "$@"; }
printf 'Current service: %s | PostgreSQL: %s on %s | application port: %s\n' "$(systemctl is-active akber-impex.service || true)" "$pg_cluster" "$pg_port" "$app_port"
partial=$(mktemp "$backupdir/.pending.XXXXXXXX")
peer "$pg_bin/pg_dump" "${pg_args[@]}" --format=custom --no-owner --no-acl --lock-wait-timeout=10s >"$partial"
"$pg_bin/pg_restore" --list "$partial" >"$work/archive-list"
[[ -s $partial ]] && grep -Eq 'TABLE DATA public users([[:space:]]|$)' "$work/archive-list" ||
    fail "Expected users table was not found in the archive."
backup="$backupdir/akber-impex-$(date -u +%Y%m%dT%H%M%SZ)-${partial##*.}.dump"
ln -- "$partial" "$backup"
rm -- "$partial"
partial=''
printf 'Private PostgreSQL archive (table list checked): %s\nCurrent record counts:\n' "$backup"
peer "$pg_bin/psql" "${pg_args[@]}" -X -A -t -F ': ' -v ON_ERROR_STOP=1 <<'SQL'
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '60s';
SELECT 'Users', count(*) FROM users
UNION ALL SELECT 'Administrator users', count(*) FROM users WHERE role='admin'
UNION ALL SELECT 'Candidate profiles', count(*) FROM candidates
UNION ALL SELECT 'Jobs', count(*) FROM jobs
UNION ALL SELECT 'Applications', count(*) FROM applications
UNION ALL SELECT 'Stored files', count(*) FROM stored_files
UNION ALL SELECT 'Enquiries', count(*) FROM enquiries
UNION ALL SELECT 'Changed company settings', count(*) FROM settings WHERE
    (key IN ('contact_email','contact_phone','website_url','privacy_email') AND COALESCE(value,'') <> '')
    OR (key='name' AND value IS DISTINCT FROM 'AKBER IMPEX')
    OR (key='city' AND value IS DISTINCT FROM 'Москва, Россия')
    OR key NOT IN ('schema_version','bootstrap_lock','name','city','contact_email','contact_phone','website_url','privacy_email');
COMMIT;
SQL

mongo_service=$(systemctl is-active mongod.service 2>/dev/null || true)
printf 'Local MongoDB service (mongod): %s\n' "${mongo_service:-unknown}"
if command -v mongosh >/dev/null && command -v timeout >/dev/null; then
    if HOME="$work" MONGOSH_DISABLE_TELEMETRY=1 timeout 8s mongosh --norc --quiet 'mongodb://127.0.0.1:27017/admin?directConnection=true&serverSelectionTimeoutMS=2500' --eval 'quit(db.runCommand({ping:1}).ok===1?0:1)' >/dev/null 2>&1; then
        echo 'MongoDB responded to a local ping on 27017.'
    else
        echo 'Local MongoDB ping unconfirmed. A working database must be configured for staging.'
    fi
fi

# Always use a separate checked-out commit. Never pull over the live project.
if ! exists "$release"; then
    ( umask 022
      git init -q "$work/source"
      git -C "$work/source" remote add origin "$repo"
      git -C "$work/source" -c core.hooksPath=/dev/null fetch --no-tags --depth=1 -q origin "$sha"
      git -C "$work/source" -c core.hooksPath=/dev/null -c advice.detachedHead=false checkout -q --detach FETCH_HEAD
    )
    [[ $(git -C "$work/source" rev-parse HEAD) == "$sha" ]] || fail "Fetched an unexpected commit."
    mv -T "$work/source" "$release"
fi
[[ -d $release && ! -L $release && $(stat -c %u "$release") == 0 && -d $release/.git && ! -L $release/.git ]] || fail "Inspect existing checkout $release."
[[ $(git -C "$release" remote get-url origin) == "$repo" && $(git -C "$release" rev-parse HEAD) == "$sha" ]] ||
    fail "A different release already exists at $release."
git -C "$release" diff --quiet HEAD -- || fail "Tracked source files in the staging checkout were edited."
printf 'Reviewed source: %s at %s\n' "$sha" "$release"

assets="$release/frontend/dist"
receipt="$release/.git/akber-frontend-sha256"
manifest() { (cd "$1" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum); }
if exists "$assets"; then
    [[ -d $assets && ! -L $assets && -f $receipt && ! -L $receipt && -s $assets/index.html ]] ||
        fail "An unrecognised build already exists at $assets. It was preserved."
    [[ -z $(find "$assets" ! -type f ! -type d -print -quit) ]] || fail "Unexpected special files in the staging build."
    manifest "$assets" >"$work/current-manifest"
    cmp -s "$receipt" "$work/current-manifest" || fail "Staged assets differ from the recorded build."
    echo "Staged frontend verified: $assets"
    exit 0
fi

# The build user cannot traverse a private root/NVM installation. Accept an
# already-installed shared Node distribution without altering its permissions.
build_path="${AKBER_NODE_DIR:+$AKBER_NODE_DIR:}/usr/local/bin:/usr/bin:/bin"
node=$(PATH="$build_path" command -v node) || fail "Install shared Node 22.12+ or set AKBER_NODE_DIR to its shared bin directory."
npm=$(PATH="$build_path" command -v npm) || fail "npm is missing from the shared Node installation."
[[ -x $node && -x $npm ]] || fail "Check that the shared Node and npm executables are installed."
"$node" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit((a===20&&b>=19)||(a===22&&b>=12)||a>22?0:1)' ||
    fail "Vite requires Node 20.19+ on the 20.x line, or 22.12+; set AKBER_NODE_DIR to a compatible shared installation."
printf 'Building with %s and npm in %s\n' "$("$node" -v)" "$(dirname "$npm")"
# Never give npm or its hooks the live Linux identity, its database socket, or
# writable production files. Only the tar of compiled frontend assets goes out.
systemd-run --quiet --wait --pipe --collect \
    -p DynamicUser=yes -p PrivateTmp=yes -p ProtectSystem=strict -p ProtectHome=yes \
    -p NoNewPrivileges=yes -p 'IPAddressDeny=localhost' -p 'IPAddressAllow=127.0.0.53/32 127.0.0.54/32' -p 'InaccessiblePaths=-/run/postgresql -/var/backups -/var/lib/akber-impex -/var/www/akber-impex -/etc/akber-impex.env' \
    /bin/bash -euc '
        set -o pipefail
        export PATH="$3"
        build=$(mktemp -d)
        trap '\''rm -rf -- "$build"'\'' EXIT
        export HOME="$build/home" npm_config_cache="$build/cache"
        mkdir -m 700 "$HOME"
        git -c safe.directory="$1" -C "$1" archive "$2" frontend | tar -xf - -C "$build"
        cd "$build/frontend"
        npm ci --ignore-scripts --include=dev --no-audit --no-fund >&2
        npm run check:i18n >&2
        VITE_API_URL= npm run build >&2
        test -s dist/index.html
        tar -cf - -C dist .
    ' akber-build "$release" "$sha" "$build_path" >"$work/assets.tar"

# Unpack regular files only, applying our own permissions and never following
# links from the dependency process. A complete build appears in one rename.
mkdir -m 0755 "$work/dist"
python3 - "$work/assets.tar" "$work/dist" <<'PY'
from pathlib import Path, PurePosixPath
import os, shutil, sys, tarfile
dest = Path(sys.argv[2])
os.umask(0o022)
with tarfile.open(sys.argv[1], "r:") as archive:
    for entry in archive:
        name = PurePosixPath(entry.name)
        if name.is_absolute() or ".." in name.parts or not (entry.isfile() or entry.isdir()):
            raise SystemExit("Unexpected entry in compiled frontend archive")
        path = dest.joinpath(*name.parts)
        if entry.isdir():
            path.mkdir(mode=0o755, exist_ok=True, parents=True)
        else:
            path.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
            with archive.extractfile(entry) as source, path.open("xb") as target:
                shutil.copyfileobj(source, target)
PY
[[ -s $work/dist/index.html ]] || fail "Compiled site is missing index.html."
manifest "$work/dist" >"$work/manifest"
install -m 0600 "$work/manifest" "$receipt"
mv -T "$work/dist" "$assets"
printf 'Frontend staged: %s\nCurrent website is still served by its original service.\n' "$assets"
