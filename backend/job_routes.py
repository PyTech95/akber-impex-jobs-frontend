import re
import unicodedata

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import schemas
from .dependencies import administrator, database
from .models import AuditEvent, Job, new_id, now
from .security import APIError, Auth
from .serializers import job_json, page_json

router = APIRouter(prefix="/api")
EMPLOYMENT_TYPES = ["full_time", "part_time", "contract", "temporary"]
REMOTE_MODES = ["onsite", "hybrid", "remote"]


def slugify(value):
    russian = str.maketrans(dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюя", ["a", "b", "v", "g", "d", "e", "yo", "zh", "z", "i", "y", "k", "l", "m", "n", "o", "p", "r", "s", "t", "u", "f", "kh", "ts", "ch", "sh", "sch", "", "y", "", "e", "yu", "ya"])))
    text = unicodedata.normalize("NFKD", value.casefold().translate(russian))
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:120] or "location"


def visible_jobs():
    return select(Job).where(Job.deleted_at.is_(None), Job.status == "published", or_(Job.valid_until.is_(None), Job.valid_until >= now()))


def like_pattern(value):
    return "%" + value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def filter_jobs(query, q="", city="", category="", employment_type="", remote_mode=""):
    if q:
        match = like_pattern(q)
        query = query.where(or_(*(getattr(Job, column).ilike(match, escape="\\") for column in ("title_ru", "title_en", "city", "category", "description_ru", "description_en"))))
    if city:
        query = query.where(or_(Job.city == city, Job.city_slug == city))
    if category:
        query = query.where(Job.category == category)
    if employment_type:
        query = query.where(Job.employment_type == employment_type)
    if remote_mode:
        query = query.where(Job.remote_mode == remote_mode)
    return query


def validate_job(job):
    if job.salary_min is not None and job.salary_max is not None and job.salary_min > job.salary_max:
        raise APIError(422, "invalid_salary", "Minimum salary cannot exceed maximum salary.", {"salary_min": "Must not exceed maximum salary."})
    if job.status == "published" and any(not getattr(job, key).strip() for key in ("title_ru", "title_en", "description_ru", "description_en")):
        raise APIError(422, "translation_required", "Both Russian and English titles and descriptions are required to publish.")


def admin_job(db, job_id):
    job = db.scalar(select(Job).where(Job.id == job_id, Job.deleted_at.is_(None)))
    if not job:
        raise APIError(404, "job_not_found", "This vacancy was not found.")
    return job


@router.get("/jobs")
def jobs(q: str = Query("", max_length=200), city: str = Query("", max_length=160), category: str = Query("", max_length=120),
         employment_type: str = Query("", max_length=30), remote_mode: str = Query("", max_length=20),
         page: int = Query(1, ge=1, le=100000), page_size: int = Query(12, ge=1, le=50), db: Session = Depends(database)):
    query = filter_jobs(visible_jobs(), q, city, category, employment_type, remote_mode).order_by(Job.created_at.desc(), Job.id)
    return page_json(db, query, page, page_size, lambda item: job_json(db, item))


@router.get("/jobs/{slug}")
def job_detail(slug: str, db: Session = Depends(database)):
    job = db.scalar(visible_jobs().where(Job.slug == slug))
    if not job:
        raise APIError(404, "job_not_found", "This vacancy is no longer available.")
    return job_json(db, job)


@router.get("/meta")
def metadata(db: Session = Depends(database)):
    subquery = visible_jobs().subquery()
    cities = db.execute(select(subquery.c.city, subquery.c.city_slug, func.count()).group_by(subquery.c.city, subquery.c.city_slug).order_by(subquery.c.city)).all()
    categories = db.scalars(select(subquery.c.category).distinct().order_by(subquery.c.category)).all()
    return {"cities": [{"name": city, "slug": slug, "count": count} for city, slug, count in cities],
            "categories": categories, "employment_types": EMPLOYMENT_TYPES, "remote_modes": REMOTE_MODES}


@router.get("/admin/jobs")
def admin_jobs(q: str = Query("", max_length=200), status: str = Query("", max_length=20),
               city: str = Query("", max_length=160), category: str = Query("", max_length=120),
               employment_type: str = Query("", max_length=30), remote_mode: str = Query("", max_length=20),
               page: int = Query(1, ge=1, le=100000), page_size: int = Query(20, ge=1, le=50),
               auth: Auth = Depends(administrator), db: Session = Depends(database)):
    query = filter_jobs(select(Job).where(Job.deleted_at.is_(None)), q, city, category, employment_type, remote_mode)
    if status:
        query = query.where(Job.status == status)
    return page_json(db, query.order_by(Job.created_at.desc(), Job.id), page, page_size, lambda item: job_json(db, item, admin=True))


@router.post("/admin/jobs", status_code=201)
def create_job(payload: schemas.JobCreate, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    identifier = new_id()
    job = Job(id=identifier, slug=slugify(payload.title_en) + "-" + identifier[:8], city_slug=slugify(payload.city), **payload.model_dump())
    validate_job(job)
    db.add(job)
    db.add(AuditEvent(action="job.created", entity_type="job", entity_id=identifier, actor_name=auth.user.name))
    db.commit()
    return job_json(db, job, admin=True)


@router.patch("/admin/jobs/{job_id}")
def update_job(job_id: str, payload: schemas.JobPatch, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    job = admin_job(db, job_id)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(job, key, value)
    if "city" in payload.model_fields_set:
        job.city_slug = slugify(job.city)
    validate_job(job)
    job.updated_at = now()
    db.add(AuditEvent(action="job.updated", entity_type="job", entity_id=job.id, actor_name=auth.user.name))
    db.commit()
    return job_json(db, job, admin=True)


@router.delete("/admin/jobs/{job_id}")
def remove_job(job_id: str, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    job = admin_job(db, job_id)
    job.deleted_at, job.status, job.updated_at = now(), "closed", now()
    db.add(AuditEvent(action="job.removed", entity_type="job", entity_id=job.id, actor_name=auth.user.name))
    db.commit()
    return {"ok": True}
