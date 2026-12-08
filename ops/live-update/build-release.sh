#!/usr/bin/env bash
# Build the reviewed frontend in its own read-only release checkout before switching traffic.
set -Eeuo pipefail
umask 077
fail() { echo "Stopped: $*" >&2; exit 1; }
exists() { [[ -e $1 || -L $1 ]]; }
[[ $EUID == 0 ]] || fail "Run on the VPS as root."
repo=https://github.com/PyTech95/akberimpex.git
previous_repo=https://github.com/PyTech95/akber-impex-jobs-frontend.git
scriptdir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
if [[ $# == 2 && $1 == --main ]]; then
    branch=main
    sha=$2
elif [[ $# == 0 ]]; then
    branch=release/vps-main
    [[ -f $scriptdir/release-commit && ! -L $scriptdir/release-commit ]] || fail "Missing release-commit."
    sha=$(<"$scriptdir/release-commit")
else
    fail "Usage: build-release.sh [--main FULL_COMMIT_SHA]"
fi
[[ $sha =~ ^[0-9a-f]{40}$ ]] || fail "Invalid pinned release commit."
release=/var/www/akber-impex-release-${sha:0:12}
exec 8>/run/lock/akber-impex-release-build.lock
flock -n 8 || fail "A release build is already running."
work=$(mktemp -d /var/www/.akber-release-prep.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
cd /

# Always use a separate checked-out commit. Never pull over the live project.
if ! exists "$release"; then
    ( umask 022
      git init -q "$work/source"
      git -C "$work/source" remote add origin "$repo"
      git -C "$work/source" -c core.hooksPath=/dev/null fetch --no-tags -q origin "refs/heads/$branch"
      git -C "$work/source" merge-base --is-ancestor "$sha" FETCH_HEAD || fail "Pinned release is unavailable from $branch."
      git -C "$work/source" -c core.hooksPath=/dev/null -c advice.detachedHead=false checkout -q --detach "$sha"
    )
    [[ $(git -C "$work/source" rev-parse HEAD) == "$sha" ]] || fail "Fetched an unexpected commit."
    mv -T "$work/source" "$release"
fi
[[ -d $release && ! -L $release && $(stat -c %u "$release") == 0 && -d $release/.git && ! -L $release/.git ]] || fail "Inspect existing checkout $release."
[[ $(git -C "$release" rev-parse HEAD) == "$sha" ]] || fail "A different release already exists at $release."
configured_repo=$(git -C "$release" remote get-url origin)
case "$configured_repo" in
    "$repo") ;;
    "$previous_repo") git -C "$release" remote set-url origin "$repo" ;;
    *) fail "Unexpected Git repository in $release." ;;
esac
git -C "$release" diff --quiet HEAD -- || fail "Tracked source files in the release checkout were edited."
printf 'Reviewed source: %s at %s\n' "$sha" "$release"

assets="$release/frontend/dist"
receipt="$release/.git/akber-frontend-sha256"
check_entries() {
    python3 - "$1" <<'PY_CSS'
from html.parser import HTMLParser
from pathlib import Path
import sys
from urllib.parse import urlsplit
root = Path(sys.argv[1]).resolve()

class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.files = []
    def handle_starttag(self, tag, attributes):
        attr = dict(attributes)
        if tag == "script" and attr.get("type") == "module" and attr.get("src"):
            self.files.append(("script", attr["src"]))
        if tag == "link" and "stylesheet" in attr.get("rel", "").split() and attr.get("href"):
            self.files.append(("style", attr["href"]))

parser = Assets()
parser.feed((root / "index.html").read_text())
if {kind for kind, ref in parser.files} != {"script", "style"}:
    sys.exit("Built index did not declare the expected module script and stylesheet.")
for kind, ref in parser.files:
    url = urlsplit(ref)
    path = (root / url.path.lstrip("/")).resolve()
    if url.netloc or url.scheme or not url.path.startswith("/assets/") or not path.is_relative_to(root / "assets") or not path.is_file() or not path.stat().st_size:
        sys.exit("A compiled frontend entry asset is missing or not served at /assets/.")
PY_CSS
}
manifest() { (cd "$1" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum); }
if exists "$assets"; then
    [[ -d $assets && ! -L $assets && -f $receipt && ! -L $receipt && -s $assets/index.html ]] ||
        fail "An unrecognised build already exists at $assets. It was preserved."
    [[ -z $(find "$assets" ! -type f ! -type d -print -quit) ]] || fail "Unexpected special files in the release build."
    check_entries "$assets"
    manifest "$assets" >"$work/current-manifest"
    cmp -s "$receipt" "$work/current-manifest" || fail "Release assets differ from the recorded build."
    echo "Production frontend verified: $assets"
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
case "$(readlink -f "$node")" in /root/*|/home/*) fail "Use the shared, executable Node installation that built staging (AKBER_NODE_DIR can select its bin).";; esac
printf 'Building with %s and npm in %s\n' "$("$node" -v)" "$(dirname "$npm")"
# Never give npm or its hooks the live Linux identity, its database socket, or
# writable production files. Only the tar of compiled frontend assets goes out.
systemd-run --quiet --wait --pipe --collect \
    -p DynamicUser=yes -p PrivateTmp=yes -p ProtectSystem=strict -p ProtectHome=yes \
    -p NoNewPrivileges=yes -p 'IPAddressDeny=localhost' -p 'IPAddressAllow=127.0.0.53/32 127.0.0.54/32' -p 'InaccessiblePaths=-/run/postgresql -/var/backups -/var/lib/akber-impex -/var/www/akber-impex -/etc/akber-impex.env -/var/lib/akber-impex-main-stage -/var/lib/private' \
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
check_entries "$work/dist"
manifest "$work/dist" >"$work/manifest"
install -m 0600 "$work/manifest" "$receipt"
mv -T "$work/dist" "$assets"
printf 'Production frontend built: %s\n' "$assets"
