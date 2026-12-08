#!/usr/bin/env bash
# Serve the frontend from a pinned main commit with the current compatible backend.
set -Eeuo pipefail
umask 077
fail() { printf 'Frontend update stopped: %s\n' "$*" >&2; exit 1; }
[[ $EUID == 0 && $# -le 1 ]] || fail 'Run as root, optionally supplying a full main commit SHA.'
map_commit=dd29c1566187094283e20cc93dc34dcdee2360a8
target=${1:-$map_commit}
[[ $target =~ ^[0-9a-f]{40}$ ]] || fail 'Supply a full lowercase Git commit SHA.'
dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
unit=akber-impex-main-stage.service
drop=/etc/systemd/system/$unit.d/97-akber-frontend.conf
origin=https://akberimpex.ru
loopback=http://127.0.0.1:8151
root=/var/www
release=$root/akber-impex-release-${target:0:12}
dist=$release/frontend/dist
served=$root/akber-impex-ui-${target:0:12}
receipts=/var/lib/akber-impex-main-cutover
receipt=$receipts/frontend-$target
exec 9>/run/lock/akber-impex-main-cutover.lock
flock -n 9 || fail 'Another AKBER update is in progress.'

backend=$(systemctl show -p WorkingDirectory --value "$unit")
[[ $backend =~ ^/var/www/akber-impex-release-[0-9a-f]{12}/backend$ ]] || fail 'Could not identify the running release.'
tmp=$(mktemp -d "$root/.akber-frontend-XXXXXXXX")
pending=false
http() { curl --noproxy '*' --max-time 10 -H 'Cache-Control: no-cache' -fsS "$@"; }
api() {
    http "$1/healthz" | python3 -c 'import json,sys; d=json.load(sys.stdin);sys.exit(not(d.get("status")=="ok" and d.get("database")=="ok"))' &&
    http "$1/api/public/products" | python3 -c 'import json,sys;sys.exit(not isinstance(json.load(sys.stdin).get("categories"),list))'
}
atomic_drop() {
    local change
    change=$(mktemp "$(dirname "$drop")/.akber-frontend-XXXXXXXX") || return 1
    install -m 0644 "$1" "$change" && mv -T "$change" "$drop" || { rm -f -- "$change"; return 1; }
}
finish() {
    local rc=$?
    trap - EXIT INT TERM HUP
    if [[ $pending == true && $rc != 0 ]] && cmp -s "$drop" "$tmp/new.conf"; then
        printf 'Restoring the preceding frontend.\n' >&2
        if { if [[ -s $receipt/previous.conf ]]; then atomic_drop "$receipt/previous.conf"; else rm -- "$drop"; fi; } &&
           systemctl daemon-reload && systemctl restart "$unit"; then
            for _ in {1..20}; do if api "$loopback" 2>/dev/null; then break; fi; sleep 1; done
            api "$loopback" || printf 'Check service status on the VPS.\n' >&2
        else
            printf 'Inspect %s and %s/previous.conf on the VPS.\n' "$unit" "$receipt" >&2
        fi
    fi
    rm -rf -- "$tmp"
    exit "$rc"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

make_drop() { printf '# Managed AKBER IMPEX frontend\n[Service]\nEnvironment=FRONTEND_DIST=%s\n' "$1"; }
make_drop "$served" >"$tmp/new.conf"
previous_source=${backend%/backend}/frontend/dist
if [[ -e $drop || -L $drop ]]; then
    [[ -f $drop && ! -L $drop && $(stat -c %u "$drop") == 0 ]] || fail 'Unexpected frontend override.'
    previous=$(sed -n 's/^Environment=FRONTEND_DIST=//p' "$drop")
    [[ $previous =~ ^/var/www/akber-impex-ui-([0-9a-f]{12})$ ]] || fail 'Another frontend configuration uses this override.'
    previous_source=$root/akber-impex-release-${BASH_REMATCH[1]}/frontend/dist
    make_drop "$previous" | cmp -s - "$drop" || fail 'The frontend override was customized.'
fi
api "$loopback" || fail 'The existing application must serve the catalogue and a healthy database.'
for checkout in "$root/akber-impex" "${backend%/backend}"; do
    [[ -d $checkout/.git ]] || continue
    old_origin=$(git -C "$checkout" config --local --get remote.origin.url) || continue
    case "$old_origin" in
        https://github.com/PyTech95/akber-impex-jobs-frontend|https://github.com/PyTech95/akber-impex-jobs-frontend.git)
            git -C "$checkout" remote set-url origin https://github.com/PyTech95/akberimpex.git ;;
        git@github.com:PyTech95/akber-impex-jobs-frontend|git@github.com:PyTech95/akber-impex-jobs-frontend.git)
            git -C "$checkout" remote set-url origin git@github.com:PyTech95/akberimpex.git ;;
    esac
done
bash "$dir/build-release.sh" --main "$target"
current_tree=$(git -C "${backend%/backend}" rev-parse HEAD:backend)
target_tree=$(git -C "$release" rev-parse HEAD:backend)
[[ $current_tree == "$target_tree" ]] || fail 'This commit needs a backend deployment as well.'
git -C "${backend%/backend}" diff --quiet HEAD -- backend || fail 'The active backend has local edits.'
[[ $(git -C "$release" rev-parse HEAD) == "$target" ]] || fail 'Unexpected frontend checkout.'

python3 - "$dist/index.html" >"$tmp/entries" <<'PY'
from html.parser import HTMLParser
from pathlib import Path
import re, sys
class Entries(HTMLParser):
    def handle_starttag(self, tag, items):
        a = dict(items)
        if tag == "script" and a.get("type") == "module":
            self.output("js", a.get("src", ""))
        if tag == "link" and "stylesheet" in a.get("rel", "").split():
            self.output("css", a.get("href", ""))
    def output(self, kind, path):
        if not re.fullmatch(r"/assets/[A-Za-z0-9_.-]+\." + kind, path):
            sys.exit("Unexpected frontend asset URL")
        print(kind, path)
Entries().feed(Path(sys.argv[1]).read_text())
PY
grep -q '^js ' "$tmp/entries" && grep -q '^css ' "$tmp/entries" || fail 'Missing frontend entry assets.'
if [[ $target == "$map_commit" ]]; then
    grep -lF 'hero__point--from' "$dist"/assets/*.js >/dev/null &&
        grep -lF 'hero__point--to' "$dist"/assets/*.js >/dev/null &&
        grep -lF '.hero__map' "$dist"/assets/*.css >/dev/null || fail 'The compiled map was not found.'
fi
if [[ ! -e $served && ! -L $served ]]; then
    mkdir -m 0755 "$tmp/site"
    cp -al "$dist/." "$tmp/site/"
    # Older open browser tabs can still load lazy JavaScript from the preceding release.
    python3 - "$previous_source/assets" "$tmp/site/assets" <<'PY'
from pathlib import Path
import filecmp, os, re, sys
old, new = map(Path, sys.argv[1:])
os.umask(0o022)
for path in old.rglob("*"):
    if not path.is_file() or path.is_symlink() or not re.search(r"-[\w-]{8,}\.[\w]+$", path.name):
        continue
    dest = new / path.relative_to(old)
    if dest.exists():
        if not filecmp.cmp(path, dest, shallow=False):
            sys.exit("A versioned asset URL has different contents in the two releases.")
    else:
        dest.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
        os.link(path, dest)
PY
    mv -T "$tmp/site" "$served"
fi
[[ -d $served && ! -L $served && $(stat -c %u "$served") == 0 ]] || fail 'Unexpected frontend directory.'
cmp -s "$served/index.html" "$dist/index.html" || fail 'The published build differs from the pinned release.'
verify() {
    local base=$1 page kind asset
    api "$base" || return 1
    for page in ru en; do http "$base/$page" | cmp -s - "$dist/index.html" || return 1; done
    while read -r kind asset; do http "$base$asset" | cmp -s - "$dist$asset" || return 1; done <"$tmp/entries"
}
if cmp -s "$tmp/new.conf" "$drop"; then
    if verify "$loopback" && verify "$origin"; then printf 'Frontend already live: %s/ru\n' "$origin"; exit 0; fi
    [[ -f $receipt/previous.conf ]] || fail 'The previous override could not be located.'
else
    install -d -m 0700 "$receipt"
    if [[ -f $drop ]]; then cp -- "$drop" "$tmp/previous.conf"; else : >"$tmp/previous.conf"; fi
    install -m 0600 "$tmp/previous.conf" "$receipt/previous.conf"
fi
pending=true
atomic_drop "$tmp/new.conf"
systemctl daemon-reload
systemctl restart "$unit"
for _ in {1..25}; do if verify "$loopback" 2>/dev/null; then break; fi; sleep 1; done
verify "$loopback" && verify "$origin" || fail 'The new release did not pass its local and public checks.'
pending=false
printf 'Frontend update live: %s/ru\nEnglish: %s/en\n' "$origin" "$origin"
