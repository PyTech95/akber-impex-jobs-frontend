"""Environment-only runtime configuration. Never put production secrets in source."""
from dataclasses import dataclass, field
import os
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent


@dataclass
class Settings:
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", "sqlite:///./var/akber-development.db"))
    app_env: str = field(default_factory=lambda: os.getenv("APP_ENV", "development"))
    public_base_url: str = field(default_factory=lambda: os.getenv("PUBLIC_BASE_URL") or os.getenv("RENDER_EXTERNAL_URL", ""))
    admin_bootstrap_token: str = field(default_factory=lambda: os.getenv("ADMIN_BOOTSTRAP_TOKEN", ""))
    registration_enabled: bool = field(default_factory=lambda: os.getenv("REGISTRATION_ENABLED", "true").lower() == "true")
    secure_cookies: bool | None = None
    session_cookie_name: str = "akber_session"
    static_dir: Path = field(default_factory=lambda: ROOT / "dist")
    rate_limit_enabled: bool = field(default_factory=lambda: os.getenv("RATE_LIMIT_ENABLED", "true").lower() != "false")
    trust_proxy_headers: bool = field(default_factory=lambda: os.getenv("TRUST_PROXY_HEADERS", "false").lower() == "true")
    max_candidate_storage_mb: int = 64
    max_candidate_files: int = 20

    def __post_init__(self):
        self.static_dir = Path(self.static_dir)
        self.public_base_url = self.public_base_url.rstrip("/")
        if self.database_url.startswith("postgres://"):
            self.database_url = self.database_url.replace("postgres://", "postgresql+psycopg://", 1)
        elif self.database_url.startswith("postgresql://"):
            self.database_url = self.database_url.replace("postgresql://", "postgresql+psycopg://", 1)
        if self.secure_cookies is None:
            self.secure_cookies = self.app_env == "production"
        if self.app_env == "production":
            if not self.database_url.startswith("postgresql"):
                raise RuntimeError("Production requires PostgreSQL DATABASE_URL; SQLite is for development/tests only.")
            origin = urlsplit(self.public_base_url)
            if origin.scheme != "https" or not origin.hostname or origin.path or origin.query or origin.fragment or origin.username or origin.password:
                raise RuntimeError("Production requires PUBLIC_BASE_URL as the HTTPS site origin.")
            if not self.secure_cookies:
                raise RuntimeError("Production requires secure cookies.")
            if self.admin_bootstrap_token and len(self.admin_bootstrap_token) < 32:
                raise RuntimeError("ADMIN_BOOTSTRAP_TOKEN must contain at least 32 characters.")
            if not self.rate_limit_enabled:
                raise RuntimeError("Rate limiting cannot be disabled in production.")
