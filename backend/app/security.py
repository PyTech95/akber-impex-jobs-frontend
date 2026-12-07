"""Password hashing, login tokens and role checks."""
from datetime import timedelta
from threading import BoundedSemaphore
from typing import Optional

from argon2 import PasswordHasher, extract_parameters
from argon2.exceptions import VerificationError
from argon2.low_level import Type
import bcrypt
import jwt
from bson import ObjectId
from fastapi import Depends, Header, HTTPException

from .config import settings
from .db import get_db, now


def _pw_bytes(password: str) -> bytes:
    # bcrypt only looks at the first 72 bytes
    return password.encode("utf-8")[:72]


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_pw_bytes(password), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(_pw_bytes(password), hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


# The previous recruitment service used Argon2id for its administrator accounts.
# Preserve its full UTF-8 passwords and its bounded memory use on this shared VPS.
_legacy_hasher = PasswordHasher()
_legacy_verifications = BoundedSemaphore(1)


def legacy_admin_hash_supported(encoded: str) -> bool:
    try:
        params = extract_parameters(encoded)
    except (ValueError, TypeError, AttributeError):
        return False
    return (
        params.type == Type.ID and params.version == 19 and params.memory_cost == 65536
        and params.time_cost == 3 and params.parallelism == 2
        and params.salt_len == 16 and params.hash_len == 32
    )


def verify_user_password(password: str, user: dict) -> bool:
    encoded = user.get("password_hash", "")
    if not encoded.startswith("$argon2"):
        return verify_password(password, encoded)
    if user.get("role") != "admin" or not user.get("legacy_pg_admin_id") or not legacy_admin_hash_supported(encoded):
        return False
    if not _legacy_verifications.acquire(blocking=False):
        raise HTTPException(status_code=503, detail="Login temporarily busy", headers={"Retry-After": "3"})
    try:
        return _legacy_hasher.verify(encoded, password.strip())
    except (ValueError, VerificationError):
        return False
    finally:
        _legacy_verifications.release()


def create_token(user: dict) -> str:
    issued = now()
    payload = {
        "sub": str(user["_id"]),
        "role": user["role"],
        "iat": issued,
        "exp": issued + timedelta(hours=settings.jwt_hours),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def public_user(user: dict) -> dict:
    return {
        "id": str(user["_id"]),
        "name": user.get("name", ""),
        "email": user["email"],
        "role": user["role"],
    }


def _user_from_header(authorization: Optional[str]) -> Optional[dict]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
        user_id = ObjectId(payload["sub"])
    except Exception:
        return None
    return get_db().users.find_one({"_id": user_id})


def current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    user = _user_from_header(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


def optional_user(authorization: Optional[str] = Header(default=None)) -> Optional[dict]:
    return _user_from_header(authorization)


def require_admin(user: dict = Depends(current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


def require_candidate(user: dict = Depends(current_user)) -> dict:
    if user.get("role") != "candidate" or not user.get("candidate_id"):
        raise HTTPException(status_code=403, detail="Candidate account required")
    return user
