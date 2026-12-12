"""Application settings, read from environment variables (or backend/.env)."""
import logging
import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

log = logging.getLogger("akber")


def _bool(name: str, default: bool) -> bool:
    return os.getenv(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


class Settings:
    def __init__(self) -> None:
        self.mongo_url = os.getenv("MONGO_URL", "mongodb://localhost:27017")
        self.db_name = os.getenv("DB_NAME", "akber_impex")

        self.jwt_secret = os.getenv("JWT_SECRET", "").strip()
        if not self.jwt_secret or self.jwt_secret == "replace-with-a-long-random-string":
            # Never run with a known secret: fall back to a random one. Logins
            # then stop working after a restart, so set JWT_SECRET in production.
            self.jwt_secret = secrets.token_urlsafe(48)
            log.warning("JWT_SECRET is not set - using a temporary random secret.")
        self.jwt_hours = int(os.getenv("JWT_EXPIRE_HOURS", "72"))

        self.admin_email = os.getenv("ADMIN_EMAIL", "admin@akberimpex.ru").strip().lower()
        self.registration_enabled = _bool("REGISTRATION_ENABLED", True)
        self.admin_password = os.getenv("ADMIN_PASSWORD", "").strip()

        self.cors_origins = [
            o.strip().rstrip("/")
            for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
            if o.strip()
        ]
        # The public address of the website, used in canonical links, the sitemap
        # and link previews. No slash at the end.
        self.site_url = os.getenv("SITE_URL", "https://akberimpex.ru").strip().rstrip("/")
        self.seed_demo = _bool("SEED_DEMO_DATA", True)
        # Loads the client's product list once into an empty catalogue.
        self.seed_products = _bool("SEED_PRODUCTS", True)
        self.max_resume_bytes = int(float(os.getenv("MAX_RESUME_MB", "5")) * 1024 * 1024)
        self.max_photo_bytes = int(float(os.getenv("MAX_PHOTO_MB", "5")) * 1024 * 1024)

        # If the React build exists next to the backend, the API also serves it,
        # so the whole site can run as a single service.
        self.frontend_dist = Path(
            os.getenv("FRONTEND_DIST", str(BASE_DIR.parent / "frontend" / "dist"))
        )


settings = Settings()
