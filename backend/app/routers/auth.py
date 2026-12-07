"""Registration and login for candidates, login for the admin."""
from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError

from ..config import settings
from ..db import get_db, now, valid_email
from ..schemas import LoginIn, PasswordIn, RegisterIn
from ..security import create_token, current_user, hash_password, public_user, verify_user_password
from ..seed import new_candidate

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register")
def register(body: RegisterIn):
    if not settings.registration_enabled:
        raise HTTPException(status_code=403, detail="registration_closed")
    db = get_db()
    email = body.email.strip().lower()
    if not valid_email(email):
        raise HTTPException(status_code=400, detail="invalid_email")
    if not body.consent:
        raise HTTPException(status_code=400, detail="consent_required")
    if db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="email_taken")

    # A new account always gets its own profile. It is deliberately not linked
    # to an earlier profile with the same email, because the address has not
    # been verified yet.
    candidate = new_candidate(
        full_name=body.name.strip(),
        email=email,
        phone=body.phone.strip(),
        source="account",
    )
    candidate_id = db.candidates.insert_one(candidate).inserted_id
    user = {
        "email": email,
        "password_hash": hash_password(body.password),
        "role": "candidate",
        "name": body.name.strip(),
        "candidate_id": str(candidate_id),
        "created_at": now(),
    }
    try:
        user["_id"] = db.users.insert_one(user).inserted_id
    except DuplicateKeyError:
        db.candidates.delete_one({"_id": candidate_id})
        raise HTTPException(status_code=409, detail="email_taken")
    db.candidates.update_one({"_id": candidate_id}, {"$set": {"user_id": str(user["_id"])}})
    return {"token": create_token(user), "user": public_user(user)}


@router.post("/login")
def login(body: LoginIn):
    user = get_db().users.find_one({"email": body.email.strip().lower()})
    if not user or not verify_user_password(body.password, user):
        raise HTTPException(status_code=401, detail="invalid_credentials")
    return {"token": create_token(user), "user": public_user(user)}


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return public_user(user)


@router.post("/change-password")
def change_password(body: PasswordIn, user: dict = Depends(current_user)):
    if not verify_user_password(body.current_password, user):
        raise HTTPException(status_code=400, detail="wrong_password")
    get_db().users.update_one(
        {"_id": user["_id"]}, {"$set": {"password_hash": hash_password(body.new_password)}}
    )
    return {"ok": True}
