"""Create the first administrator from the root VPS terminal, without displaying a token."""
import fcntl
import getpass
import http.client
import json
import os
from pathlib import Path
import secrets
import stat
import subprocess
import sys
import tempfile
import time
import warnings

ENV = Path("/etc/akber-impex.env")
ORIGIN = "https://akberimpex.ru"
TOKEN_KEY = "ADMIN_BOOTSTRAP_TOKEN="


def replace_token(token):
    lines = [line for line in ENV.read_text().splitlines() if not line.startswith(TOKEN_KEY)]
    if token:
        lines.append(TOKEN_KEY + token)
    with tempfile.NamedTemporaryFile("w", dir=ENV.parent, delete=False) as temp:
        try:
            temp.write("\n".join(lines) + "\n")
            temp.flush()
            os.fsync(temp.fileno())
            os.replace(temp.name, ENV)
        finally:
            Path(temp.name).unlink(missing_ok=True)


def request(port, method, path, data=None):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    try:
        body = json.dumps(data) if data is not None else None
        connection.request(method, path, body, {"Origin": ORIGIN, "Content-Type": "application/json"})
        response = connection.getresponse()
        # A successful POST contains credentials. Only its status is needed.
        payload = response.read() if method == "GET" else b""
        return response.status, payload
    finally:
        connection.close()


def restart_and_wait(port):
    subprocess.run(["systemctl", "restart", "akber-impex.service"], check=True)
    for _ in range(30):
        try:
            status, body = request(port, "GET", "/healthz")
            if status == 200 and json.loads(body).get("database") == "ok":
                return
        except (OSError, http.client.HTTPException, ValueError):
            pass
        time.sleep(1)
    raise SystemExit("Service did not become ready. Check systemctl status akber-impex.")


def setup():
    attrs = ENV.lstat()
    if not stat.S_ISREG(attrs.st_mode) or attrs.st_uid != 0 or attrs.st_mode & 0o077:
        raise SystemExit("Expected a root-owned private /etc/akber-impex.env.")
    settings = dict(line.split("=", 1) for line in ENV.read_text().splitlines() if "=" in line)
    if settings.get("PUBLIC_BASE_URL") != ORIGIN:
        raise SystemExit("This helper is for the akberimpex.ru production installation.")
    port = int(settings["AKBER_PORT"])
    token = secrets.token_hex(32)
    replace_token(token)
    try:
        print("Securing first-time setup. Please wait...", flush=True)
        restart_and_wait(port)
        status, body = request(port, "GET", "/api/config")
        if status != 200:
            raise SystemExit(f"Configuration check failed (HTTP {status}).")
        needed = json.loads(body)["setup_required"]
        if needed is False:
            raise SystemExit("Setup is already closed. If you never created an admin, review the existing admin and the audit log before continuing.")
        if needed is not True:
            raise SystemExit("Could not determine setup status.")
        name = input("Administrator name: ").strip()
        email = input("Administrator email: ").strip()
        if not 2 <= len(name) <= 120 or not email:
            raise SystemExit("Enter a name of 2-120 characters and a valid email. Run again.")
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            password = getpass.getpass("New admin password (12-128 characters, hidden): ")
            if not 12 <= len(password) <= 128 or password != getpass.getpass("Confirm password (hidden): "):
                raise SystemExit("Password length or confirmation did not match. Run again.")
        status, _ = request(port, "POST", "/api/setup",
                            {"token": token, "name": name, "email": email, "password": password})
        if status == 409:
            raise SystemExit("Account conflict. Check whether an admin or this email already exists.")
        if status != 201:
            raise SystemExit(f"Admin creation returned HTTP {status}. No credentials were printed.")
        print("Administrator created.", flush=True)
    finally:
        replace_token(None)
        restart_and_wait(port)
    print("One-time setup is closed. Sign in at " + ORIGIN + "/admin/login")


if __name__ == "__main__":
    if os.geteuid() != 0 or not sys.stdin.isatty():
        raise SystemExit("Run as root in the interactive VPS terminal.")
    with open("/run/lock/akber-impex-admin.lock", "a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit("Administrator setup is already running in another terminal.")
        try:
            setup()
        except (EOFError, KeyboardInterrupt):
            raise SystemExit("Setup interrupted. Check the admin login page before retrying.")
