from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from threading import BoundedSemaphore
import time

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Request, Response
from sqlalchemy import delete, select

from .models import AuthSession, RateBucket, User, now

class APIError(Exception):
    def __init__(self, status, code, message, fields=None, headers=None):
        self.status, self.code, self.message = status, code, message
        self.fields, self.headers = fields, headers


# Argon2 retains its 64 MiB cost. Admit at most two expensive operations across
# all auth routes/facades in this process, rather than filling the thread pool
# with memory-heavy work on a small production instance.
_PASSWORD_SLOTS = BoundedSemaphore(2)


class PasswordService:
    def __init__(self, hasher):
        self._hasher = hasher

    def _run(self, operation, *args, **kwargs):
        if not _PASSWORD_SLOTS.acquire(blocking=False):
            raise APIError(503, "server_busy", "The service is busy. Please try again in a few seconds.", headers={"Retry-After": "3"})
        try:
            return operation(*args, **kwargs)
        finally:
            _PASSWORD_SLOTS.release()

    def hash(self, password, **kwargs):
        return self._run(self._hasher.hash, password, **kwargs)

    def verify(self, password_hash, password):
        return self._run(self._hasher.verify, password_hash, password)

    def check_needs_rehash(self, password_hash):
        # Parameter inspection does not run Argon2 or allocate its working memory.
        return self._hasher.check_needs_rehash(password_hash)


PASSWORDS = PasswordService(PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2))
DUMMY_HASH = PASSWORDS.hash("not-a-real-account-" + secrets.token_hex(20))


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def aware(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def verify_password(password, password_hash):
    try:
        return PASSWORDS.verify(password_hash, password)
    except (InvalidHashError, VerificationError, VerifyMismatchError):
        return False


def normalize_email(email):
    return str(email).strip().casefold()


@dataclass
class Auth:
    user: User
    session: AuthSession


def find_auth(request, db, settings):
    token = request.cookies.get(settings.session_cookie_name, "")
    if not token or len(token) > 200:
        return None
    session = db.get(AuthSession, digest(token))
    if not session or aware(session.expires_at) <= now():
        return None
    user = db.get(User, session.user_id)
    if not user or not user.active:
        return None
    return Auth(user, session)


def require_csrf(request, auth):
    supplied = request.headers.get("x-csrf-token", "")
    if not supplied or not hmac.compare_digest(supplied.encode("utf-8"), auth.session.csrf_token.encode("utf-8")):
        raise APIError(403, "csrf_failed", "Refresh the page and try again.")


def create_session(request, response, db, user, settings):
    old_token = request.cookies.get(settings.session_cookie_name)
    if old_token:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == digest(old_token)))
    token = secrets.token_urlsafe(48)
    hours = 8 if user.role == "admin" else 24 * 7
    session = AuthSession(token_hash=digest(token), user_id=user.id, csrf_token=secrets.token_urlsafe(32), expires_at=now() + timedelta(hours=hours))
    db.add(session)
    db.execute(delete(AuthSession).where(AuthSession.expires_at < now()))
    response.set_cookie(settings.session_cookie_name, token, max_age=hours * 3600, secure=settings.secure_cookies, httponly=True, samesite="lax", path="/")
    return session


def rate_limit(app, request, action, limit, seconds, identifier=""):
    settings = app.state.settings
    if not settings.rate_limit_enabled:
        return
    # By default use the ASGI peer; only a controlled reverse proxy may supply this header.
    client = request.client.host if request.client else "unknown"
    if settings.trust_proxy_headers:
        client = request.headers.get("x-forwarded-for", client).split(",")[-1].strip()
    window = int(time.time()) // seconds
    key = f"{action}:{window}:" + digest(identifier or client)
    expires = datetime.fromtimestamp((window + 1) * seconds, tz=timezone.utc)
    factory = app.state.session_factory
    with factory.begin() as db:
        dialect = db.bind.dialect.name
        if dialect == "postgresql":
            from sqlalchemy.dialects.postgresql import insert
        else:
            from sqlalchemy.dialects.sqlite import insert
        statement = insert(RateBucket).values(key=key, count=1, expires_at=expires)
        statement = statement.on_conflict_do_update(index_elements=[RateBucket.key], set_={"count": RateBucket.count + 1}).returning(RateBucket.count)
        count = db.scalar(statement)
        db.execute(delete(RateBucket).where(RateBucket.expires_at < now() - timedelta(days=1)))
    if count > limit:
        retry = max(1, int(expires.timestamp() - time.time()))
        raise APIError(429, "rate_limited", "Too many attempts. Please try again later.", headers={"Retry-After": str(retry)})
