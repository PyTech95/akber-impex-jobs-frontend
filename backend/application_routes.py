from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from . import schemas
from .dependencies import administrator, candidate_auth, candidate_for_user, database
from .job_routes import like_pattern, visible_jobs
from .models import Application, AuditEvent, Candidate, Job, StoredFile, User, now
from .security import APIError, Auth, rate_limit
from .serializers import application_json, page_json

router = APIRouter(prefix="/api")
APPLICATION_STATUSES = ["new", "reviewing", "shortlisted", "interview", "offered", "hired", "rejected", "withdrawn"]


@router.post("/candidate/applications", status_code=201)
def apply(payload: schemas.Apply, request: Request, auth: Auth = Depends(candidate_auth), db: Session = Depends(database)):
    rate_limit(request.app, request, "applications", 30, 60 * 60, auth.user.id)
    candidate = candidate_for_user(db, auth.user.id, lock=True)
    job = db.scalar(visible_jobs().where(Job.id == payload.job_id))
    if not job:
        raise APIError(404, "job_not_found", "This vacancy is no longer available.")
    if db.scalar(select(Application.id).where(Application.candidate_id == candidate.id, Application.job_id == job.id)):
        raise APIError(409, "already_applied", "You have already applied for this vacancy.")
    resume = db.get(StoredFile, candidate.resume_id) if candidate.resume_id else None
    if not resume or resume.kind != "resume" or resume.user_id != auth.user.id:
        raise APIError(422, "resume_required", "Upload your résumé before applying.")
    application = Application(candidate_id=candidate.id, job_id=job.id, job_title_ru=job.title_ru, job_title_en=job.title_en,
                              job_city=job.city, message=payload.message, resume_id=resume.id, photo_id=candidate.photo_id)
    db.add(application)
    db.commit()
    return application_json(db, application)


@router.get("/candidate/applications")
def applications(page: int = Query(1, ge=1, le=100000), page_size: int = Query(20, ge=1, le=50),
                 auth: Auth = Depends(candidate_auth), db: Session = Depends(database)):
    candidate = candidate_for_user(db, auth.user.id)
    query = select(Application).where(Application.candidate_id == candidate.id).order_by(Application.created_at.desc(), Application.id)
    return page_json(db, query, page, page_size, lambda item: application_json(db, item))


@router.patch("/candidate/applications/{application_id}/withdraw")
def withdraw(application_id: str, auth: Auth = Depends(candidate_auth), db: Session = Depends(database)):
    candidate = candidate_for_user(db, auth.user.id)
    application = db.scalar(select(Application).where(Application.id == application_id, Application.candidate_id == candidate.id).with_for_update())
    if not application:
        raise APIError(404, "application_not_found", "The application was not found.")
    application.status, application.updated_at = "withdrawn", now()
    db.commit()
    return application_json(db, application)


@router.get("/admin/applications")
def all_applications(q: str = Query("", max_length=200), status: str = Query("", max_length=20), job_id: str = Query("", max_length=36),
                     page: int = Query(1, ge=1, le=100000), page_size: int = Query(20, ge=1, le=50),
                     auth: Auth = Depends(administrator), db: Session = Depends(database)):
    query = select(Application).join(Candidate, Candidate.id == Application.candidate_id).join(User, User.id == Candidate.user_id)
    if q:
        match = like_pattern(q)
        query = query.where(or_(*(column.ilike(match, escape="\\") for column in (User.name, User.email, Application.job_title_ru, Application.job_title_en, Application.job_city))))
    if status:
        query = query.where(Application.status == status)
    if job_id:
        query = query.where(Application.job_id == job_id)
    return page_json(db, query.order_by(Application.created_at.desc(), Application.id), page, page_size, lambda item: application_json(db, item, admin=True))


def find_application(db, application_id, lock=False):
    query = select(Application).where(Application.id == application_id)
    if lock:
        query = query.with_for_update()
    application = db.scalar(query)
    if not application:
        raise APIError(404, "application_not_found", "The application was not found.")
    return application


@router.get("/admin/applications/{application_id}")
def application_detail(application_id: str, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    return application_json(db, find_application(db, application_id), admin=True)


@router.patch("/admin/applications/{application_id}")
def review_application(application_id: str, payload: schemas.ApplicationPatch, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    application = find_application(db, application_id, lock=True)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(application, key, value)
    application.updated_at = now()
    db.add(AuditEvent(action="application.reviewed", entity_type="application", entity_id=application.id, actor_name=auth.user.name))
    db.commit()
    return application_json(db, application, admin=True)
