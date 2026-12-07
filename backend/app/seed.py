"""First-start tasks: create the admin account and load demo data."""
import copy
import logging
import secrets
from datetime import timedelta

from .config import settings
from .db import get_db, next_code, now
from .defaults import DEFAULT_SETTINGS, DEMO_CANDIDATES, DEMO_DEPARTMENTS, DEMO_JOBS, _BENEFITS_EN, _BENEFITS_RU
from .security import hash_password

log = logging.getLogger("akber")


def ensure_admin() -> None:
    db = get_db()
    if db.users.find_one({"role": "admin"}):
        return
    password = settings.admin_password
    if not password:
        password = secrets.token_urlsafe(10)
        # Shown once so the first admin can sign in and change it.
        print(f"[akber] Admin account created: {settings.admin_email} / temporary password: {password}")
    db.users.insert_one(
        {
            "email": settings.admin_email,
            "password_hash": hash_password(password),
            "role": "admin",
            "name": "Administrator",
            "created_at": now(),
        }
    )
    log.info("Admin account created for %s", settings.admin_email)


def get_settings_doc() -> dict:
    """Site settings merged over the defaults, so new fields always exist."""
    stored = get_db().settings.find_one({"_id": "site"}) or {}
    merged = copy.deepcopy(DEFAULT_SETTINGS)
    for key, value in stored.items():
        if key != "_id":
            merged[key] = value
    return merged


def new_candidate(**fields) -> dict:
    """A candidate document with every field present."""
    doc = {
        "code": "",
        "full_name": "",
        "public_name": "",
        "email": "",
        "phone": "",
        "country": "",
        "city": "",
        "department_id": "",
        "position_ru": "",
        "position_en": "",
        "experience_years": None,
        "skills": [],
        "languages": [],
        "education": "",
        "summary_ru": "",
        "summary_en": "",
        "has_passport": None,
        "photo_id": "",
        "resume_id": "",
        "resume_name": "",
        "status": "new",
        "source": "admin",
        "site_section": "hidden",
        "featured": False,
        "placed_company": "",
        "placed_city_ru": "",
        "placed_city_en": "",
        "placed_date": "",
        "quote_ru": "",
        "quote_en": "",
        "notes": "",
        "user_id": "",
        "demo": False,
        "created_at": now(),
        "updated_at": now(),
    }
    doc.update(fields)
    if not doc["code"]:
        doc["code"] = next_code()
    return doc


def seed_demo_data() -> None:
    """Loads demo content once, and only into a completely empty database."""
    db = get_db()
    if db.meta.find_one({"_id": "seeded"}):
        return
    db.meta.insert_one({"_id": "seeded", "at": now()})
    if db.departments.count_documents({}) or db.jobs.count_documents({}) or db.candidates.count_documents({}):
        return

    dept_ids = {}
    for order, dept in enumerate(DEMO_DEPARTMENTS, start=1):
        doc = {k: v for k, v in dept.items() if k != "key"}
        doc.update({"order": order, "active": True, "created_at": now()})
        dept_ids[dept["key"]] = str(db.departments.insert_one(doc).inserted_id)

    for index, job in enumerate(DEMO_JOBS):
        doc = {k: v for k, v in job.items() if k != "dept"}
        created = now() - timedelta(days=index * 2)
        doc.update(
            {
                "department_id": dept_ids[job["dept"]],
                "currency": "RUB",
                "benefits_ru": _BENEFITS_RU,
                "benefits_en": _BENEFITS_EN,
                "status": "published",
                "demo": True,
                "created_at": created,
                "updated_at": created,
            }
        )
        db.jobs.insert_one(doc)

    for index, cand in enumerate(DEMO_CANDIDATES):
        fields = {k: v for k, v in cand.items() if k != "dept"}
        created = now() - timedelta(days=index * 3)
        db.candidates.insert_one(
            new_candidate(
                **fields,
                department_id=dept_ids[cand["dept"]],
                country="India",
                has_passport=True,
                source="admin",
                demo=True,
                created_at=created,
                updated_at=created,
            )
        )
    log.info("Demo data loaded")
