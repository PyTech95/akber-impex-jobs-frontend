import hmac

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from . import schemas
from .dependencies import authenticated, database
from .models import AuditEvent, AuthSession, Candidate, Setting, User
from .security import APIError, Auth, DUMMY_HASH, PASSWORDS, create_session, find_auth, normalize_email, rate_limit, verify_password
from .serializers import company_json, user_json

router = APIRouter(prefix="/api")


def session_json(user, session):
    return {"user": user_json(user), "csrf_token": session.csrf_token}


@router.get("/config")
def config(request: Request, db: Session = Depends(database)):
    settings = request.app.state.settings
    admins = db.scalar(select(func.count()).select_from(User).where(User.role == "admin"))
    return {"company": company_json(db), "setup_required": admins == 0 and bool(settings.admin_bootstrap_token),
            "email_enabled": False, "registration_enabled": settings.registration_enabled,
            "application_uploads": {"resume_max_mb": 8, "photo_max_mb": 2}}


@router.get("/auth/session")
def session(request: Request, db: Session = Depends(database)):
    auth = find_auth(request, db, request.app.state.settings)
    return session_json(auth.user, auth.session) if auth else {"user": None, "csrf_token": None}


@router.post("/setup", status_code=201)
def setup(payload: schemas.Setup, request: Request, response: Response, db: Session = Depends(database)):
    settings = request.app.state.settings
    rate_limit(request.app, request, "setup", 5, 15 * 60)
    if not settings.admin_bootstrap_token:
        raise APIError(403, "setup_disabled", "Administrator setup is not enabled.")
    if db.scalar(select(func.count()).select_from(User).where(User.role == "admin")):
        raise APIError(409, "setup_complete", "Administrator setup has already been completed.")
    if not hmac.compare_digest(payload.token.encode("utf-8"), settings.admin_bootstrap_token.encode("utf-8")):
        raise APIError(403, "invalid_setup_token", "The setup token is invalid.")
    claimed = db.execute(update(Setting).where(Setting.key == "bootstrap_lock", Setting.value == "").values(value="claimed"))
    if claimed.rowcount != 1:
        raise APIError(409, "setup_complete", "Administrator setup has already been completed.")
    email = normalize_email(payload.email)
    if db.scalar(select(User.id).where(User.email == email)):
        raise APIError(409, "email_in_use", "This email is already registered.")
    user = User(name=payload.name, email=email, password_hash=PASSWORDS.hash(payload.password), role="admin", preferred_language="ru", consent_version="admin-setup")
    db.add(user)
    db.flush()
    session = create_session(request, response, db, user, settings)
    db.add(AuditEvent(action="admin.setup", entity_type="admin", entity_id=user.id, actor_name=user.name))
    db.commit()
    return session_json(user, session)


@router.post("/auth/register", status_code=201)
def register(payload: schemas.Register, request: Request, response: Response, db: Session = Depends(database)):
    settings = request.app.state.settings
    rate_limit(request.app, request, "register", 8, 60 * 60)
    if not settings.registration_enabled:
        raise APIError(403, "registration_disabled", "Candidate registration is currently unavailable.")
    email = normalize_email(payload.email)
    if db.scalar(select(User.id).where(User.email == email)):
        raise APIError(409, "email_in_use", "This email is already registered. Please sign in.")
    user = User(name=payload.name, email=email, password_hash=PASSWORDS.hash(payload.password), role="candidate", preferred_language=payload.preferred_language)
    db.add(user)
    db.flush()
    db.add(Candidate(user_id=user.id))
    session = create_session(request, response, db, user, settings)
    db.commit()
    return session_json(user, session)


@router.post("/auth/login")
def login(payload: schemas.Login, request: Request, response: Response, db: Session = Depends(database)):
    email = normalize_email(payload.email)
    rate_limit(request.app, request, "login-ip", 50, 15 * 60)
    rate_limit(request.app, request, "login-email", 10, 15 * 60, email)
    user = db.scalar(select(User).where(User.email == email))
    valid = verify_password(payload.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid or not user.active:
        raise APIError(401, "invalid_credentials", "The email or password is incorrect.")
    if PASSWORDS.check_needs_rehash(user.password_hash):
        user.password_hash = PASSWORDS.hash(payload.password)
    session = create_session(request, response, db, user, request.app.state.settings)
    if user.role == "admin":
        db.add(AuditEvent(action="admin.login", entity_type="admin", entity_id=user.id, actor_name=user.name))
    db.commit()
    return session_json(user, session)


@router.post("/auth/logout")
def logout(request: Request, response: Response, auth: Auth = Depends(authenticated), db: Session = Depends(database)):
    db.delete(auth.session)
    db.commit()
    response.delete_cookie(request.app.state.settings.session_cookie_name, path="/", secure=request.app.state.settings.secure_cookies, httponly=True, samesite="lax")
    return {"ok": True}


@router.post("/auth/change-password")
def change_password(payload: schemas.ChangePassword, request: Request, auth: Auth = Depends(authenticated), db: Session = Depends(database)):
    rate_limit(request.app, request, "password", 6, 15 * 60, auth.user.id)
    if not verify_password(payload.current_password, auth.user.password_hash):
        raise APIError(401, "invalid_credentials", "The current password is incorrect.")
    auth.user.password_hash = PASSWORDS.hash(payload.new_password)
    db.execute(delete(AuthSession).where(AuthSession.user_id == auth.user.id, AuthSession.token_hash != auth.session.token_hash))
    if auth.user.role == "admin":
        db.add(AuditEvent(action="admin.password_changed", entity_type="admin", entity_id=auth.user.id, actor_name=auth.user.name))
    db.commit()
    return {"ok": True}
