"""The signed-in candidate's own profile, resume and applications."""
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile

from ..db import get_db, now, oid, ser
from ..pdf import build_candidate_pdf
from ..schemas import ApplyIn, ProfileIn
from ..security import require_candidate
from ..storage import candidate_photo_response, delete_file, file_response, read_file, save_image, save_resume

router = APIRouter(prefix="/api/me", tags=["candidate"])

# Fields a candidate never sees about themselves
PRIVATE_FIELDS = ("notes", "demo", "user_id", "source")


def _own(user: dict) -> dict:
    candidate = get_db().candidates.find_one({"_id": oid(user["candidate_id"])})
    if not candidate:
        raise HTTPException(status_code=404, detail="Not found")
    return candidate


def _view(candidate: dict) -> dict:
    out = ser(candidate)
    for field in PRIVATE_FIELDS:
        out.pop(field, None)
    return out


@router.get("/profile")
def get_profile(user: dict = Depends(require_candidate)):
    return _view(_own(user))


@router.put("/profile")
def update_profile(body: ProfileIn, user: dict = Depends(require_candidate)):
    db = get_db()
    candidate = _own(user)
    data = body.model_dump(exclude_unset=True)
    lang = data.pop("lang", "ru")
    update = {}
    for field in ("full_name", "phone", "country", "city", "education"):
        if field in data and data[field] is not None:
            update[field] = data[field].strip()
    for field in ("experience_years", "has_passport"):
        if field in data:
            update[field] = data[field]
    for field in ("skills", "languages"):
        if data.get(field) is not None:
            update[field] = [s.strip()[:60] for s in data[field] if s and s.strip()][:30]
    if "department_id" in data:
        dept = data["department_id"] or ""
        if dept and not db.departments.find_one({"_id": oid(dept)}):
            dept = ""
        update["department_id"] = dept
    # Free-text fields are saved in the language the candidate is using.
    if data.get("position") is not None:
        update[f"position_{lang}"] = data["position"].strip()
    if data.get("summary") is not None:
        update[f"summary_{lang}"] = data["summary"].strip()

    if update:
        update["updated_at"] = now()
        db.candidates.update_one({"_id": candidate["_id"]}, {"$set": update})
        if "full_name" in update:
            db.users.update_one({"_id": user["_id"]}, {"$set": {"name": update["full_name"]}})
    return _view(_own(user))


@router.post("/resume")
def upload_resume(file: UploadFile = File(...), user: dict = Depends(require_candidate)):
    candidate = _own(user)
    resume_id, resume_name = save_resume(file)
    get_db().candidates.update_one(
        {"_id": candidate["_id"]},
        {"$set": {"resume_id": resume_id, "resume_name": resume_name, "updated_at": now()}},
    )
    delete_file(candidate.get("resume_id"))
    return _view(_own(user))


@router.get("/resume")
def download_resume(user: dict = Depends(require_candidate)):
    found = read_file(_own(user).get("resume_id"))
    if not found:
        raise HTTPException(status_code=404, detail="Not found")
    data, name, content_type, _ = found
    return file_response(data, name, content_type)


@router.get("/cv")
def own_cv(lang: str = Query("en", pattern="^(ru|en)$"), user: dict = Depends(require_candidate)):
    """The candidate's own profile as a ready-to-send PDF (the "CV builder")."""
    candidate = _own(user)
    department = ""
    if candidate.get("department_id"):
        found = get_db().departments.find_one({"_id": oid(candidate["department_id"])})
        if found:
            department = found.get(f"name_{lang}") or found.get("name_en") or found.get("name_ru", "")
    photo = read_file(candidate.get("photo_id"))
    # The candidate's own copy: contacts are included, the agency's notes and status are not.
    data = build_candidate_pdf(
        {**candidate, "notes": ""}, department, photo[0] if photo else None, lang, show_status=False
    )
    name = "".join(ch if ch.isalnum() else "-" for ch in candidate.get("full_name", "")).strip("-") or "CV"
    return file_response(data, f"CV-{name}.pdf"[:80], "application/pdf")


@router.get("/photo")
def own_photo(user: dict = Depends(require_candidate)):
    return candidate_photo_response(_own(user).get("photo_id"))


@router.post("/photo")
def upload_photo(file: UploadFile = File(...), user: dict = Depends(require_candidate)):
    candidate = _own(user)
    photo_id = save_image(file, kind="photo")
    get_db().candidates.update_one(
        {"_id": candidate["_id"]}, {"$set": {"photo_id": photo_id, "updated_at": now()}}
    )
    delete_file(candidate.get("photo_id"))
    return _view(_own(user))


@router.get("/applications")
def my_applications(user: dict = Depends(require_candidate)):
    cursor = (
        get_db()
        .applications.find({"candidate_id": user["candidate_id"], "source": "account"})
        .sort("created_at", -1)
    )
    items = []
    for a in cursor:
        items.append(
            {
                "id": str(a["_id"]),
                "job_id": a.get("job_id", ""),
                "job_title_ru": a.get("job_title_ru", ""),
                "job_title_en": a.get("job_title_en", ""),
                "status": a.get("status", "new"),
                "created_at": ser(a.get("created_at")),
            }
        )
    return {"items": items}


@router.post("/applications")
def apply(body: ApplyIn, user: dict = Depends(require_candidate)):
    db = get_db()
    candidate = _own(user)
    job = db.jobs.find_one({"_id": oid(body.job_id), "status": "published"})
    if not job:
        raise HTTPException(status_code=404, detail="job_not_found")
    if not candidate.get("resume_id"):
        raise HTTPException(status_code=400, detail="resume_required")
    if db.applications.find_one(
        {"candidate_id": user["candidate_id"], "job_id": str(job["_id"]), "source": "account"}
    ):
        raise HTTPException(status_code=409, detail="already_applied")
    db.applications.insert_one(
        {
            "job_id": str(job["_id"]),
            "job_title_ru": job.get("title_ru", ""),
            "job_title_en": job.get("title_en", ""),
            "candidate_id": user["candidate_id"],
            "name": candidate.get("full_name", ""),
            "email": candidate.get("email", ""),
            "phone": candidate.get("phone", ""),
            "city": candidate.get("city", ""),
            "position": "",
            "message": body.message.strip(),
            # No copy of the file: the admin always gets the candidate's
            # current resume from the profile.
            "resume_id": "",
            "resume_name": "",
            "status": "new",
            "source": "account",
            "created_at": now(),
        }
    )
    return {"ok": True}
