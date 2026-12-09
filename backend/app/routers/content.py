"""Reviews, clients, team members and news articles.

All four work the same way: a list the admin manages (text in Russian and
English, one optional picture, a "published" switch), shown on the public
website only while published. Reviews can also be sent from the website; those
wait for the admin's approval and are never shown before it.
"""
import logging
import re
from datetime import timedelta
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile

from ..content_data import DEMO_CLIENTS, DEMO_REVIEWS, DEMO_TEAM, STARTER_ARTICLES
from ..db import get_db, now, oid, ser, valid_email
from ..schemas import ArticleIn, ClientIn, ReviewIn, ReviewSubmit, TeamMemberIn
from ..security import require_admin
from ..storage import delete_file, file_response, read_file, save_image

log = logging.getLogger("akber")

public_router = APIRouter(prefix="/api/public", tags=["content"])
admin_router = APIRouter(prefix="/api/admin", tags=["admin-content"], dependencies=[Depends(require_admin)])

# kind -> collection settings. `required` lists fields of which at least one must be filled in.
KINDS = {
    "reviews": {
        "model": ReviewIn,
        "blank": {
            "author": "", "company": "", "role_ru": "", "role_en": "", "text_ru": "", "text_en": "",
            "rating": 0, "date": "", "source_url": "", "email": "", "source": "admin", "status": "read",
        },
        "required": ("author",),
        "sort": [("order", 1), ("date", -1), ("created_at", -1)],
        "max_side": 400,
    },
    "clients": {
        "model": ClientIn,
        "blank": {"name": "", "url": ""},
        "required": ("name",),
        "sort": [("order", 1), ("name", 1)],
        "max_side": 600,
    },
    "team": {
        "model": TeamMemberIn,
        "blank": {"name": "", "role_ru": "", "role_en": "", "bio_ru": "", "bio_en": ""},
        "required": ("name",),
        "sort": [("order", 1), ("name", 1)],
        "max_side": 700,
    },
    "articles": {
        "model": ArticleIn,
        "blank": {
            "slug": "", "category": "company", "title_ru": "", "title_en": "", "summary_ru": "", "summary_en": "",
            "body_ru": "", "body_en": "", "date": "",
        },
        "required": ("title_ru", "title_en"),
        "sort": [("date", -1), ("created_at", -1)],
        "max_side": 1400,
    },
}

# Never sent to the public website
PRIVATE_FIELDS = ("email", "source", "status")
URL_FIELDS = ("url", "source_url")


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def valid_url(value: str) -> bool:
    return not value or bool(re.match(r"^https?://[^\s]+$", value))


_TRANSLIT = dict(zip(
    "абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
    ["a", "b", "v", "g", "d", "e", "e", "zh", "z", "i", "y", "k", "l", "m", "n", "o", "p", "r", "s", "t", "u",
     "f", "kh", "ts", "ch", "sh", "sch", "", "y", "", "e", "yu", "ya"],
))


def slugify(text: str) -> str:
    """Latin, lower-case, dash-separated address part made from a title."""
    text = "".join(_TRANSLIT.get(ch, ch) for ch in (text or "").lower())
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:80].strip("-")


def _unique_slug(wanted: str, own_id=None) -> str:
    db = get_db()
    base = slugify(wanted) or "article"
    slug, n = base, 1
    while True:
        found = db.articles.find_one({"slug": slug}, {"_id": 1})
        if not found or found["_id"] == own_id:
            return slug
        n += 1
        slug = f"{base}-{n}"


def _clean(data: dict) -> dict:
    return {k: (v.strip() if isinstance(v, str) else v) for k, v in data.items() if v is not None}


def _check(kind: str, data: dict, existing: Optional[dict] = None) -> None:
    merged = {**(existing or {}), **data}
    if not any(merged.get(field) for field in KINDS[kind]["required"]):
        raise HTTPException(status_code=400, detail="name_required")
    for field in URL_FIELDS:
        if not valid_url(data.get(field, "")):
            raise HTTPException(status_code=400, detail="invalid_url")


def _doc_or_404(kind: str, item_id: str) -> dict:
    doc = get_db()[kind].find_one({"_id": oid(item_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="Not found")
    return doc


def _public(doc: dict, with_body: bool = True) -> dict:
    out = ser(doc)
    for field in PRIVATE_FIELDS:
        out.pop(field, None)
    if not with_body:
        out.pop("body_ru", None)
        out.pop("body_en", None)
    return out


def _published(kind: str, limit: int = 0, extra: Optional[dict] = None) -> list:
    cursor = get_db()[kind].find({"published": True, **(extra or {})}).sort(KINDS[kind]["sort"])
    if limit:
        cursor = cursor.limit(limit)
    return list(cursor)


def is_public_content_image(file_id: str) -> bool:
    """True while the picture belongs to a published review, client, team member or article."""
    db = get_db()
    return any(db[kind].find_one({"image_id": file_id, "published": True}, {"_id": 1}) for kind in KINDS)


def content_counts() -> dict:
    db = get_db()
    return {
        "reviews_new": db.reviews.count_documents({"status": "new"}),
        "demo": sum(db[kind].count_documents({"demo": True}) for kind in KINDS),
    }


def delete_demo_content() -> int:
    """Removes the sample reviews, clients, team members and articles with their pictures."""
    db = get_db()
    removed = 0
    for kind in KINDS:
        for doc in list(db[kind].find({"demo": True})):
            delete_file(doc.get("image_id"))
            db[kind].delete_one({"_id": doc["_id"]})
            removed += 1
    return removed


# --------------------------------------------------------------------------- #
# Public
# --------------------------------------------------------------------------- #
@public_router.get("/extras")
def extras():
    """The home page blocks in one request: reviews, clients, team and the latest articles."""
    db = get_db()
    return {
        "reviews": [_public(d) for d in _published("reviews", limit=12)],
        "reviews_total": db.reviews.count_documents({"published": True}),
        "clients": [_public(d) for d in _published("clients")],
        "team": [_public(d) for d in _published("team")],
        "articles": [_public(d, with_body=False) for d in _published("articles", limit=3)],
    }


@public_router.get("/reviews")
def reviews():
    return {"items": [_public(d) for d in _published("reviews")]}


@public_router.post("/reviews")
def submit_review(body: ReviewSubmit):
    """A visitor's review. It is saved hidden and appears on the website only after approval."""
    if body.website.strip():
        return {"ok": True}
    if not body.consent:
        raise HTTPException(status_code=400, detail="consent_required")
    email = body.email.strip().lower()
    if email and not valid_email(email):
        raise HTTPException(status_code=400, detail="invalid_email")
    db = get_db()
    doc = {
        **KINDS["reviews"]["blank"],
        "author": body.author.strip(),
        "company": body.company.strip(),
        "role_ru": body.role.strip(),
        "role_en": body.role.strip(),
        f"text_{body.lang}": body.text.strip(),
        "rating": body.rating,
        "date": now().date().isoformat(),
        "email": email,
        "source": "site",
        "status": "new",
        "image_id": "",
        "order": db.reviews.count_documents({}) + 1,
        "published": False,
        "demo": False,
        "created_at": now(),
        "updated_at": now(),
    }
    db.reviews.insert_one(doc)
    return {"ok": True}


@public_router.get("/articles")
def articles(
    category: str = Query("", pattern="^(company|employers|candidates)?$"),
    page: int = Query(1, ge=1, le=500),
    limit: int = Query(9, ge=1, le=30),
):
    db = get_db()
    query = {"published": True}
    if category:
        query["category"] = category
    cursor = db.articles.find(query).sort(KINDS["articles"]["sort"]).skip((page - 1) * limit).limit(limit)
    return {
        "items": [_public(d, with_body=False) for d in cursor],
        "total": db.articles.count_documents(query),
        "page": page,
        "limit": limit,
    }


@public_router.get("/articles/{slug}")
def article(slug: str):
    doc = get_db().articles.find_one({"slug": slug, "published": True})
    if not doc:
        raise HTTPException(status_code=404, detail="Not found")
    return _public(doc)


# --------------------------------------------------------------------------- #
# Admin: the same six operations for every kind
# --------------------------------------------------------------------------- #
def _register(kind: str) -> None:
    conf = KINDS[kind]
    model = conf["model"]

    @admin_router.get(f"/{kind}", name=f"list_{kind}")
    def list_items():
        # newest first for the admin, so reviews sent from the website are on top
        items = list(get_db()[kind].find().sort(conf["sort"]))
        items.sort(key=lambda d: d.get("status") != "new")
        return {"items": ser(items)}

    @admin_router.post(f"/{kind}", name=f"create_{kind}")
    def create_item(body: model):
        db = get_db()
        data = _clean(body.model_dump(exclude_unset=True))
        _check(kind, data)
        doc = {
            **conf["blank"], "image_id": "", "order": db[kind].count_documents({}) + 1,
            "published": True, "demo": False, "created_at": now(), "updated_at": now(),
        }
        doc.update(data)
        if kind == "articles":
            doc["slug"] = _unique_slug(doc["slug"] or doc["title_en"] or doc["title_ru"])
            doc["date"] = doc["date"] or now().date().isoformat()
        doc["_id"] = db[kind].insert_one(doc).inserted_id
        return ser(doc)

    @admin_router.put(f"/{kind}/{{item_id}}", name=f"update_{kind}")
    def update_item(item_id: str, body: model):
        doc = _doc_or_404(kind, item_id)
        data = _clean(body.model_dump(exclude_unset=True))
        _check(kind, data, doc)
        if kind == "articles" and "slug" in data:
            data["slug"] = _unique_slug(data["slug"] or doc.get("title_en") or doc.get("title_ru"), doc["_id"])
        if kind == "reviews":
            data["status"] = "read"  # the admin has looked at it
        data["updated_at"] = now()
        get_db()[kind].update_one({"_id": doc["_id"]}, {"$set": data})
        return ser(_doc_or_404(kind, item_id))

    @admin_router.delete(f"/{kind}/{{item_id}}", name=f"delete_{kind}")
    def delete_item(item_id: str):
        doc = _doc_or_404(kind, item_id)
        delete_file(doc.get("image_id"))
        get_db()[kind].delete_one({"_id": doc["_id"]})
        return {"ok": True}

    @admin_router.get(f"/{kind}/{{item_id}}/image", name=f"image_{kind}")
    def item_image(item_id: str):
        """Admin preview, also for pictures of hidden items."""
        found = read_file(_doc_or_404(kind, item_id).get("image_id"))
        if not found or found[3] != "image":
            raise HTTPException(status_code=404, detail="Not found", headers={"Cache-Control": "no-store"})
        data, name, content_type, _ = found
        response = file_response(data, name, content_type, inline=True)
        response.headers["Cache-Control"] = "private, no-store"
        return response

    @admin_router.post(f"/{kind}/{{item_id}}/image", name=f"upload_image_{kind}")
    def upload_image(item_id: str, file: UploadFile = File(...)):
        doc = _doc_or_404(kind, item_id)
        image_id = save_image(file, kind="image", max_side=conf["max_side"])
        get_db()[kind].update_one({"_id": doc["_id"]}, {"$set": {"image_id": image_id, "updated_at": now()}})
        delete_file(doc.get("image_id"))
        return ser(_doc_or_404(kind, item_id))

    @admin_router.delete(f"/{kind}/{{item_id}}/image", name=f"remove_image_{kind}")
    def remove_image(item_id: str):
        doc = _doc_or_404(kind, item_id)
        delete_file(doc.get("image_id"))
        get_db()[kind].update_one({"_id": doc["_id"]}, {"$set": {"image_id": "", "updated_at": now()}})
        return ser(_doc_or_404(kind, item_id))


for _kind in KINDS:
    _register(_kind)


# --------------------------------------------------------------------------- #
# Sample content, loaded together with the other demo data
# --------------------------------------------------------------------------- #
def seed_demo_content() -> None:
    """Loads the sample reviews, clients, team and articles once, into empty lists only.

    Only next to the other demo data: a database whose demo vacancies and profiles
    have already been removed gets no samples, whatever SEED_DEMO_DATA says.
    """
    db = get_db()
    if db.meta.find_one({"_id": "content_seeded"}):
        return
    db.meta.insert_one({"_id": "content_seeded", "at": now()})
    if any(db[kind].count_documents({}) for kind in KINDS):
        return
    if not (db.jobs.count_documents({"demo": True}) or db.candidates.count_documents({"demo": True})):
        return
    samples = {"reviews": DEMO_REVIEWS, "clients": DEMO_CLIENTS, "team": DEMO_TEAM, "articles": STARTER_ARTICLES}
    for kind, items in samples.items():
        for index, item in enumerate(items):
            created = now() - timedelta(days=index * 9)
            doc = {
                **KINDS[kind]["blank"], "image_id": "", "order": index + 1, "published": True, "demo": True,
                "created_at": created, "updated_at": created,
            }
            doc.update(item)
            if kind in ("reviews", "articles"):
                doc["date"] = doc.get("date") or created.date().isoformat()
            db[kind].insert_one(doc)
    log.info("Sample reviews, clients, team and articles loaded")


def seed_starter_articles() -> None:
    """Puts the starter articles into an empty news list once, as hidden drafts.

    Runs on every site. Where the demo data is loaded the news list is already
    filled, so this does nothing there. Nothing becomes public here: the admin
    reads each draft and switches it on in Admin -> News.
    """
    db = get_db()
    if db.meta.find_one({"_id": "articles_seeded"}):
        return
    db.meta.insert_one({"_id": "articles_seeded", "at": now()})
    if db.articles.count_documents({}):
        return
    for index, item in enumerate(STARTER_ARTICLES):
        created = now() - timedelta(seconds=index)
        doc = {
            **KINDS["articles"]["blank"], "image_id": "", "order": index + 1, "published": False,
            "created_at": created, "updated_at": created, "date": created.date().isoformat(),
        }
        doc.update(item)
        db.articles.insert_one(doc)
    log.info("Starter articles added as hidden drafts")
