from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import schemas
from .application_routes import APPLICATION_STATUSES
from .dependencies import administrator, database
from .job_routes import like_pattern, visible_jobs
from .models import Application, AuditEvent, Candidate, Enquiry, Job, Setting
from .security import APIError, Auth, find_auth, normalize_email, rate_limit, require_csrf
from .serializers import application_json, company_json, enquiry_json, iso, page_json

router = APIRouter(prefix="/api")


@router.post("/enquiries", status_code=201)
def enquire(payload: schemas.EnquiryCreate, request: Request, db: Session = Depends(database)):
    rate_limit(request.app, request, "enquiry", 5, 60 * 60)
    auth = find_auth(request, db, request.app.state.settings)
    if auth:
        require_csrf(request, auth)
    if payload.website:
        raise APIError(422, "invalid_request", "The enquiry could not be accepted.")
    values = payload.model_dump(exclude={"consent", "website"})
    values["email"] = normalize_email(payload.email)
    enquiry = Enquiry(**values)
    db.add(enquiry)
    db.commit()
    return {"id": enquiry.id, "created_at": iso(enquiry.created_at)}


@router.get("/admin/enquiries")
def enquiries(q: str = Query("", max_length=200), status: str = Query("", max_length=20), type: str = Query("", max_length=20),
              page: int = Query(1, ge=1, le=100000), page_size: int = Query(20, ge=1, le=50),
              auth: Auth = Depends(administrator), db: Session = Depends(database)):
    query = select(Enquiry)
    if q:
        match = like_pattern(q)
        query = query.where(or_(*(column.ilike(match, escape="\\") for column in (Enquiry.name, Enquiry.company, Enquiry.email, Enquiry.role, Enquiry.city))))
    if status:
        query = query.where(Enquiry.status == status)
    if type:
        query = query.where(Enquiry.type == type)
    return page_json(db, query.order_by(Enquiry.created_at.desc(), Enquiry.id), page, page_size, enquiry_json)


def find_enquiry(db, enquiry_id):
    enquiry = db.get(Enquiry, enquiry_id)
    if not enquiry:
        raise APIError(404, "enquiry_not_found", "The enquiry was not found.")
    return enquiry


@router.patch("/admin/enquiries/{enquiry_id}")
def update_enquiry(enquiry_id: str, payload: schemas.EnquiryPatch, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    enquiry = find_enquiry(db, enquiry_id)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(enquiry, key, value)
    db.add(AuditEvent(action="enquiry.updated", entity_type="enquiry", entity_id=enquiry.id, actor_name=auth.user.name))
    db.commit()
    return enquiry_json(enquiry)


@router.delete("/admin/enquiries/{enquiry_id}")
def delete_enquiry(enquiry_id: str, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    enquiry = find_enquiry(db, enquiry_id)
    db.delete(enquiry)
    db.add(AuditEvent(action="enquiry.removed", entity_type="enquiry", entity_id=enquiry_id, actor_name=auth.user.name))
    db.commit()
    return {"ok": True}


@router.get("/admin/overview")
def overview(auth: Auth = Depends(administrator), db: Session = Depends(database)):
    count = lambda model: db.scalar(select(func.count()).select_from(model)) or 0
    grouped = dict(db.execute(select(Application.status, func.count()).group_by(Application.status)).all())
    recent = db.scalars(select(Application).order_by(Application.created_at.desc(), Application.id).limit(6)).all()
    return {"jobs_total": db.scalar(select(func.count()).select_from(Job).where(Job.deleted_at.is_(None))) or 0,
            "jobs_published": db.scalar(select(func.count()).select_from(visible_jobs().subquery())) or 0,
            "candidates_total": count(Candidate), "applications_total": count(Application),
            "enquiries_new": db.scalar(select(func.count()).select_from(Enquiry).where(Enquiry.status == "new")) or 0,
            "applications_by_status": {key: grouped.get(key, 0) for key in APPLICATION_STATUSES},
            "recent_applications": [application_json(db, item, admin=True) for item in recent]}


@router.get("/admin/settings")
def settings(auth: Auth = Depends(administrator), db: Session = Depends(database)):
    return company_json(db)


@router.patch("/admin/settings")
def update_settings(payload: schemas.SettingsPatch, auth: Auth = Depends(administrator), db: Session = Depends(database)):
    for key, value in payload.model_dump(exclude_unset=True).items():
        row = db.get(Setting, key)
        if row:
            row.value = value
        else:
            db.add(Setting(key=key, value=value))
    db.add(AuditEvent(action="settings.updated", entity_type="company", entity_id="company", actor_name=auth.user.name))
    db.commit()
    return company_json(db)


@router.get("/admin/audit")
def audit(page: int = Query(1, ge=1, le=100000), page_size: int = Query(20, ge=1, le=50),
          auth: Auth = Depends(administrator), db: Session = Depends(database)):
    def render(row):
        return {"id": row.id, "action": row.action, "entity_type": row.entity_type, "entity_id": row.entity_id, "actor_name": row.actor_name, "created_at": iso(row.created_at)}
    return page_json(db, select(AuditEvent).order_by(AuditEvent.created_at.desc(), AuditEvent.id), page, page_size, render)
