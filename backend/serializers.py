"""Explicit response shapes keep private notes and binary uploads out of public JSON."""
from sqlalchemy import func, select

from .db import DEFAULT_COMPANY
from .models import Application, Candidate, Setting, StoredFile, User
from .security import aware


def iso(value):
    return aware(value).isoformat().replace("+00:00", "Z") if value else None


def user_json(user):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role,
            "preferred_language": user.preferred_language, "active": user.active,
            "created_at": iso(user.created_at)}


def file_json(file):
    if not file:
        return None
    return {"id": file.id, "kind": file.kind, "filename": file.filename,
            "mime_type": file.mime_type, "size": file.size, "url": f"/api/files/{file.id}"}


def profile_json(db, candidate, admin=False):
    user = db.get(User, candidate.user_id)
    data = {"id": candidate.id, "user_id": user.id, "name": user.name, "email": user.email,
            "preferred_language": user.preferred_language,
            **{key: getattr(candidate, key) for key in ("phone", "city", "headline", "experience", "skills")},
            "resume": file_json(db.get(StoredFile, candidate.resume_id)) if candidate.resume_id else None,
            "photo": file_json(db.get(StoredFile, candidate.photo_id)) if candidate.photo_id else None,
            "created_at": iso(candidate.created_at), "updated_at": iso(candidate.updated_at)}
    if admin:
        data.update(admin_notes=candidate.admin_notes, active=user.active)
    return data


def job_json(db, job, admin=False):
    keys = ("id", "slug", "title_ru", "title_en", "description_ru", "description_en", "requirements_ru", "requirements_en",
            "city", "city_slug", "country_code", "category", "employment_type", "remote_mode", "currency", "status")
    data = {key: getattr(job, key) for key in keys}
    data.update(salary_min=float(job.salary_min) if job.salary_min is not None else None,
                salary_max=float(job.salary_max) if job.salary_max is not None else None,
                valid_until=iso(job.valid_until), created_at=iso(job.created_at), updated_at=iso(job.updated_at))
    if admin:
        data["applications_count"] = db.scalar(select(func.count()).select_from(Application).where(Application.job_id == job.id)) or 0
    return data


def application_json(db, application, admin=False):
    keys = ("id", "candidate_id", "job_id", "job_title_ru", "job_title_en", "job_city", "status", "message")
    data = {key: getattr(application, key) for key in keys}
    data.update(resume=file_json(db.get(StoredFile, application.resume_id)),
                photo=file_json(db.get(StoredFile, application.photo_id)) if application.photo_id else None,
                created_at=iso(application.created_at), updated_at=iso(application.updated_at))
    if admin:
        candidate = db.get(Candidate, application.candidate_id)
        data.update(admin_notes=application.admin_notes, candidate=profile_json(db, candidate, admin=True))
    return data


def enquiry_json(enquiry):
    keys = ("id", "type", "name", "company", "email", "phone", "role", "city", "message", "status", "admin_notes")
    return {**{key: getattr(enquiry, key) for key in keys}, "created_at": iso(enquiry.created_at)}


def company_json(db):
    stored = {row.key: row.value for row in db.scalars(select(Setting).where(Setting.key.in_(DEFAULT_COMPANY)))}
    return {key: stored.get(key, value) for key, value in DEFAULT_COMPANY.items()}


def page_json(db, query, page, page_size, serializer):
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery())) or 0
    rows = db.scalars(query.offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": [serializer(row) for row in rows], "total": total, "page": page, "page_size": page_size}
