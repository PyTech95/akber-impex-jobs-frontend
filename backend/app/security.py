"""Password hashing, login tokens and role checks."""
from datetime import timedelta
from typing import Optional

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
