import hashlib
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from . import schemas
from .dependencies import administrator, authenticated, candidate_auth, candidate_by_id, candidate_for_user, database
from .job_routes import like_pattern
from .models import Application, AuditEvent, AuthSession, Candidate, StoredFile, User, now
from .security import APIError, Auth, PASSWORDS, normalize_email, rate_limit
from .serializers import application_json, file_json, page_json, profile_json
from .uploads import MIB, validate_upload

router = APIRouter(prefix="/api")


def update_profile(db, candidate, fields):
    user = db.get(User, candidate.user_id)
    for key, value in fields.items():
        if key in {"name", "preferred_language", "active"}:
            setattr(user, key, value)
        else:
            setattr(candidate, key, value)
    candidate.updated_at = now()
    if fields.get("active") is False:
        db.execute(delete(AuthSession).where(AuthSession.user_id == user.id))


def file_referenced(db, file_id):
    return bool(db.scalar(select(Application.id).where(or_(Application.resume_id == file_id, Application.photo_id == file_id)).limit(1)))


@router.get("/candidate/profile")
def own_profile(auth: Auth = Depends(candidate_auth), db: Session = Depends(database)):
    return profile_json(db, candidate_for_user(db, auth.user.id))


@router.patch("/candidate/profile")
def save_profile(payload: schemas.ProfilePatch, auth: Auth = Depends(candidate_auth), db: Session = Depends(database)):
    candidate = candidate_for_user(db, auth.user.id, lock=True)
    update_profile(db, candidate, payload.model_dump(exclude_unset=True))
    db.commit()
    return profile_json(db, candidate)


@router.post("/candidate/files", status_code=201)
def upload_file(request: Request, kind: str = Form(...), file: UploadFile = File(...), auth: Auth = Depends(candidate_auth), db: Session = Depends(database)):
    rate_limit(request.app, request, "upload", 30, 60 * 60, auth.user.id)
    if kind not in {"resume", "photo"}:
        raise APIError(422, "invalid_file_kind", "Choose a résumé or a profile photo.")
    maximum = (8 if kind == "resume" else 2) * MIB
    content = bytearray()
    try:
        while chunk := file.file.read(min(64 * 1024, maximum + 1 - len(content))):
            content.extend(chunk)
            if len(content) > maximum:
                raise APIError(413, "file_too_large", "Résumé limit is 8 MB; photo limit is 2 MB.")
        filename, mime_type, clean = validate_upload(kind, file.filename, bytes(content))
    finally:
        file.file.close()
    candidate = candidate_for_user(db, auth.user.id, lock=True)
    old_id = getattr(candidate, f"{kind}_id")
    replaceable = old_id if old_id and not file_referenced(db, old_id) else None
    query = select(func.count(), func.coalesce(func.sum(StoredFile.size), 0)).where(StoredFile.user_id == auth.user.id)
    if replaceable:
        query = query.where(StoredFile.id != replaceable)
    count, size = db.execute(query).one()
    settings = request.app.state.settings
    if count >= settings.max_candidate_files or size + len(clean) > settings.max_candidate_storage_mb * MIB:
        raise APIError(409, "storage_limit", "Your document storage limit has been reached. Contact the recruitment team.")
    stored = StoredFile(user_id=auth.user.id, kind=kind, filename=filename, mime_type=mime_type, size=len(clean), sha256=hashlib.sha256(clean).hexdigest(), data=clean)
    db.add(stored)
    db.flush()
    setattr(candidate, f"{kind}_id", stored.id)
    candidate.updated_at = now()
    if replaceable:
        db.execute(delete(StoredFile).where(StoredFile.id == replaceable))
    db.commit()
    return file_json(stored)


@router.delete("/candidate/files/{file_id}")
def remove_file(file_id: str, auth: Auth = Depends(candidate_auth), db: Session = Depends(database)):
    candidate = candidate_for_user(db, auth.user.id, lock=True)
    stored = db.scalar(select(StoredFile).where(StoredFile.id == file_id, StoredFile.user_id == auth.user.id))
    if not stored:
        raise APIError(404, "file_not_found", "The document was not found.")
    if file_referenced(db, stored.id):
        raise APIError(409, "file_in_use", "This file is part of an existing application and cannot be removed separately.")
    for kind in ("resume", "photo"):
        if getattr(candidate, f"{kind}_id") == stored.id:
            setattr(candidate, f"{kind}_id", None)
    candidate.updated_at = now()
    db.delete(stored)
    db.commit()
    return {"ok": True}


@router.get("/files/{file_id}")
def download_file(file_id: str, auth: Auth = Depends(authenticated), db: Session = Depends(database)):
    stored = db.get(StoredFile, file_id)
    if not stored or (auth.user.role != "admin" and stored.user_id != auth.user.id):
        raise APIError(404, "file_not_found", "The document was not found.")
    disposition = "attachment" if stored.kind == "resume" else "inline"
    fallback = "resume.pdf" if stored.mime_type == "application/pdf" else ("resume.docx" if stored.kind == "resume" else "profile.jpg")
    return Response(stored.data, media_type=stored.mime_type, headers={
        "Content-Disposition": f"{disposition}; filename=\"{fallback}\"; filename*=UTF-8''{quote(stored.filename, safe='')}",
        "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow"})


@router.get("/admin/candidates")
def candidates(q: str = Query("", max_length=200), page: int = Query(1, ge=1, le=100000), page_size: int = Query(20, ge=1, le=50),
               auth: Auth = Depends(administrator), db: Session = Depends(database)):
    query = select(Candidate).join(User, User.id == Candidate.user_id).where(User.role == "candidate")
    if q:
        match = like_pattern(q)
        query = query.where(or_(*(column.ilike(match, escape="\\") for column in (User.name, User.email, Candidate.phone, Candidate.city, Candidate.headline, Candidate.skills))))
    return page_json(db, query.order_by(Candidate.created_at.desc(), Candidate.id), page, page_size, lambda candidate: profile_json(db, candidate, admin=True))


@router.get("/admin/candidates/{candidate_id}")
def candidate_detail(candidate_id: str, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    candidate = candidate_by_id(db, candidate_id)
    data = profile_json(db, candidate, admin=True)
    data["applications"] = [application_json(db, row, admin=True) for row in db.scalars(select(Application).where(Application.candidate_id == candidate.id).order_by(Application.created_at.desc()))]
    return data


@router.post("/admin/candidates", status_code=201)
def add_candidate(payload: schemas.CandidateCreate, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    email = normalize_email(payload.email)
    if db.scalar(select(User.id).where(User.email == email)):
        raise APIError(409, "email_in_use", "This email is already registered.")
    user = User(name=payload.name, email=email, password_hash=PASSWORDS.hash(payload.password), role="candidate", preferred_language=payload.preferred_language, consent_version="admin-created")
    db.add(user)
    db.flush()
    candidate = Candidate(user_id=user.id, **payload.model_dump(include={"phone", "city", "headline", "experience", "skills"}))
    db.add(candidate)
    db.flush()
    db.add(AuditEvent(action="candidate.created", entity_type="candidate", entity_id=candidate.id, actor_name=auth.user.name))
    db.commit()
    return profile_json(db, candidate, admin=True)


@router.patch("/admin/candidates/{candidate_id}")
def edit_candidate(candidate_id: str, payload: schemas.CandidatePatch, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    candidate = candidate_by_id(db, candidate_id, lock=True)
    update_profile(db, candidate, payload.model_dump(exclude_unset=True))
    db.add(AuditEvent(action="candidate.updated", entity_type="candidate", entity_id=candidate.id, actor_name=auth.user.name))
    db.commit()
    return profile_json(db, candidate, admin=True)


@router.delete("/admin/candidates/{candidate_id}")
def remove_candidate(candidate_id: str, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    candidate = candidate_by_id(db, candidate_id, lock=True)
    user_id = candidate.user_id
    db.execute(delete(Application).where(Application.candidate_id == candidate.id))
    db.execute(delete(StoredFile).where(StoredFile.user_id == user_id))
    db.execute(delete(AuthSession).where(AuthSession.user_id == user_id))
    db.delete(candidate)
    db.flush()
    db.execute(delete(User).where(User.id == user_id))
    db.add(AuditEvent(action="candidate.removed", entity_type="candidate", entity_id=candidate_id, actor_name=auth.user.name))
    db.commit()
    return {"ok": True}
