from pathlib import Path
from sqlalchemy import create_engine, event, inspect, select, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from .models import Base, Setting

SCHEMA_VERSION = "2"
DEFAULT_COMPANY = {"name": "AKBER IMPEX", "city": "Москва, Россия", "contact_email": "", "contact_phone": "", "website_url": "", "privacy_email": ""}


def make_database(settings):
    url = settings.database_url
    kwargs = {"pool_pre_ping": True, "hide_parameters": True}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False, "timeout": 15}
        if ":memory:" in url or url == "sqlite://":
            kwargs["poolclass"] = StaticPool
        else:
            location = url.split("///", 1)[-1]
            Path(location).resolve().parent.mkdir(parents=True, exist_ok=True)
    else:
        kwargs.update(pool_size=5, max_overflow=5, pool_recycle=300)
    engine = create_engine(url, **kwargs)
    if url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def configure_sqlite(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")
            connection.execute("PRAGMA busy_timeout=15000")
            if ":memory:" not in url:
                connection.execute("PRAGMA journal_mode=WAL")
    return engine, sessionmaker(bind=engine, expire_on_commit=False)


def initialize(engine, session_factory):
    """Apply the initial schema and additive v2 country migration; never drop data."""
    inspector = inspect(engine)
    if inspector.has_table("settings"):
        with session_factory() as db:
            version = db.get(Setting, "schema_version")
            if version and version.value not in {"1", SCHEMA_VERSION}:
                raise RuntimeError("Database schema version mismatch. Apply the matching reviewed migration before startup.")
    Base.metadata.create_all(engine)
    if "country_code" not in {column["name"] for column in inspect(engine).get_columns("jobs")}:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE jobs ADD COLUMN country_code VARCHAR(2) NOT NULL DEFAULT 'RU'"))
    with session_factory.begin() as db:
        version = db.get(Setting, "schema_version")
        if version:
            version.value = SCHEMA_VERSION
        for key, value in {"schema_version": SCHEMA_VERSION, "bootstrap_lock": "", **DEFAULT_COMPANY}.items():
            if db.get(Setting, key) is None:
                db.add(Setting(key=key, value=value))
