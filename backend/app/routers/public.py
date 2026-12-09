"""Everything the public website needs. No login required."""
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile

from ..config import settings
from ..db import get_db, now, oid, rx, ser, valid_email
from ..schemas import MessageIn
from ..seed import get_settings_doc, new_candidate
from ..storage import candidate_photo_response, file_response, read_file, read_upload, store_resume
from .catalog import is_public_product_image
from .content import is_public_content_image

router = APIRouter(prefix="/api/public", tags=["public"])

PUBLIC_SECTIONS = ("profiles", "placed")


def public_candidate(c: dict) -> dict:
    """The part of a candidate profile that may be shown on the website:
    no email, phone, resume or internal notes."""
    return {
        "id": str(c["_id"]),
        "code": c.get("code", ""),
        "name": c.get("public_name") or c.get("full_name", ""),
        "position_ru": c.get("position_ru", ""),
        "position_en": c.get("position_en", ""),
        "department_id": c.get("department_id", ""),
        "experience_years": c.get("experience_years"),
        "skills": c.get("skills") or [],
        "languages": c.get("languages") or [],
        "education": c.get("education", ""),
        "country": c.get("country", ""),
        "city": c.get("city", ""),
        "summary_ru": c.get("summary_ru", ""),
        "summary_en": c.get("summary_en", ""),
        "has_passport": c.get("has_passport"),
        "photo_id": c.get("photo_id", ""),
        "section": c.get("site_section", "hidden"),
        "featured": bool(c.get("featured")),
        "placed_company": c.get("placed_company", ""),
        "placed_city_ru": c.get("placed_city_ru", ""),
        "placed_city_en": c.get("placed_city_en", ""),
        "placed_date": c.get("placed_date", ""),
        "quote_ru": c.get("quote_ru", ""),
        "quote_en": c.get("quote_en", ""),
        "demo": bool(c.get("demo")),
    }


@router.get("/site")
def site():
    """Settings, departments and headline numbers, loaded once per visit."""
    db = get_db()
    departments = []
    for d in db.departments.find({"active": True}).sort([("order", 1), ("name_en", 1)]):
        item = ser(d)
        item["jobs"] = db.jobs.count_documents({"department_id": item["id"], "status": "published"})
        item["profiles"] = db.candidates.count_documents(
            {"department_id": item["id"], "site_section": "profiles"}
        )
        departments.append(item)
    stats = {
        "jobs": db.jobs.count_documents({"status": "published"}),
        "profiles": db.candidates.count_documents({"site_section": "profiles"}),
        "placed": db.candidates.count_documents({"site_section": "placed"}),
        "departments": len(departments),
    }
    return {
        "settings": get_settings_doc(),
        "departments": departments,
        "stats": stats,
        "registration_enabled": settings.registration_enabled,
    }


@router.get("/jobs")
def jobs(
    q: str = Query("", max_length=80),
    city: str = Query("", max_length=80),
    department: str = Query("", max_length=40),
    featured: bool = False,
    page: int = Query(1, ge=1, le=500),
    limit: int = Query(12, ge=1, le=50),
):
    db = get_db()
    query: dict = {"status": "published"}
    if q.strip():
        query["$or"] = [
            {field: rx(q)}
            for field in ("title_ru", "title_en", "description_ru", "description_en", "city_ru", "city_en")
        ]
    if city.strip():
        query["$and"] = [{"$or": [{"city_ru": city.strip()}, {"city_en": city.strip()}]}]
    if department:
        query["department_id"] = department
    if featured:
        query["featured"] = True

    total = db.jobs.count_documents(query)
    cursor = (
        db.jobs.find(query)
        .sort([("featured", -1), ("created_at", -1)])
        .skip((page - 1) * limit)
        .limit(limit)
    )
    cities = {}
    for j in db.jobs.find({"status": "published"}, {"city_ru": 1, "city_en": 1}):
        key = j.get("city_en") or j.get("city_ru")
        if key:
            cities[key] = {"ru": j.get("city_ru") or key, "en": j.get("city_en") or key}
    return {
        "items": ser(list(cursor)),
        "total": total,
        "cities": sorted(cities.values(), key=lambda c: c["en"]),
    }


@router.get("/jobs/{job_id}")
def job_detail(job_id: str):
    job = get_db().jobs.find_one({"_id": oid(job_id), "status": "published"})
    if not job:
        raise HTTPException(status_code=404, detail="job_not_found")
    return ser(job)


@router.get("/candidates")
def candidates(
    section: str = Query("profiles", pattern="^(profiles|placed)$"),
    department: str = Query("", max_length=40),
    featured: bool = False,
    q: str = Query("", max_length=80),
    limit: int = Query(60, ge=1, le=120),
):
    query: dict = {"site_section": section}
    if department:
        query["department_id"] = department
    if featured:
        query["featured"] = True
    if q.strip():
        query["$or"] = [{f: rx(q)} for f in ("position_ru", "position_en", "skills", "city")]
    sort = [("placed_date", -1), ("updated_at", -1)] if section == "placed" else [("featured", -1), ("updated_at", -1)]
    cursor = get_db().candidates.find(query).sort(sort).limit(limit)
    return {"items": [public_candidate(c) for c in cursor]}


@router.get("/candidates/{candidate_id}")
def candidate_detail(candidate_id: str):
    c = get_db().candidates.find_one(
        {"_id": oid(candidate_id), "site_section": {"$in": list(PUBLIC_SECTIONS)}}
    )
    if not c:
        raise HTTPException(status_code=404, detail="Not found")
    return public_candidate(c)


@router.get("/files/{file_id}")
def public_file(file_id: str):
    """Only publish the current site image, images of products shown on the
    website, pictures of published reviews, clients, team members and articles,
    or a currently published candidate's photo."""
    db = get_db()
    if db.candidates.find_one({"photo_id": file_id, "site_section": {"$in": list(PUBLIC_SECTIONS)}}, {"_id": 1}):
        return candidate_photo_response(file_id)
    is_site_image = db.settings.find_one({"_id": "site", "hero_image_id": file_id}, {"_id": 1})
    if not is_site_image and not is_public_product_image(file_id) and not is_public_content_image(file_id):
        raise HTTPException(status_code=404, detail="Not found", headers={"Cache-Control": "no-store"})
    found = read_file(file_id)
    if not found or found[3] != "image":
        raise HTTPException(status_code=404, detail="Not found")
    data, name, content_type, _ = found
    return file_response(data, name, content_type, inline=True, cache=True)


@router.post("/apply")
def apply(
    name: str = Form(..., min_length=2, max_length=120),
    email: str = Form(..., max_length=160),
    phone: str = Form("", max_length=40),
    city: str = Form("", max_length=80),
    country: str = Form("", max_length=80),
    position: str = Form("", max_length=160),
    message: str = Form("", max_length=2000),
    job_id: str = Form("", max_length=40),
    department_id: str = Form("", max_length=40),
    lang: str = Form("ru", pattern="^(ru|en)$"),
    consent: bool = Form(False),
    website: str = Form("", max_length=200),
    resume: UploadFile = File(...),
):
    """Application from a visitor without an account: for one vacancy, or a
    general resume when no job is given. It appears in the admin panel under
    Applications and as a candidate profile."""
    if website.strip():  # filled only by bots
        return {"ok": True}
    db = get_db()
    email = email.strip().lower()
    if not valid_email(email):
        raise HTTPException(status_code=400, detail="invalid_email")
    if not consent:
        raise HTTPException(status_code=400, detail="consent_required")

    job = None
    if job_id:
        job = db.jobs.find_one({"_id": oid(job_id), "status": "published"})
        if not job:
            raise HTTPException(status_code=404, detail="job_not_found")

    if department_id:
        try:
            known = db.departments.find_one({"_id": ObjectId(department_id)})
        except Exception:
            known = None
        if not known:
            department_id = ""

    data = read_upload(resume, settings.max_resume_bytes)
    resume_id, resume_name = store_resume(data, resume.filename)

    candidate = db.candidates.find_one({"email": email})
    if candidate:
        # Never overwrite an existing profile from an anonymous form.
        candidate_id = str(candidate["_id"])
    else:
        profile_resume_id, _ = store_resume(data, resume.filename)
        title = position.strip() or (job or {}).get(f"title_{lang}", "")
        doc = new_candidate(
            full_name=name.strip(),
            email=email,
            phone=phone.strip(),
            city=city.strip(),
            country=country.strip(),
            department_id=(job or {}).get("department_id") or department_id,
            resume_id=profile_resume_id,
            resume_name=resume_name,
            source="website",
        )
        doc[f"position_{lang}"] = title
        if job:
            other = "en" if lang == "ru" else "ru"
            doc[f"position_{other}"] = "" if position.strip() else job.get(f"title_{other}", "")
        candidate_id = str(db.candidates.insert_one(doc).inserted_id)

    db.applications.insert_one(
        {
            "job_id": str(job["_id"]) if job else "",
            "job_title_ru": (job or {}).get("title_ru", ""),
            "job_title_en": (job or {}).get("title_en", ""),
            "candidate_id": candidate_id,
            "name": name.strip(),
            "email": email,
            "phone": phone.strip(),
            "city": city.strip(),
            "position": position.strip(),
            "message": message.strip(),
            "resume_id": resume_id,
            "resume_name": resume_name,
            "status": "new",
            "source": "guest",
            "created_at": now(),
        }
    )
    return {"ok": True}


@router.post("/messages")
def send_message(body: MessageIn):
    """Contact form, employer staffing request, product enquiry and call-back request."""
    if body.website.strip():
        return {"ok": True}
    email = body.email.strip().lower()
    if body.type == "callback":
        # "Call me back" needs a phone number; the email is optional there.
        if sum(ch.isdigit() for ch in body.phone) < 7:
            raise HTTPException(status_code=400, detail="phone_required")
        if email and not valid_email(email):
            raise HTTPException(status_code=400, detail="invalid_email")
    elif not valid_email(email):
        raise HTTPException(status_code=400, detail="invalid_email")
    if not body.consent:
        raise HTTPException(status_code=400, detail="consent_required")
    doc = body.model_dump(exclude={"consent", "website"})
    doc = {k: v.strip() if isinstance(v, str) else v for k, v in doc.items()}
    doc.update({"email": email, "status": "new", "created_at": now()})
    get_db().messages.insert_one(doc)
    return {"ok": True}
