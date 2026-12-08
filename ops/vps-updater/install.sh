#!/usr/bin/env bash
# Install a versioned local deployment tool, then expose it on the VPS PATH.
set -Eeuo pipefail
umask 022
[[ $EUID == 0 && $# == 0 ]] || { echo 'Run install.sh in the VPS root terminal.' >&2; exit 1; }
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
base=/usr/local/lib/akber-impex-updater
bin=/usr/local/bin
cmd=$bin/akber-update
files=(akber-update build-release.sh prepare-runtime.sh update-release.sh)
install -d -m 0755 "$base" "$bin"
exec 9>/run/lock/akber-impex-install-command.lock
flock 9
if [[ -e $cmd || -L $cmd ]]; then
    current=$(readlink -- "$cmd" || true)
    [[ $current =~ ^/usr/local/lib/akber-impex-updater/[a-f0-9]{64}/akber-update$ ]] ||
        { echo "$cmd already belongs to a different command." >&2; exit 1; }
fi
for file in "${files[@]}"; do bash -n "$file"; done
id=$(sha256sum -- "${files[@]}" | sha256sum | cut -d' ' -f1)
dest=$base/$id
work=$(mktemp -d "$base/.install.XXXXXXXX")
link_dir=$(mktemp -d "$bin/.akber-link.XXXXXXXX")
trap 'rm -rf -- "$work" "$link_dir"' EXIT
if [[ ! -d $dest ]]; then
    install -d -m 0755 "$work/tool"
    for file in "${files[@]}"; do install -m 0755 "$file" "$work/tool/$file"; done
    mv -T "$work/tool" "$dest"
fi
for file in "${files[@]}"; do cmp -s "$file" "$dest/$file" || { echo 'Installed tool failed verification.' >&2; exit 1; }; done
ln -s "$dest/akber-update" "$link_dir/command"
mv -Tf "$link_dir/command" "$cmd"
echo 'Installed akber-update.'
