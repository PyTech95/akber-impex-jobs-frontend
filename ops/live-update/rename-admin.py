#!/usr/bin/python3
"""Rename the existing AKBER IMPEX VPS administrator and its bootstrap setting."""
import fcntl
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
from contextlib import ExitStack
from pathlib import Path

UNIT = "akber-impex-main-stage.service"
CUTOVER = Path("/var/lib/akber-impex-main-cutover")
ENV_FILE = Path("/var/lib/akber-impex-main-stage/environment")
OWNER = "akber-live-app"
MARKER = "login_rename_from"


class Stop(Exception):
    pass


def validate_emails(old, new):
    for email in (old, new):
        if len(email) > 254 or email != email.lower() or not re.fullmatch(
            r"[a-z0-9._%+\-]+@[a-z0-9\-]+(?:\.[a-z0-9\-]+)+", email
        ):
            raise Stop("Supply lowercase login email addresses.")
    if old == new:
        raise Stop("Supply two different email addresses.")


def rename(users, old_email, new_email):
    validate_emails(old_email, new_email)
    fields = {"email": 1, "role": 1, "active": 1, "candidate_id": 1, MARKER: 1}

    def locate(email):
        pattern = re.compile("^" + re.escape(email) + "$", re.I)
        rows = list(users.find({"email": pattern}, fields).limit(2))
        if len(rows) > 1 or (rows and rows[0]["email"] != email):
            raise Stop("A case-variant or duplicate email exists. Inspect the accounts before retrying.")
        return rows[0] if rows else None

    def admin(user):
        return (user is not None and user.get("role") == "admin"
                and user.get("active", True) is True and user.get("candidate_id") in (None, ""))

    source, target = locate(old_email), locate(new_email)
    if source is None and admin(target) and target.get(MARKER) == old_email:
        return
    if not admin(source):
        raise Stop("The original login does not identify an active administrator.")
    if target is not None:
        raise Stop("The requested login belongs to an existing account.")
    guard = {"_id": source["_id"], "email": old_email, "role": "admin",
             "active": source.get("active"), "candidate_id": source.get("candidate_id")}
    result = users.update_one(guard, {"$set": {"email": new_email, MARKER: old_email}})
    if result.matched_count != 1:
        raise Stop("The account changed during the update. Retry after inspecting the login.")
    saved = locate(new_email)
    if not admin(saved) or saved["_id"] != source["_id"] or saved.get(MARKER) != old_email:
        raise Stop("The updated account could not be confirmed. Rerun this command.")


def worker(old, new):
    if os.geteuid() == 0:
        raise Stop("The database operation requires the unprivileged application identity.")
    from pymongo import MongoClient
    from pymongo.errors import DuplicateKeyError, PyMongoError
    from pymongo.write_concern import WriteConcern
    uri, name = json.load(sys.stdin)
    try:
        with MongoClient(uri, serverSelectionTimeoutMS=8000) as client:
            users = client[name].get_collection("users", write_concern=WriteConcern(w="majority", j=True, wtimeout=15000))
            if not any(idx.get("unique") and list(idx.get("key", [])) == [("email", 1)]
                       for idx in users.index_information().values()):
                raise Stop("The unique account email index is missing.")
            rename(users, old, new)
    except DuplicateKeyError:
        raise Stop("The requested login was claimed by another account.") from None
    except PyMongoError:
        raise Stop("Could not confirm the database operation. Check MongoDB and rerun this command.") from None


def update_setting(original, old, new):
    lines = original.splitlines(keepends=True)
    keys = [i for i, line in enumerate(lines) if line.startswith(b"ADMIN_EMAIL=")]
    if len(keys) != 1:
        raise Stop("The bootstrap configuration needs review.")
    i = keys[0]
    value = lines[i].rstrip(b"\r\n")
    expected = f'ADMIN_EMAIL="{old}"'.encode()
    updated = f'ADMIN_EMAIL="{new}"'.encode()
    if value not in (expected, updated):
        raise Stop("The configured bootstrap email differs from both login addresses.")
    lines[i] = updated + lines[i][len(value):]
    return b"".join(lines)


def service_value(field):
    return subprocess.check_output(["systemctl", "show", "--property", field, "--value", UNIT], text=True).strip()


def live_parameters():
    receipt = (CUTOVER / "current").read_text().strip()
    if not re.fullmatch(r"promotion\.[A-Za-z0-9]{8}", receipt) or (CUTOVER / receipt / "status").read_text().strip() != "live":
        raise Stop("A completed live MongoDB deployment is required.")
    release = re.fullmatch(r"/var/www/akber-impex-release-([a-f0-9]{12})/backend", service_value("WorkingDirectory"))
    if not release or service_value("User") != OWNER or service_value("ActiveState") != "active":
        raise Stop("The expected live application is not running.")
    pid = int(service_value("MainPID"))
    if pid < 2:
        raise Stop("The application process is unavailable.")
    env = dict(line.split(b"=", 1) for line in Path(f"/proc/{pid}/environ").read_bytes().split(b"\0") if b"=" in line)
    keys = [b"MONGO_URL", b"DB_NAME"]
    if not all(env.get(key) for key in keys) or service_value("MainPID") != str(pid):
        raise Stop("Could not identify the live database. Retry after the application is ready.")
    return f"akber-impex-live-python-{release[1]}", [env[key].decode() for key in keys]


def run(old, new):
    validate_emails(old, new)
    if os.geteuid() != 0:
        raise Stop("Run this command as root in the AKBER IMPEX VPS terminal.")
    with ExitStack() as stack:
        for name in ("akber-impex-main-cutover", "akber-impex-main-stage"):
            lock = stack.enter_context(open(f"/run/lock/{name}.lock", "a"))
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise Stop("Another account or deployment operation is running. Retry once it finishes.") from None
        state, connection = live_parameters()
        mode = ENV_FILE.lstat()
        if mode.st_uid != 0 or not stat.S_ISREG(mode.st_mode) or stat.S_IMODE(mode.st_mode) != 0o600:
            raise Stop("Check the permissions on the root-private bootstrap configuration.")
        original = ENV_FILE.read_bytes()
        updated = update_setting(original, old, new)
        # Pre-stage the root-only file. The recoverable database rename runs first.
        with tempfile.NamedTemporaryFile(dir=ENV_FILE.parent, delete=False) as tmp:
            path = Path(tmp.name)
            stack.callback(path.unlink, missing_ok=True)
            tmp.write(updated)
            tmp.flush()
            os.fsync(tmp.fileno())
        worker_boot = (
            "import io,json,sys\n"
            "source,params,old,new=json.load(sys.stdin)\n"
            "sys.stdin=io.StringIO(json.dumps(params))\n"
            "sys.argv=['rename-admin.py','--worker',old,new]\n"
            "exec(compile(source,'<rename-admin>','exec'))"
        )
        args = ["systemd-run", "--quiet", "--wait", "--pipe", "--collect",
                "-p", "DynamicUser=yes", "-p", f"User={OWNER}", "-p", f"StateDirectory={state}",
                "-p", "StateDirectoryMode=0755", "-p", "ProtectHome=yes", "-p", "ProtectSystem=strict",
                "-p", "NoNewPrivileges=yes", "-p", "PrivateTmp=yes",
                f"/var/lib/{state}/venv/bin/python", "-I", "-c", worker_boot]
        # Pass the helper and connection privately on stdin to the live identity.
        payload = [Path(__file__).read_text(), connection, old, new]
        subprocess.run(args, input=json.dumps(payload), text=True, check=True)
        if ENV_FILE.read_bytes() != original:
            raise Stop("Another process changed the bootstrap configuration. Rerun to synchronize the login.")
        if original != updated:
            os.replace(path, ENV_FILE)
            directory = os.open(ENV_FILE.parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory)
            finally:
                os.close(directory)
        print(f"Admin login updated: {new}")


if __name__ == "__main__":
    try:
        if len(sys.argv) == 4 and sys.argv[1] == "--worker":
            worker(*sys.argv[2:])
        elif len(sys.argv) == 3:
            run(*sys.argv[1:])
        else:
            raise Stop("Usage: rename-admin.py OLD_EMAIL NEW_EMAIL")
    except Stop as exc:
        sys.exit(str(exc))
    except (OSError, subprocess.CalledProcessError, ValueError) as exc:
        sys.exit(f"Could not complete the login change ({type(exc).__name__}). Check the message above and retry.")
