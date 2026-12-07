#!/usr/bin/env python3
"""Check/import supported legacy admins. Receive the private SQL snapshot on stdin."""
import argparse
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from uuid import UUID

from pymongo import MongoClient
from pymongo.errors import PyMongoError
from pymongo.write_concern import WriteConcern

BLOCKING = {
    "other_users", "inactive_admins", "candidates", "jobs", "applications", "files", "enquiries",
    "custom_settings", "other_audit", "unrecognized_tables",
}
ARCHIVED = {"archived_admin_audit", "archived_sessions", "archived_rate_buckets"}
MARK = "legacy_pg_admin_id"
PROOF = "legacy_pg_password_digest"
POLICY = "legacy_pg_password_choice"


class Stop(Exception):
    pass


class ChoiceRequired(Stop):
    pass


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def read_snapshot(stream):
    raw = stream.read(4 * 1024 * 1024 + 1)
    if len(raw) > 4 * 1024 * 1024:
        raise Stop("Legacy snapshot exceeds the supported size. Use an individually reviewed migration.")
    try:
        snapshot = json.loads(raw)
    except (UnicodeError, ValueError):
        raise Stop("No valid legacy snapshot. Inspect the PostgreSQL connection and SQL command.") from None
    if not isinstance(snapshot, dict) or (snapshot.get("format"), snapshot.get("database")) != ("akber-legacy-admins-v1", "akber_impex") or snapshot.get("schema") not in {"1", "2"}:
        raise Stop("Unexpected source database or legacy schema. No import attempted.")
    counts = snapshot.get("counts")
    if not isinstance(counts, dict) or set(counts) != BLOCKING | ARCHIVED or any(type(n) is not int or n < 0 for n in counts.values()):
        raise Stop("Legacy record inventory is missing or invalid.")
    print("Legacy inventory: " + ", ".join(f"{key}={counts[key]}" for key in sorted(counts)), flush=True)
    if any(counts[k] for k in BLOCKING):
        raise Stop("Legacy data needs a separate migration. Keep the PostgreSQL website serving traffic.")
    admins = snapshot.get("admins")
    if not isinstance(admins, list):
        raise Stop("Invalid administrator list.")
    ids, emails = set(), set()
    for row in admins:
        try:
            email = row["email"]
            created = datetime.fromisoformat(row["created_at"])
            if (str(UUID(row["id"])) != row["id"] or row["id"] in ids or email in emails
                    or not isinstance(row["name"], str) or not 2 <= len(row["name"].strip()) <= 120
                    or not isinstance(email, str) or not 3 <= len(email) <= 254
                    or email != email.strip().lower() or email.count("@") != 1
                    or not isinstance(row["hash"], str) or not 1 <= len(row["hash"]) <= 500
                    or created.utcoffset() is None):
                raise ValueError("invalid administrator")
        except (ValueError, TypeError, KeyError, AttributeError):
            raise Stop("Invalid or duplicate source administrator. Resolve it privately before promotion.") from None
        ids.add(row["id"])
        emails.add(email)
        row["created_at"] = created
    return admins


def check_compatibility(directory, admins):
    if not admins:
        return
    if not directory or not (directory / "app/security.py").is_file():
        raise Stop("Supply --backend-dir pointing to the reviewed target backend directory.")
    sys.path.insert(0, str(directory.resolve()))
    from app.security import legacy_admin_hash_supported, verify_user_password
    from argon2 import PasswordHasher

    if any(not legacy_admin_hash_supported(row["hash"]) for row in admins):
        raise Stop("Unsupported legacy password hash. The old login must remain available.")
    # Exercise the actual target verifier before trusting a migrated login.
    password = "A" * 72 + "-legacy-self-test"
    encoded = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2).hash(password)
    test_user = {"role": "admin", MARK: "synthetic", "password_hash": encoded}
    if not verify_user_password(password, test_user) or verify_user_password(password[:-1], test_user):
        raise Stop("The target release did not preserve the complete legacy password.")


def eligible_admin(doc):
    return doc.get("role") == "admin" and doc.get("active", True) is True and not doc.get("candidate_id")


def migrated_matches(doc, row):
    if not eligible_admin(doc) or doc.get(MARK) != row["id"] or doc.get("email") != row["email"]:
        return False
    if doc.get(PROOF) != digest(row["hash"]):
        return False
    if doc.get(POLICY) == "keep-staged":
        return doc.get("password_hash", "").startswith(("$2a$", "$2b$", "$2y$"))
    return doc.get(POLICY) == "keep-legacy" and doc.get("password_hash") == row["hash"]


def plan(users, admins, decision, stage_email):
    rows = {r["id"]: r for r in admins}
    for doc in users.find({MARK: {"$exists": True}}):
        row = rows.get(doc.get(MARK))
        if not row or not migrated_matches(doc, row):
            raise Stop("A previous migration differs from the legacy snapshot or target login. Nothing will be overwritten.")
    tasks = []
    for row in admins:
        matches = list(users.find({"email": re.compile("^" + re.escape(row["email"]) + "$", re.I)}).limit(2))
        if not matches:
            tasks.append(("insert", row, None))
            continue
        if len(matches) != 1:
            raise Stop("Multiple target identities share a legacy email. Review them privately.")
        target = matches[0]
        if migrated_matches(target, row):
            continue
        if (MARK in target or target.get("email") != row["email"] or stage_email != row["email"]
                or not eligible_admin(target) or not target.get("password_hash", "").startswith(("$2a$", "$2b$", "$2y$"))):
            raise Stop("A legacy email collides with a different or non-admin target identity. Resolve it privately.")
        if decision == "refuse":
            raise ChoiceRequired("The staged and existing administrator use the same email. Select keep-legacy or keep-staged for this admin password.")
        tasks.append((decision, row, target))
    if not admins and not users.count_documents({"role": "admin", "active": {"$ne": False}}):
        raise Stop("No active administrator exists in either release. Set up the staged administrator first.")
    return tasks


def apply(users, tasks):
    if not tasks:
        return
    # The live server can use standalone MongoDB. Each user is committed as one
    # acknowledged document; a stopped batch can be retried with the same snapshot.
    users.create_index("email", unique=True)
    users.create_index(MARK, unique=True, sparse=True)
    for action, row, target in tasks:
        fields = {MARK: row["id"], PROOF: digest(row["hash"]), POLICY: "keep-staged" if action == "keep-staged" else "keep-legacy"}
        if action != "keep-staged":
            fields["password_hash"] = row["hash"]
        if action == "insert":
            users.insert_one({**fields, "name": row["name"], "email": row["email"], "created_at": row["created_at"], "role": "admin"})
        else:
            updated = users.update_one(
                {"_id": target["_id"], "email": row["email"], "role": "admin", "password_hash": target["password_hash"],
                 "candidate_id": {"$in": [None, ""]}, "active": {"$ne": False}, MARK: {"$exists": False}},
                {"$set": fields},
            )
            if updated.matched_count != 1:
                raise Stop("A staged identity changed during promotion. The PostgreSQL account remains intact.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("check", "apply", "verify"))
    parser.add_argument("--same-email", choices=("refuse", "keep-legacy", "keep-staged"), default="refuse")
    parser.add_argument("--backend-dir", type=Path)
    args = parser.parse_args()
    admins = read_snapshot(sys.stdin.buffer)
    check_compatibility(args.backend_dir, admins)
    url = os.environ.get("MONGO_URL")
    name = os.environ.get("DB_NAME")
    if not url or not name or name in {"admin", "local", "config"}:
        raise Stop("The target recruitment MongoDB environment (MONGO_URL and DB_NAME) is required.")
    stage_email = os.environ.get("ADMIN_EMAIL", "admin@akberimpex.ru").strip().lower()
    with MongoClient(url, serverSelectionTimeoutMS=8000, tz_aware=True) as client:
        users = client[name].get_collection("users", write_concern=WriteConcern(w=1, j=True, wtimeout=15000))
        tasks = plan(users, admins, args.same_email, stage_email)
        if args.mode == "apply":
            apply(users, tasks)
            if plan(users, admins, args.same_email, stage_email):
                raise Stop("Applied identities could not be verified against the legacy inventory.")
        if args.mode == "verify" and tasks:
            raise Stop("Administrator compatibility has not been applied and verified.")
        print(f"Legacy administrator {args.mode} passed. Source admins={len(admins)}, planned changes={len(tasks)}.")


if __name__ == "__main__":
    try:
        main()
    except ChoiceRequired as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(3)
    except Stop as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(2)
    except (ImportError, PyMongoError, OSError, ValueError) as exc:
        # Driver detail messages can contain private email addresses and connection strings.
        print(f"Migration stopped ({type(exc).__name__}). Check local target dependencies, access and the reviewed source.", file=sys.stderr)
        sys.exit(2)
