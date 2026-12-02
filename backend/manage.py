"""Operator-only account recovery. No password arguments, defaults or HTTP bypasses."""
import argparse
from getpass import getpass
import sys

from sqlalchemy import delete, select

from .config import Settings
from .db import initialize, make_database
from .models import AuditEvent, AuthSession, User
from .security import PASSWORDS, normalize_email


def reset_password(email, role):
    if not sys.stdin.isatty():
        raise SystemExit("Use an interactive server terminal; password input must not be redirected or passed in command arguments.")
    engine, factory = make_database(Settings())
    try:
        initialize(engine, factory)
        with factory.begin() as db:
            user = db.scalar(select(User).where(User.email == normalize_email(email), User.role == role).with_for_update())
            if not user:
                raise SystemExit(f"No existing {role} account matches that email. No account was changed.")
            password = getpass("New password (12–128 characters): ")
            repeated = getpass("Repeat new password: ")
            if password != repeated or not 12 <= len(password) <= 128 or password != password.strip():
                raise SystemExit("Passwords must match, contain 12–128 characters and have no surrounding whitespace. No account was changed.")
            user.password_hash = PASSWORDS.hash(password)
            db.execute(delete(AuthSession).where(AuthSession.user_id == user.id))
            db.add(AuditEvent(action=f"{role}.password_recovered", entity_type=role, entity_id=user.id, actor_name="Server operator"))
        print("Password updated. All existing sessions for this account were revoked.")
    finally:
        engine.dispose()


def main():
    parser = argparse.ArgumentParser(description="AKBER IMPEX server-side account recovery")
    sub = parser.add_subparsers(dest="command", required=True)
    for command, role in (("reset-admin-password", "admin"), ("reset-candidate-password", "candidate")):
        item = sub.add_parser(command, help=f"Recover an existing {role} account from an authorized server terminal")
        item.add_argument("--email", required=True, help="Existing account email")
        item.set_defaults(role=role)
    args = parser.parse_args()
    reset_password(args.email, args.role)


if __name__ == "__main__":
    main()
