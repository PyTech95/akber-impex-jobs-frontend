"""Admin panel API. Every route here requires an admin login."""
import csv
import io
import zipfile
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response

from .. import seo
from ..db import get_db, now, oid, rx, ser, valid_email
from ..pdf import build_candidate_pdf
from ..schemas import (
    ApplicationUpdate,
    CandidateIn,
    DepartmentIn,
    JobIn,
    MessageUpdate,
    SettingsIn,
)
from ..security import require_admin
from ..seed import get_settings_doc, new_candidate
from ..storage import candidate_photo_response, delete_file, file_response, read_file, save_image, save_resume
from .content import content_counts, delete_demo_content, valid_url

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])

CANDIDATE_STATUSES = ["new", "screening", "shortlisted", "interview", "offer", "visa", "placed", "rejected"]
NULLABLE = ("experience_years", "has_passport")
LIST_FIELDS = ("skills", "languages")
CHOICE_FIELDS = ("status", "site_section", "featured")


# --------------------------------------------------------------------------- #
# Dashboard
# --------------------------------------------------------------------------- #
@router.get("/dashboard")
def dashboard():
    db = get_db()
    departments = []
    for d in db.departments.find().sort([("order", 1)]):
        did = str(d["_id"])
        departments.append(
            {
                "id": did,
                "name_ru": d.get("name_ru", ""),
                "name_en": d.get("name_en", ""),
                "candidates": db.candidates.count_documents({"department_id": did}),
                "jobs": db.jobs.count_documents({"department_id": did, "status": "published"}),
            }
        )
    return {
        "counts": {
            "candidates": db.candidates.count_documents({}),
            "candidates_new": db.candidates.count_documents({"status": "new"}),
            "on_site": db.candidates.count_documents({"site_section": {"$in": ["profiles", "placed"]}}),
            "placed": db.candidates.count_documents({"status": "placed"}),
            "applications": db.applications.count_documents({}),
            "applications_new": db.applications.count_documents({"status": "new"}),
            "messages_new": db.messages.count_documents({"status": "new"}),
            "jobs_published": db.jobs.count_documents({"status": "published"}),
            "reviews_new": content_counts()["reviews_new"],
        },
        "by_status": {s: db.candidates.count_documents({"status": s}) for s in CANDIDATE_STATUSES},
        "departments": departments,
        "recent_applications": ser(list(db.applications.find().sort("created_at", -1).limit(6))),
        "recent_messages": ser(list(db.messages.find().sort("created_at", -1).limit(5))),
        "demo": db.candidates.count_documents({"demo": True})
        + db.jobs.count_documents({"demo": True})
        + content_counts()["demo"],
    }


# --------------------------------------------------------------------------- #
# Candidates
# --------------------------------------------------------------------------- #
def _candidate_or_404(candidate_id: str) -> dict:
    candidate = get_db().candidates.find_one({"_id": oid(candidate_id)})
    if not candidate:
        raise HTTPException(status_code=404, detail="Not found")
    return candidate


def _clean_candidate(data: dict) -> dict:
    db = get_db()
    out = {}
    for key, value in data.items():
        if value is None:
            if key in CHOICE_FIELDS:
                continue
            if key not in NULLABLE:
                value = [] if key in LIST_FIELDS else ""
        if isinstance(value, str):
            value = value.strip()
        if key in LIST_FIELDS:
            value = [s.strip()[:60] for s in value if s and s.strip()][:30]
        out[key] = value
    if out.get("email"):
        out["email"] = out["email"].lower()
        if not valid_email(out["email"]):
            raise HTTPException(status_code=400, detail="invalid_email")
    if out.get("department_id") and not db.departments.find_one({"_id": oid(out["department_id"])}):
        raise HTTPException(status_code=400, detail="department_not_found")
    # Moving a profile to "Already placed" also marks the candidate as placed.
    if out.get("site_section") == "placed" and "status" not in out:
        out["status"] = "placed"
    return out


def _candidate_query(q, department, status, section, source) -> dict:
    query: dict = {}
    if q and q.strip():
        query["$or"] = [
            {f: rx(q)}
            for f in ("full_name", "email", "phone", "code", "position_ru", "position_en", "skills", "city")
        ]
    if department:
        query["department_id"] = "" if department == "none" else department
    if status:
        query["status"] = status
    if section:
        query["site_section"] = section
    if source:
        query["source"] = source
    return query


@router.get("/candidates")
def list_candidates(
    q: str = Query("", max_length=80),
    department: str = Query("", max_length=40),
    status: str = Query("", max_length=20),
    section: str = Query("", max_length=20),
    source: str = Query("", max_length=20),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    db = get_db()
    query = _candidate_query(q, department, status, section, source)
    total = db.candidates.count_documents(query)
    cursor = db.candidates.find(query).sort("created_at", -1).skip((page - 1) * limit).limit(limit)
    return {"items": ser(list(cursor)), "total": total}


@router.get("/candidates/export.csv")
def export_candidates(
    q: str = Query("", max_length=80),
    department: str = Query("", max_length=40),
    status: str = Query("", max_length=20),
    section: str = Query("", max_length=20),
    source: str = Query("", max_length=20),
):
    db = get_db()
    names = {str(d["_id"]): d.get("name_en") or d.get("name_ru", "") for d in db.departments.find()}
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "ID", "Full name", "Email", "Phone", "Country", "City", "Department",
            "Position (EN)", "Position (RU)", "Experience (years)", "Skills", "Languages",
            "Education", "Passport", "Status", "Website section", "Featured", "Source",
            "Placed city", "Placed date", "Created",
        ]
    )
    query = _candidate_query(q, department, status, section, source)
    for c in db.candidates.find(query).sort("created_at", -1):
        created = c.get("created_at")
        writer.writerow(
            [
                c.get("code", ""), c.get("full_name", ""), c.get("email", ""), c.get("phone", ""),
                c.get("country", ""), c.get("city", ""), names.get(c.get("department_id", ""), ""),
                c.get("position_en", ""), c.get("position_ru", ""),
                "" if c.get("experience_years") is None else c.get("experience_years"),
                ", ".join(c.get("skills") or []), ", ".join(c.get("languages") or []),
                c.get("education", ""),
                "" if c.get("has_passport") is None else ("yes" if c.get("has_passport") else "no"),
                c.get("status", ""), c.get("site_section", ""), "yes" if c.get("featured") else "no",
                c.get("source", ""), c.get("placed_city_en") or c.get("placed_city_ru", ""),
                c.get("placed_date", ""), created.strftime("%Y-%m-%d") if created else "",
            ]
        )
    # utf-8-sig so Excel opens Cyrillic text correctly
    return file_response(buffer.getvalue().encode("utf-8-sig"), "candidates.csv", "text/csv; charset=utf-8")


@router.post("/candidates")
def create_candidate(body: CandidateIn):
    data = _clean_candidate(body.model_dump(exclude_unset=True))
    if not data.get("full_name"):
        raise HTTPException(status_code=400, detail="name_required")
    doc = new_candidate(**data, source="admin")
    doc["_id"] = get_db().candidates.insert_one(doc).inserted_id
    return ser(doc)


@router.get("/candidates/{candidate_id}")
def get_candidate(candidate_id: str):
    db = get_db()
    candidate = _candidate_or_404(candidate_id)
    out = ser(candidate)
    out["applications"] = ser(
        list(db.applications.find({"candidate_id": out["id"]}).sort("created_at", -1).limit(30))
    )
    return out


@router.put("/candidates/{candidate_id}")
def update_candidate(candidate_id: str, body: CandidateIn):
    db = get_db()
    candidate = _candidate_or_404(candidate_id)
    data = _clean_candidate(body.model_dump(exclude_unset=True))
    if "full_name" in data and not data["full_name"]:
        raise HTTPException(status_code=400, detail="name_required")
    if data:
        data["updated_at"] = now()
        db.candidates.update_one({"_id": candidate["_id"]}, {"$set": data})
        if data.get("full_name") and candidate.get("user_id"):
            db.users.update_one({"_id": oid(candidate["user_id"])}, {"$set": {"name": data["full_name"]}})
    return ser(_candidate_or_404(candidate_id))


def _remove_candidate(candidate: dict) -> None:
    db = get_db()
    candidate_id = str(candidate["_id"])
    for application in db.applications.find({"candidate_id": candidate_id}):
        delete_file(application.get("resume_id"))
    db.applications.delete_many({"candidate_id": candidate_id})
    delete_file(candidate.get("resume_id"))
    delete_file(candidate.get("photo_id"))
    if candidate.get("user_id"):
        db.users.delete_one({"_id": oid(candidate["user_id"]), "role": "candidate"})
    db.candidates.delete_one({"_id": candidate["_id"]})


@router.delete("/candidates/{candidate_id}")
def delete_candidate(candidate_id: str):
    """Removes the profile, its files, its applications and its login."""
    _remove_candidate(_candidate_or_404(candidate_id))
    return {"ok": True}


@router.post("/candidates/{candidate_id}/resume")
def upload_candidate_resume(candidate_id: str, file: UploadFile = File(...)):
    candidate = _candidate_or_404(candidate_id)
    resume_id, resume_name = save_resume(file)
    get_db().candidates.update_one(
        {"_id": candidate["_id"]},
        {"$set": {"resume_id": resume_id, "resume_name": resume_name, "updated_at": now()}},
    )
    delete_file(candidate.get("resume_id"))
    return ser(_candidate_or_404(candidate_id))


@router.delete("/candidates/{candidate_id}/resume")
def remove_candidate_resume(candidate_id: str):
    candidate = _candidate_or_404(candidate_id)
    delete_file(candidate.get("resume_id"))
    get_db().candidates.update_one(
        {"_id": candidate["_id"]}, {"$set": {"resume_id": "", "resume_name": "", "updated_at": now()}}
    )
    return ser(_candidate_or_404(candidate_id))


@router.get("/candidates/{candidate_id}/resume")
def download_candidate_resume(candidate_id: str):
    found = read_file(_candidate_or_404(candidate_id).get("resume_id"))
    if not found:
        raise HTTPException(status_code=404, detail="Not found")
    data, name, content_type, _ = found
    return file_response(data, name, content_type)


@router.get("/candidates/{candidate_id}/photo")
def get_candidate_photo(candidate_id: str):
    return candidate_photo_response(_candidate_or_404(candidate_id).get("photo_id"))


@router.post("/candidates/{candidate_id}/photo")
def upload_candidate_photo(candidate_id: str, file: UploadFile = File(...)):
    candidate = _candidate_or_404(candidate_id)
    photo_id = save_image(file, kind="photo")
    get_db().candidates.update_one(
        {"_id": candidate["_id"]}, {"$set": {"photo_id": photo_id, "updated_at": now()}}
    )
    delete_file(candidate.get("photo_id"))
    return ser(_candidate_or_404(candidate_id))


@router.delete("/candidates/{candidate_id}/photo")
def remove_candidate_photo(candidate_id: str):
    candidate = _candidate_or_404(candidate_id)
    delete_file(candidate.get("photo_id"))
    get_db().candidates.update_one(
        {"_id": candidate["_id"]}, {"$set": {"photo_id": "", "updated_at": now()}}
    )
    return ser(_candidate_or_404(candidate_id))


def _profile_pdf(candidate: dict, lang: str) -> bytes:
    db = get_db()
    department = ""
    if candidate.get("department_id"):
        d = db.departments.find_one({"_id": oid(candidate["department_id"])})
        if d:
            department = d.get(f"name_{lang}") or d.get("name_en") or d.get("name_ru", "")
    photo = read_file(candidate.get("photo_id"))
    return build_candidate_pdf(candidate, department, photo[0] if photo else None, lang)


def _file_stub(candidate: dict) -> str:
    name = "".join(ch if ch.isalnum() else "-" for ch in candidate.get("full_name", "")).strip("-")
    return f"{candidate.get('code', 'profile')}-{name}"[:80]


@router.get("/candidates/{candidate_id}/profile.pdf")
def candidate_pdf(candidate_id: str, lang: str = Query("en", pattern="^(ru|en)$")):
    candidate = _candidate_or_404(candidate_id)
    return file_response(_profile_pdf(candidate, lang), f"{_file_stub(candidate)}.pdf", "application/pdf")


@router.get("/candidates/{candidate_id}/package.zip")
def candidate_package(candidate_id: str, lang: str = Query("en", pattern="^(ru|en)$")):
    """The complete profile in one download: profile PDF, resume and photo."""
    candidate = _candidate_or_404(candidate_id)
    stub = _file_stub(candidate)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(f"{stub}/profile.pdf", _profile_pdf(candidate, lang))
        resume = read_file(candidate.get("resume_id"))
        if resume:
            archive.writestr(f"{stub}/resume-{resume[1]}", resume[0])
        photo = read_file(candidate.get("photo_id"))
        if photo:
            archive.writestr(f"{stub}/photo.jpg", photo[0])
    return file_response(buffer.getvalue(), f"{stub}.zip", "application/zip")


# --------------------------------------------------------------------------- #
# Departments
# --------------------------------------------------------------------------- #
@router.get("/departments")
def list_departments():
    db = get_db()
    items = []
    for d in db.departments.find().sort([("order", 1), ("name_en", 1)]):
        item = ser(d)
        item["candidates"] = db.candidates.count_documents({"department_id": item["id"]})
        item["jobs"] = db.jobs.count_documents({"department_id": item["id"]})
        items.append(item)
    return {"items": items}


def _clean_text(data: dict) -> dict:
    return {k: (v.strip() if isinstance(v, str) else v) for k, v in data.items() if v is not None}


@router.post("/departments")
def create_department(body: DepartmentIn):
    db = get_db()
    data = _clean_text(body.model_dump(exclude_unset=True))
    if not (data.get("name_ru") or data.get("name_en")):
        raise HTTPException(status_code=400, detail="name_required")
    doc = {
        "name_ru": "", "name_en": "", "description_ru": "", "description_en": "",
        "icon": "briefcase", "order": db.departments.count_documents({}) + 1,
        "active": True, "created_at": now(),
    }
    doc.update(data)
    doc["_id"] = db.departments.insert_one(doc).inserted_id
    return ser(doc)


@router.put("/departments/{department_id}")
def update_department(department_id: str, body: DepartmentIn):
    db = get_db()
    data = _clean_text(body.model_dump(exclude_unset=True))
    result = db.departments.update_one({"_id": oid(department_id)}, {"$set": data}) if data else None
    doc = db.departments.find_one({"_id": oid(department_id)})
    if not doc or (result is not None and result.matched_count == 0):
        raise HTTPException(status_code=404, detail="Not found")
    return ser(doc)


@router.delete("/departments/{department_id}")
def delete_department(department_id: str):
    """Candidates and vacancies of a deleted department are kept, without a department."""
    db = get_db()
    result = db.departments.delete_one({"_id": oid(department_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    db.candidates.update_many({"department_id": department_id}, {"$set": {"department_id": ""}})
    db.jobs.update_many({"department_id": department_id}, {"$set": {"department_id": ""}})
    return {"ok": True}


# --------------------------------------------------------------------------- #
# Vacancies
# --------------------------------------------------------------------------- #
@router.get("/jobs")
def list_jobs(q: str = Query("", max_length=80), status: str = Query("", max_length=20)):
    db = get_db()
    query: dict = {}
    if q.strip():
        query["$or"] = [{f: rx(q)} for f in ("title_ru", "title_en", "city_ru", "city_en")]
    if status:
        query["status"] = status
    items = []
    for j in db.jobs.find(query).sort("created_at", -1):
        item = ser(j)
        item["applications"] = db.applications.count_documents({"job_id": item["id"]})
        items.append(item)
    return {"items": items}


@router.post("/jobs")
def create_job(body: JobIn):
    data = _clean_text(body.model_dump(exclude_unset=True))
    if not (data.get("title_ru") or data.get("title_en")):
        raise HTTPException(status_code=400, detail="name_required")
    doc = {
        "title_ru": "", "title_en": "", "department_id": "", "city_ru": "", "city_en": "",
        "salary_min": None, "salary_max": None, "currency": "RUB", "employment": "full_time",
        "vacancies": 1, "description_ru": "", "description_en": "", "requirements_ru": "",
        "requirements_en": "", "benefits_ru": "", "benefits_en": "", "status": "draft",
        "featured": False, "demo": False, "created_at": now(), "updated_at": now(),
    }
    doc.update(data)
    doc["_id"] = get_db().jobs.insert_one(doc).inserted_id
    return ser(doc)


@router.put("/jobs/{job_id}")
def update_job(job_id: str, body: JobIn):
    db = get_db()
    data = body.model_dump(exclude_unset=True)
    # Salary may be cleared (null); every other null is ignored.
    data = {
        k: (v.strip() if isinstance(v, str) else v)
        for k, v in data.items()
        if v is not None or k in ("salary_min", "salary_max")
    }
    data["updated_at"] = now()
    result = db.jobs.update_one({"_id": oid(job_id)}, {"$set": data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return ser(db.jobs.find_one({"_id": oid(job_id)}))


@router.delete("/jobs/{job_id}")
def delete_job(job_id: str):
    result = get_db().jobs.delete_one({"_id": oid(job_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"ok": True}


# --------------------------------------------------------------------------- #
# Applications
# --------------------------------------------------------------------------- #
@router.get("/applications")
def list_applications(
    q: str = Query("", max_length=80),
    status: str = Query("", max_length=20),
    job: str = Query("", max_length=40),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    db = get_db()
    query: dict = {}
    if q.strip():
        query["$or"] = [{f: rx(q)} for f in ("name", "email", "phone", "job_title_ru", "job_title_en")]
    if status:
        query["status"] = status
    if job:
        query["job_id"] = "" if job == "none" else job
    total = db.applications.count_documents(query)
    items = []
    cursor = db.applications.find(query).sort("created_at", -1).skip((page - 1) * limit).limit(limit)
    for a in cursor:
        item = ser(a)
        candidate = None
        if a.get("candidate_id"):
            candidate = db.candidates.find_one(
                {"_id": oid(a["candidate_id"])}, {"code": 1, "resume_id": 1, "full_name": 1}
            )
        item["candidate_code"] = (candidate or {}).get("code", "")
        item["has_resume"] = bool(a.get("resume_id") or (candidate or {}).get("resume_id"))
        if not candidate:
            item["candidate_id"] = ""
        items.append(item)
    return {"items": items, "total": total}


@router.put("/applications/{application_id}")
def update_application(application_id: str, body: ApplicationUpdate):
    db = get_db()
    result = db.applications.update_one(
        {"_id": oid(application_id)}, {"$set": {"status": body.status, "updated_at": now()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return ser(db.applications.find_one({"_id": oid(application_id)}))


@router.get("/applications/{application_id}/resume")
def application_resume(application_id: str):
    db = get_db()
    application = db.applications.find_one({"_id": oid(application_id)})
    if not application:
        raise HTTPException(status_code=404, detail="Not found")
    found = read_file(application.get("resume_id"))
    if not found and application.get("candidate_id"):
        candidate = db.candidates.find_one({"_id": oid(application["candidate_id"])})
        found = read_file((candidate or {}).get("resume_id"))
    if not found:
        raise HTTPException(status_code=404, detail="Not found")
    data, name, content_type, _ = found
    return file_response(data, name, content_type)


@router.delete("/applications/{application_id}")
def delete_application(application_id: str):
    db = get_db()
    application = db.applications.find_one({"_id": oid(application_id)})
    if not application:
        raise HTTPException(status_code=404, detail="Not found")
    delete_file(application.get("resume_id"))
    db.applications.delete_one({"_id": application["_id"]})
    return {"ok": True}


# --------------------------------------------------------------------------- #
# Messages (contact form and employer requests)
# --------------------------------------------------------------------------- #
@router.get("/messages")
def list_messages(
    type: str = Query("", max_length=20),
    status: str = Query("", max_length=20),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
):
    db = get_db()
    query: dict = {}
    if type:
        query["type"] = type
    if status:
        query["status"] = status
    total = db.messages.count_documents(query)
    cursor = db.messages.find(query).sort("created_at", -1).skip((page - 1) * limit).limit(limit)
    return {"items": ser(list(cursor)), "total": total}


@router.put("/messages/{message_id}")
def update_message(message_id: str, body: MessageUpdate):
    db = get_db()
    result = db.messages.update_one({"_id": oid(message_id)}, {"$set": {"status": body.status}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return ser(db.messages.find_one({"_id": oid(message_id)}))


@router.delete("/messages/{message_id}")
def delete_message(message_id: str):
    result = get_db().messages.delete_one({"_id": oid(message_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"ok": True}


# --------------------------------------------------------------------------- #
# Site content and settings
# --------------------------------------------------------------------------- #
@router.get("/settings")
def read_settings():
    return get_settings_doc()


@router.put("/settings")
def write_settings(body: SettingsIn):
    data = body.model_dump(exclude_unset=True)
    data = {k: (v.strip() if isinstance(v, str) else v) for k, v in data.items() if v is not None}
    if data.get("email") and not valid_email(data["email"]):
        raise HTTPException(status_code=400, detail="invalid_email")
    links = [data.get(key, "") for key in ("video_url", "social_vk", "social_max", "social_dzen", "social_tenchat")]
    links += [(rating.get("url") or "").strip() for rating in data.get("ratings", [])]
    if not all(valid_url(link) for link in links):
        raise HTTPException(status_code=400, detail="invalid_url")
    # Search engines: keep the bare codes, whatever was pasted, and refuse what cannot be a code.
    for key, clean in (("seo_google_verification", seo.verification_code), ("seo_yandex_verification", seo.verification_code),
                       ("seo_metrica_id", seo.counter_id), ("seo_ga4_id", seo.ga4_id)):
        if data.get(key):
            data[key] = clean(data[key])
            if not data[key]:
                raise HTTPException(status_code=400, detail="invalid_code")
    if "seo_pages" in data:  # only known pages, only fields that were filled in
        data["seo_pages"] = {
            key: {name: text.strip() for name, text in row.items() if text.strip()}
            for key, row in data["seo_pages"].items() if key in seo.PAGE_KEYS
        }
        data["seo_pages"] = {key: row for key, row in data["seo_pages"].items() if row}
    for key in ("figures", "ratings", "guarantees"):
        if key in data:  # drop rows the admin left completely empty
            data[key] = [
                {k: v.strip() for k, v in row.items()} for row in data[key] if any(v.strip() for v in row.values())
            ]
    if data:
        get_db().settings.update_one({"_id": "site"}, {"$set": data}, upsert=True)
    return get_settings_doc()


@router.post("/settings/hero-image")
def upload_hero_image(file: UploadFile = File(...)):
    old = get_settings_doc().get("hero_image_id")
    image_id = save_image(file, kind="image", max_side=1600)
    get_db().settings.update_one({"_id": "site"}, {"$set": {"hero_image_id": image_id}}, upsert=True)
    delete_file(old)
    return get_settings_doc()


@router.delete("/settings/hero-image")
def remove_hero_image():
    delete_file(get_settings_doc().get("hero_image_id"))
    get_db().settings.update_one({"_id": "site"}, {"$set": {"hero_image_id": ""}}, upsert=True)
    return get_settings_doc()


@router.delete("/demo-data")
def delete_demo_data():
    """Removes the demo vacancies, demo candidate profiles and the sample
    reviews, clients, team members and articles before launch."""
    db = get_db()
    removed = 0
    for candidate in list(db.candidates.find({"demo": True})):
        _remove_candidate(candidate)
        removed += 1
    jobs = db.jobs.delete_many({"demo": True}).deleted_count
    return {"candidates": removed, "jobs": jobs, "content": delete_demo_content()}
