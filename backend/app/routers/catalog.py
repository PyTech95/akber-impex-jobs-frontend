"""Product catalogue: categories (main headings) with products (sub headings).

Public: one read-only endpoint for the Products page.
Admin: create, edit, hide, delete and upload images for categories and products.
"""
import logging
import re
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from ..catalog_data import PRODUCT_CATALOG
from ..db import get_db, now, oid, ser
from ..schemas import ProductCategoryIn, ProductIn
from ..security import require_admin
from ..storage import delete_file, file_response, read_file, save_image

log = logging.getLogger("akber")

public_router = APIRouter(prefix="/api/public", tags=["products"])
admin_router = APIRouter(prefix="/api/admin", tags=["admin-products"], dependencies=[Depends(require_admin)])

IMAGE_MAX_SIDE = 1200


# --------------------------------------------------------------------------- #
# Shared helpers
# --------------------------------------------------------------------------- #
def _tree(include_hidden: bool) -> list:
    """Categories in display order, each with its products."""
    db = get_db()
    categories = []
    for category in db.product_categories.find({} if include_hidden else {"active": True}).sort(
        [("order", 1), ("name_en", 1)]
    ):
        item = ser(category)
        query = {"category_id": item["id"]}
        if not include_hidden:
            query["active"] = True
        item["products"] = ser(list(db.products.find(query).sort([("order", 1), ("name_en", 1)])))
        categories.append(item)
    return categories


def is_public_product_image(file_id: str) -> bool:
    """True while the image belongs to a category or product that is shown on the website."""
    db = get_db()
    if db.product_categories.find_one({"image_id": file_id, "active": True}, {"_id": 1}):
        return True
    product = db.products.find_one({"image_id": file_id, "active": True}, {"category_id": 1})
    if not product:
        return False
    try:
        category_id = ObjectId(product.get("category_id", ""))
    except Exception:
        return False
    return bool(db.product_categories.find_one({"_id": category_id, "active": True}, {"_id": 1}))


def _clean(data: dict) -> dict:
    return {k: (v.strip() if isinstance(v, str) else v) for k, v in data.items() if v is not None}


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")[:60].strip("-")


def _category_slug(category: dict) -> str:
    """Address part of a category page (/products/<slug>), made once from its English name.

    It is not changed when the category is renamed, so links and search results keep working.
    """
    db = get_db()
    base = _slug(category.get("name_en", "")) or f"category-{str(category['_id'])[-6:]}"
    slug, n = base, 1
    while db.product_categories.find_one({"slug": slug, "_id": {"$ne": category["_id"]}}, {"_id": 1}):
        n += 1
        slug = f"{base}-{n}"
    return slug


def ensure_category_slugs() -> None:
    """Gives an address to every category that has none yet (run at start-up)."""
    db = get_db()
    for category in db.product_categories.find({"slug": {"$in": [None, ""]}}).sort([("order", 1)]):
        db.product_categories.update_one({"_id": category["_id"]}, {"$set": {"slug": _category_slug(category)}})


def _category_or_404(category_id: str) -> dict:
    category = get_db().product_categories.find_one({"_id": oid(category_id)})
    if not category:
        raise HTTPException(status_code=404, detail="Not found")
    return category


def _product_or_404(product_id: str) -> dict:
    product = get_db().products.find_one({"_id": oid(product_id)})
    if not product:
        raise HTTPException(status_code=404, detail="Not found")
    return product


def _image_preview(image_id: Optional[str]):
    """Admin preview, also for images of hidden items."""
    found = read_file(image_id)
    if not found or found[3] != "image":
        raise HTTPException(status_code=404, detail="Not found", headers={"Cache-Control": "no-store"})
    data, name, content_type, _ = found
    response = file_response(data, name, content_type, inline=True)
    response.headers["Cache-Control"] = "private, no-store"
    return response


def _replace_image(collection, doc: dict, file: UploadFile) -> None:
    image_id = save_image(file, kind="image", max_side=IMAGE_MAX_SIDE)
    collection.update_one({"_id": doc["_id"]}, {"$set": {"image_id": image_id, "updated_at": now()}})
    delete_file(doc.get("image_id"))


def _remove_image(collection, doc: dict) -> None:
    delete_file(doc.get("image_id"))
    collection.update_one({"_id": doc["_id"]}, {"$set": {"image_id": "", "updated_at": now()}})


# --------------------------------------------------------------------------- #
# Public
# --------------------------------------------------------------------------- #
@public_router.get("/products")
def products():
    """Everything the Products page shows: visible categories with their visible products."""
    return {"categories": _tree(include_hidden=False)}


# --------------------------------------------------------------------------- #
# Admin: categories
# --------------------------------------------------------------------------- #
@admin_router.get("/product-categories")
def list_categories():
    return {"items": _tree(include_hidden=True)}


@admin_router.post("/product-categories")
def create_category(body: ProductCategoryIn):
    db = get_db()
    data = _clean(body.model_dump(exclude_unset=True))
    if not (data.get("name_ru") or data.get("name_en")):
        raise HTTPException(status_code=400, detail="name_required")
    doc = {
        "name_ru": "", "name_en": "", "description_ru": "", "description_en": "",
        "icon": "package", "image_id": "", "order": db.product_categories.count_documents({}) + 1,
        "active": True, "created_at": now(), "updated_at": now(),
    }
    doc.update(data)
    doc["_id"] = db.product_categories.insert_one(doc).inserted_id
    doc["slug"] = _category_slug(doc)
    db.product_categories.update_one({"_id": doc["_id"]}, {"$set": {"slug": doc["slug"]}})
    out = ser(doc)
    out["products"] = []
    return out


@admin_router.put("/product-categories/{category_id}")
def update_category(category_id: str, body: ProductCategoryIn):
    db = get_db()
    category = _category_or_404(category_id)
    data = _clean(body.model_dump(exclude_unset=True))
    if "name_ru" in data or "name_en" in data:
        merged = {**category, **data}
        if not (merged.get("name_ru") or merged.get("name_en")):
            raise HTTPException(status_code=400, detail="name_required")
    if data:
        data["updated_at"] = now()
        db.product_categories.update_one({"_id": category["_id"]}, {"$set": data})
    return ser(_category_or_404(category_id))


@admin_router.delete("/product-categories/{category_id}")
def delete_category(category_id: str):
    """Deletes the category together with its products and all their images."""
    db = get_db()
    category = _category_or_404(category_id)
    removed = 0
    for product in db.products.find({"category_id": category_id}):
        delete_file(product.get("image_id"))
        removed += 1
    db.products.delete_many({"category_id": category_id})
    delete_file(category.get("image_id"))
    db.product_categories.delete_one({"_id": category["_id"]})
    return {"ok": True, "products": removed}


@admin_router.get("/product-categories/{category_id}/image")
def category_image(category_id: str):
    return _image_preview(_category_or_404(category_id).get("image_id"))


@admin_router.post("/product-categories/{category_id}/image")
def upload_category_image(category_id: str, file: UploadFile = File(...)):
    _replace_image(get_db().product_categories, _category_or_404(category_id), file)
    return ser(_category_or_404(category_id))


@admin_router.delete("/product-categories/{category_id}/image")
def remove_category_image(category_id: str):
    _remove_image(get_db().product_categories, _category_or_404(category_id))
    return ser(_category_or_404(category_id))


# --------------------------------------------------------------------------- #
# Admin: products
# --------------------------------------------------------------------------- #
@admin_router.post("/products")
def create_product(body: ProductIn):
    db = get_db()
    data = _clean(body.model_dump(exclude_unset=True))
    if not (data.get("name_ru") or data.get("name_en")):
        raise HTTPException(status_code=400, detail="name_required")
    if not data.get("category_id"):
        raise HTTPException(status_code=400, detail="category_required")
    _category_or_404(data["category_id"])
    doc = {
        "category_id": "", "name_ru": "", "name_en": "", "description_ru": "", "description_en": "",
        "image_id": "", "order": db.products.count_documents({"category_id": data["category_id"]}) + 1,
        "active": True, "created_at": now(), "updated_at": now(),
    }
    doc.update(data)
    doc["_id"] = db.products.insert_one(doc).inserted_id
    return ser(doc)


@admin_router.put("/products/{product_id}")
def update_product(product_id: str, body: ProductIn):
    db = get_db()
    product = _product_or_404(product_id)
    data = _clean(body.model_dump(exclude_unset=True))
    if "category_id" in data:
        if not data["category_id"]:
            raise HTTPException(status_code=400, detail="category_required")
        _category_or_404(data["category_id"])
    if "name_ru" in data or "name_en" in data:
        merged = {**product, **data}
        if not (merged.get("name_ru") or merged.get("name_en")):
            raise HTTPException(status_code=400, detail="name_required")
    if data:
        data["updated_at"] = now()
        db.products.update_one({"_id": product["_id"]}, {"$set": data})
    return ser(_product_or_404(product_id))


@admin_router.delete("/products/{product_id}")
def delete_product(product_id: str):
    product = _product_or_404(product_id)
    delete_file(product.get("image_id"))
    get_db().products.delete_one({"_id": product["_id"]})
    return {"ok": True}


@admin_router.get("/products/{product_id}/image")
def product_image(product_id: str):
    return _image_preview(_product_or_404(product_id).get("image_id"))


@admin_router.post("/products/{product_id}/image")
def upload_product_image(product_id: str, file: UploadFile = File(...)):
    _replace_image(get_db().products, _product_or_404(product_id), file)
    return ser(_product_or_404(product_id))


@admin_router.delete("/products/{product_id}/image")
def remove_product_image(product_id: str):
    _remove_image(get_db().products, _product_or_404(product_id))
    return ser(_product_or_404(product_id))


# --------------------------------------------------------------------------- #
# First start
# --------------------------------------------------------------------------- #
def seed_products() -> None:
    """Loads the client's product list once, and only if the catalogue is empty.

    Unlike the demo vacancies and candidates this is real content, so it is not
    tagged as sample data and is not removed by "Delete sample data".
    """
    db = get_db()
    if db.meta.find_one({"_id": "products_seeded"}):
        return
    db.meta.insert_one({"_id": "products_seeded", "at": now()})
    if db.product_categories.count_documents({}) or db.products.count_documents({}):
        return
    for order, category in enumerate(PRODUCT_CATALOG, start=1):
        category_id = str(
            db.product_categories.insert_one(
                {
                    "name_ru": category["name_ru"],
                    "name_en": category["name_en"],
                    "description_ru": category.get("description_ru", ""),
                    "description_en": category.get("description_en", ""),
                    "icon": category.get("icon", "package"),
                    "image_id": "",
                    "order": order,
                    "active": True,
                    "created_at": now(),
                    "updated_at": now(),
                }
            ).inserted_id
        )
        for position, (name_ru, name_en) in enumerate(category["products"], start=1):
            db.products.insert_one(
                {
                    "category_id": category_id,
                    "name_ru": name_ru,
                    "name_en": name_en,
                    "description_ru": "",
                    "description_en": "",
                    "image_id": "",
                    "order": position,
                    "active": True,
                    "created_at": now(),
                    "updated_at": now(),
                }
            )
    log.info("Product catalogue loaded")
