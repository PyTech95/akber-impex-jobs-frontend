"""MongoDB connection, GridFS file storage and small shared helpers."""
import re
from datetime import datetime, timezone

import gridfs
from bson import ObjectId
from fastapi import HTTPException
from pymongo import ASCENDING, DESCENDING, MongoClient, ReturnDocument

from .config import settings

_client = None


def set_client(client) -> None:
    """Allows tests to plug in their own client."""
    global _client
    _client = client


def get_client():
    global _client
    if _client is None:
        _client = MongoClient(settings.mongo_url, serverSelectionTimeoutMS=8000, tz_aware=True)
    return _client


def get_db():
    return get_client()[settings.db_name]


def get_fs():
    # Resumes and photos live in MongoDB (GridFS), so nothing depends on the
    # server's local disk - important on hosts with an ephemeral filesystem.
    return gridfs.GridFS(get_db(), collection="files")


def ensure_indexes() -> None:
    db = get_db()
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.candidates.create_index([("created_at", DESCENDING)])
    db.candidates.create_index([("email", ASCENDING)])
    db.candidates.create_index([("site_section", ASCENDING), ("department_id", ASCENDING)])
    db.jobs.create_index([("status", ASCENDING), ("created_at", DESCENDING)])
    db.applications.create_index([("created_at", DESCENDING)])
    db.applications.create_index([("candidate_id", ASCENDING)])
    db.messages.create_index([("created_at", DESCENDING)])
    db.departments.create_index([("order", ASCENDING)])
    db.product_categories.create_index([("order", ASCENDING)])
    db.products.create_index([("category_id", ASCENDING), ("order", ASCENDING)])
    db.products.create_index([("image_id", ASCENDING)])
    db.reviews.create_index([("published", ASCENDING), ("order", ASCENDING)])
    db.clients.create_index([("published", ASCENDING), ("order", ASCENDING)])
    db.team.create_index([("published", ASCENDING), ("order", ASCENDING)])
    db.articles.create_index([("slug", ASCENDING)], unique=True)
    db.articles.create_index([("published", ASCENDING), ("date", DESCENDING)])


def now() -> datetime:
    return datetime.now(timezone.utc)


def oid(value: str) -> ObjectId:
    try:
        return ObjectId(str(value))
    except Exception:
        raise HTTPException(status_code=404, detail="Not found")


def ser(doc):
    """Turns a MongoDB document into JSON-friendly data (`_id` becomes `id`)."""
    if doc is None:
        return None
    if isinstance(doc, list):
        return [ser(x) for x in doc]
    if isinstance(doc, ObjectId):
        return str(doc)
    if isinstance(doc, datetime):
        if doc.tzinfo is None:
            doc = doc.replace(tzinfo=timezone.utc)
        return doc.isoformat()
    if isinstance(doc, dict):
        out = {}
        for key, value in doc.items():
            out["id" if key == "_id" else key] = ser(value)
        return out
    return doc


def rx(text: str) -> dict:
    """Case-insensitive 'contains' filter with the user's text safely escaped."""
    return {"$regex": re.escape(text.strip()), "$options": "i"}


def next_code(prefix: str = "AI") -> str:
    """Sequential human-readable candidate code, e.g. AI-0042."""
    doc = get_db().counters.find_one_and_update(
        {"_id": "candidate"},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return f"{prefix}-{int(doc['seq']):04d}"


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")


def valid_email(value: str) -> bool:
    return bool(value) and len(value) <= 160 and bool(EMAIL_RE.match(value))
