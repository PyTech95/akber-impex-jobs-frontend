from argon2 import PasswordHasher

from app.security import hash_password, verify_user_password


def test_legacy_admin_password_is_preserved_in_full():
    previous = "А" * 36 + "X"
    encoded = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2).hash(previous)
    imported = {"role": "admin", "legacy_pg_admin_id": "test-id", "password_hash": encoded}
    assert verify_user_password(previous, imported)
    assert not verify_user_password("А" * 36 + "Y", imported)
    assert not verify_user_password(previous, {**imported, "role": "candidate"})
    assert not verify_user_password(previous, {"role": "admin", "password_hash": encoded})
    assert verify_user_password("current-password", {**imported, "password_hash": hash_password("current-password")})
