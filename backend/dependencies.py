from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Candidate, User
from .security import APIError, Auth, find_auth, require_csrf


def database(request: Request):
    with request.app.state.session_factory() as db:
        yield db


def authenticated(request: Request, db: Session = Depends(database)):
    auth = find_auth(request, db, request.app.state.settings)
    if auth is None:
        raise APIError(401, "authentication_required", "Please sign in to continue.")
    if request.method in {"POST", "PATCH", "PUT", "DELETE"}:
        require_csrf(request, auth)
    return auth


def administrator(auth: Auth = Depends(authenticated)):
    if auth.user.role != "admin":
        raise APIError(403, "forbidden", "Administrator access is required.")
    return auth


def candidate_auth(auth: Auth = Depends(authenticated)):
    if auth.user.role != "candidate":
        raise APIError(403, "candidate_required", "Use a candidate account for this action.")
    return auth


def candidate_for_user(db, user_id, lock=False):
    query = select(Candidate).where(Candidate.user_id == user_id)
    if lock:
        query = query.with_for_update()
    candidate = db.scalar(query)
    if not candidate:
        raise APIError(404, "candidate_not_found", "Candidate profile was not found.")
    return candidate


def candidate_by_id(db, candidate_id, lock=False):
    query = select(Candidate).join(User, User.id == Candidate.user_id).where(Candidate.id == candidate_id, User.role == "candidate")
    if lock:
        query = query.with_for_update()
    candidate = db.scalar(query)
    if not candidate:
        raise APIError(404, "candidate_not_found", "Candidate profile was not found.")
    return candidate
