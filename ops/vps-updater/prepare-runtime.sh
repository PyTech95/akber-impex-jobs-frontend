#!/usr/bin/env bash
# Prepare a versioned interpreter while the current application continues serving.
set -Eeuo pipefail
[[ $EUID == 0 && $# == 2 && $1 =~ ^[0-9a-f]{40}$ && $2 =~ ^[0-9a-f]{40}$ && $1 != "$2" ]] ||
    { echo 'Expected the old and new release hashes.' >&2; exit 1; }
old_state=akber-impex-live-python-${1:0:12}
new_state=akber-impex-live-python-${2:0:12}
old_backend=/var/www/akber-impex-release-${1:0:12}/backend
new_backend=/var/www/akber-impex-release-${2:0:12}/backend
old=/var/lib/$old_state/venv
new=/var/lib/$new_state/venv
[[ -s $new_backend/requirements.txt ]] || { echo 'Missing backend/requirements.txt.' >&2; exit 1; }
pid=$(systemctl show -p MainPID --value akber-impex-main-stage.service)
if [[ $pid =~ ^[1-9][0-9]*$ && $(readlink -f "/proc/$pid/cwd") == "$new_backend" ]]; then
    echo 'The target interpreter belongs to the active release.' >&2; exit 1
fi

props=(-p DynamicUser=yes -p StateDirectoryMode=0755 -p UMask=0022 -p PrivateTmp=yes
       -p ProtectSystem=strict -p ProtectHome=yes -p ProtectProc=invisible -p NoNewPrivileges=yes)
# An unchanged, self-contained list of index packages can reuse production's
# exact installed versions. Relative paths, -r/-c includes, URLs and editable
# installs always go through pip in the new checkout.
if cmp -s "$old_backend/requirements.txt" "$new_backend/requirements.txt" &&
   python3 -I - "$new_backend/requirements.txt" <<'PY'
from pathlib import Path
import re, sys
package = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*(?:\[[A-Za-z0-9,_.-]+\])?(?:\s*[=~<>!][A-Za-z0-9=~<>!,.+* _-]+)?")
items = [s.partition("#")[0].strip() for s in Path(sys.argv[1]).read_text().splitlines()]
sys.exit(0 if all(not item or package.fullmatch(item) for item in items) else 1)
PY
then
    echo 'Reusing installed Python packages in the new release.'
    systemd-run --quiet --wait --pipe --collect "${props[@]}" -p PrivateNetwork=yes \
        -p User=akber-live-app -p "StateDirectory=$old_state $new_state" \
        /bin/bash -euc '
            python3.12 -m venv --clear "$2"
            from=$("$1/bin/python" -I -c "import sysconfig; print(sysconfig.get_path(\"purelib\"))")
            to=$("$2/bin/python" -I -c "import sysconfig; print(sysconfig.get_path(\"purelib\"))")
            cp -a --reflink=auto "$from/." "$to/"
            "$2/bin/python" -I - "$1" "$2" <<'"'"'PY_BIN'"'"'
import os, shutil, sys
from pathlib import Path
old, new = map(Path, sys.argv[1:])
for tool in (old/"bin").iterdir():
    dest = new/"bin"/tool.name
    if dest.exists() or dest.is_symlink():
        continue  # Keep the fresh interpreter, pip and activation scripts.
    if tool.is_symlink():
        link = os.readlink(tool)
        dest.symlink_to(link.replace(str(old)+"/", str(new)+"/", 1)
                        if link.startswith(str(old)+"/") else link)
        continue
    if not tool.is_file():
        continue
    contents = tool.read_bytes()
    if contents.startswith(b"#!"):
        dest.write_bytes(contents.replace(os.fsencode(old), os.fsencode(new)))
        shutil.copymode(tool, dest)
    else:
        shutil.copy2(tool, dest)
PY_BIN
            "$2/bin/python" -m pip check
            "$2/bin/python" -I -c "import uvicorn"
        ' akber-copy-runtime "$old" "$new"
else
    echo 'Installing Python dependencies for this release.'
    # This transient installer has a different identity from the running app.
    # It receives no production EnvironmentFile and cannot reach local MongoDB.
    systemd-run --quiet --wait --pipe --collect "${props[@]}" -p "StateDirectory=$new_state" \
        -p "WorkingDirectory=$new_backend" -p IPAddressDeny=localhost -p IPAddressDeny=link-local \
        -p 'IPAddressAllow=127.0.0.53/32 127.0.0.54/32' \
        -p 'InaccessiblePaths=-/etc/akber-impex.env -/var/lib/akber-impex-main-stage -/var/lib/akber-impex-main-cutover -/run/postgresql -/run/mongodb' \
        /bin/bash -euc '
            python3.12 -m venv --clear "$1"
            "$1/bin/python" -m pip --disable-pip-version-check --no-cache-dir install -r requirements.txt
            "$1/bin/python" -m pip check
            "$1/bin/python" -I -c "import uvicorn"
        ' akber-install-runtime "$new"
fi

# Smoke-test the actual ASGI entry point without executing its startup lifespan.
# This network namespace contains no live services and gets no credentials.
systemd-run --quiet --wait --pipe --collect "${props[@]}" -p PrivateNetwork=yes \
    -p "StateDirectory=$new_state" -p "WorkingDirectory=$new_backend" \
    -p 'InaccessiblePaths=-/etc/akber-impex.env -/var/lib/akber-impex-main-stage -/var/lib/akber-impex-main-cutover -/run/postgresql -/run/mongodb' \
    -p Environment=DB_NAME=akber_deployment_check \
    "$new/bin/python" -B -c 'import os,secrets; os.environ["JWT_SECRET"]=secrets.token_hex(48); from app.main import app; assert callable(app)'
