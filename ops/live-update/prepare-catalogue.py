"""Prepare the official product list on the first catalogue release of this VPS."""
import hashlib
import hmac
import os
import sys
from pathlib import Path


DONE = "products_seeded"
PROGRESS = "akber_vps_product_import_dfa4fad_v1"


def prepare(db, catalog, new_id, timestamp):
    # The deployer holds the AKBER update lock and keeps the previous backend
    # serving until this returns. It is safe to resume after a process failure.
    completed = db.meta.find_one({"_id": DONE})
    if completed:
        if completed.get("prepared_by") == PROGRESS:
            db.meta.delete_one({"_id": PROGRESS})
        return "Existing catalogue initialization retained."

    progress = db.meta.find_one({"_id": PROGRESS})
    if progress is None:
        preserve = bool(db.product_categories.find_one({}, {"_id": 1}) or db.products.find_one({}, {"_id": 1}))
        plan = {"preserve": preserve, "at": timestamp}
        if not preserve:
            # Persist all allocated IDs before inserting anything. A retry can
            # then insert only missing records, including children of a category.
            plan["ids"] = [[new_id() for _ in range(1 + len(c["products"]))] for c in catalog]
        db.meta.update_one({"_id": PROGRESS}, {"$setOnInsert": plan}, upsert=True)
        progress = db.meta.find_one({"_id": PROGRESS})
    if progress["preserve"]:
        summary = "Existing catalogue content retained."
    else:
        ids = progress["ids"]
        if len(ids) != len(catalog) or any(len(row) != len(c["products"]) + 1 for row, c in zip(ids, catalog)):
            raise ValueError("The saved product import plan does not match this release.")
        at = progress["at"]
        for order, (category, row) in enumerate(zip(catalog, ids), 1):
            category_id = row[0]
            fields = {"name_ru": category["name_ru"], "name_en": category["name_en"],
                      "description_ru": category.get("description_ru", ""), "description_en": category.get("description_en", ""),
                      "icon": category.get("icon", "package"), "image_id": "", "order": order, "active": True,
                      "created_at": at, "updated_at": at}
            db.product_categories.update_one({"_id": category_id}, {"$setOnInsert": fields}, upsert=True)
            if not db.product_categories.find_one({"_id": category_id, "name_ru": fields["name_ru"], "name_en": fields["name_en"]}, {"_id": 1}):
                raise ValueError("A planned catalogue category changed. The existing record has been retained.")
            for position, (product_id, names) in enumerate(zip(row[1:], category["products"]), 1):
                ru, en = names
                identity = {"category_id": str(category_id), "name_ru": ru, "name_en": en}
                fields = {**identity, "description_ru": "", "description_en": "", "image_id": "",
                          "order": position, "active": True, "created_at": at, "updated_at": at}
                db.products.update_one({"_id": product_id}, {"$setOnInsert": fields}, upsert=True)
                if not db.products.find_one({"_id": product_id, **identity}, {"_id": 1}):
                    raise ValueError("A planned product changed. The existing record has been retained.")
        total = sum(len(row) - 1 for row in ids)
        summary = f"Verified catalogue: {len(ids)} categories, {total} products."

    db.meta.update_one({"_id": DONE}, {"$setOnInsert": {"at": timestamp, "prepared_by": PROGRESS}}, upsert=True)
    db.meta.delete_one({"_id": PROGRESS})
    return summary


def main():
    if len(sys.argv) != 3:
        sys.exit("Usage: prepare-catalogue.py RELEASE_BACKEND_DIRECTORY EXPECTED_RUNTIME_DIGEST")
    values = [os.environb.get(key) for key in (b"MONGO_URL", b"DB_NAME", b"JWT_SECRET")]
    if not all(values) or not hmac.compare_digest(hashlib.sha256(b"\0".join(values)).hexdigest(), sys.argv[2]):
        sys.exit("The catalogue task does not have the same database and login settings as the live service.")
    backend = Path(sys.argv[1]).resolve()
    sys.path.insert(0, str(backend))
    from app.catalog_data import PRODUCT_CATALOG
    from app.config import settings
    from app.db import get_db, now
    from bson import ObjectId
    from pymongo.errors import PyMongoError
    from pymongo.write_concern import WriteConcern

    if not settings.seed_products:
        print("Product import is disabled in the application settings.")
        return
    if len(PRODUCT_CATALOG) != 7 or sum(len(c["products"]) for c in PRODUCT_CATALOG) != 54:
        sys.exit("Unexpected client catalogue in this release. Inspect the source before updating.")
    try:
        db = get_db().with_options(write_concern=WriteConcern(w="majority", j=True, wtimeout=15000))
        print(prepare(db, PRODUCT_CATALOG, ObjectId, now()))
    except PyMongoError as exc:
        sys.exit(f"Product import could not finish ({type(exc).__name__}). Check MongoDB and rerun the update.")
    except ValueError as exc:
        sys.exit(str(exc))


if __name__ == "__main__":
    main()
