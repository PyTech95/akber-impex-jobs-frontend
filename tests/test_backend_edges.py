"""Focused migration and production metadata checks with synthetic local data."""
import base64
import hashlib
import json
import re

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import inspect, select, text

from backend.app import create_app
from backend.config import Settings
from backend.db import SCHEMA_VERSION, initialize, make_database
from backend.models import Job, Setting
from backend.schemas import JobCreate, JobPatch


def test_country_validation_accepts_only_iso_alpha2():
    common = {"title_ru": "Тестовая вакансия", "title_en": "Synthetic vacancy", "city": "Москва", "category": "Recruitment"}
    assert JobCreate(**common).country_code == "RU"
    assert JobCreate(**common, country_code="in").country_code == "IN"
    assert JobPatch(country_code="gb").country_code == "GB"
    for invalid in ("UK", "ZZ", "Russia", "R1", "", None):
        with pytest.raises(ValidationError):
            JobPatch(country_code=invalid)


def test_password_admission_is_shared_bounded_and_released_after_errors():
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier, Event
    from backend.security import APIError, PASSWORDS, PasswordService

    entered, release = Barrier(3), Event()

    class FakeHasher:
        def hash(self, password):
            entered.wait(timeout=3)
            assert release.wait(timeout=3)
            if password == "raise-after-admission":
                raise RuntimeError("Synthetic hasher failure")
            return "synthetic-hash"

        def verify(self, password_hash, password):
            entered.wait(timeout=3)
            assert release.wait(timeout=3)
            return True

    # Separate service facades still compete for the same process-wide budget.
    first, second = PasswordService(FakeHasher()), PasswordService(FakeHasher())
    with ThreadPoolExecutor(max_workers=2) as pool:
        failing = pool.submit(first.hash, "raise-after-admission")
        verifying = pool.submit(second.verify, "synthetic-hash", "password")
        try:
            entered.wait(timeout=3)
            for action in (lambda: PASSWORDS.hash("must-not-run-argon"), lambda: PASSWORDS.verify("unused-hash", "unused-password")):
                with pytest.raises(APIError) as error:
                    action()
                assert error.value.status == 503
                assert error.value.code == "server_busy"
                assert error.value.headers == {"Retry-After": "3"}
        finally:
            release.set()
        with pytest.raises(RuntimeError, match="Synthetic hasher failure"):
            failing.result(timeout=3)
        assert verifying.result(timeout=3) is True

    # A second pair can enter, proving both success and exception paths release.
    entered, release = Barrier(3), Event()
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = [pool.submit(first.hash, "ordinary"), pool.submit(second.verify, "synthetic-hash", "password")]
        try:
            entered.wait(timeout=3)
        finally:
            release.set()
        assert [future.result(timeout=3) for future in results] == ["synthetic-hash", True]
    assert PASSWORDS._hasher.memory_cost == 65536
    assert PASSWORDS._hasher.time_cost == 3


def test_schema_v1_upgrade_retains_records_and_is_idempotent(tmp_path):
    engine, factory = make_database(Settings(app_env="test", database_url=f"sqlite:///{tmp_path / 'old-schema.sqlite'}"))
    try:
        initialize(engine, factory)
        with factory.begin() as db:
            job = Job(slug="retained-test-job", title_ru="Сохранённая вакансия", title_en="Retained vacancy", city="Москва", city_slug="moskva", category="Recruitment")
            db.add(job)
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE jobs DROP COLUMN country_code"))
            connection.execute(text("UPDATE settings SET value='1' WHERE key='schema_version'"))
        initialize(engine, factory)
        initialize(engine, factory)
        assert "country_code" in {column["name"] for column in inspect(engine).get_columns("jobs")}
        with factory() as db:
            rows = db.scalars(select(Job)).all()
            assert len(rows) == 1 and rows[0].slug == "retained-test-job"
            assert rows[0].country_code == "RU"
            assert db.get(Setting, "schema_version").value == SCHEMA_VERSION
    finally:
        engine.dispose()


def test_production_settings_require_postgres_and_clean_https_origin(monkeypatch):
    monkeypatch.delenv("RENDER_EXTERNAL_URL", raising=False)
    with pytest.raises(RuntimeError, match="PostgreSQL"):
        Settings(app_env="production", database_url="sqlite:///local.sqlite", public_base_url="https://careers.example")
    for bad_origin in ("", "http://careers.example", "https://careers.example/path", "https://careers.example?x=1", "https://careers.example#fragment", "https://name:secret@careers.example"):
        with pytest.raises(RuntimeError, match="HTTPS"):
            Settings(app_env="production", database_url="postgresql://localhost/test", public_base_url=bad_origin)
    monkeypatch.delenv("PUBLIC_BASE_URL", raising=False)
    monkeypatch.setenv("RENDER_EXTERNAL_URL", "https://render-preview.example")
    assert Settings(app_env="test").public_base_url == "https://render-preview.example"


def test_production_seo_csp_and_visibility_boundary(tmp_path):
    settings = Settings(app_env="test", database_url=f"sqlite:///{tmp_path / 'seo.sqlite'}", public_base_url="https://careers.example", rate_limit_enabled=False)
    app = create_app(settings)
    with TestClient(app, base_url="https://careers.example") as client:
        # Database operations remain isolated local test work. Switching this flag tests only
        # production HTML/header policy; the independent settings test proves SQLite is rejected at launch.
        with app.state.session_factory.begin() as db:
            for slug, status, deadline in (("open-role", "published", None), ("draft-role", "draft", None), ("closed-role", "closed", None), ("expired-role", "published", "2020-01-01")):
                from datetime import datetime, timezone
                db.add(Job(slug=slug, title_ru="Тестовая вакансия", title_en="Synthetic vacancy", description_ru="Описание & требования <пример>", description_en="Responsibilities & requirements <example>",
                           requirements_ru="Опыт и навыки", requirements_en="Experience and skills", city="Москва", city_slug="moskva", country_code="RU", category="Recruitment", remote_mode="remote", status=status,
                           valid_until=datetime(2020, 1, 1, tzinfo=timezone.utc) if deadline else None))
        app.state.settings.app_env = "production"
        response = client.get("/en/jobs/open-role")
        assert response.status_code == 200
        assert '<html lang="en"' in response.text
        assert 'rel="canonical" href="https://careers.example/en/jobs/open-role"' in response.text
        assert 'hreflang="ru"' in response.text
        assert '<meta name="robots" content="noindex' not in response.text
        scripts = re.findall(r'<script type="application/ld\+json">(.*?)</script>', response.text, re.S)
        assert len(scripts) == 1
        structured = json.loads(scripts[0])
        assert structured["@type"] == "JobPosting"
        assert structured["description"].startswith("<p>") and "&lt;example&gt;" in structured["description"]
        assert structured["jobLocation"]["address"]["addressCountry"] == "RU"
        assert structured["applicantLocationRequirements"] == {"@type": "Country", "name": "RU"}
        assert structured["hiringOrganization"]["name"] == "confidential"
        checksum = base64.b64encode(hashlib.sha256(scripts[0].encode()).digest()).decode()
        assert "'sha256-" + checksum + "'" in response.headers["content-security-policy"]
        assert "unsafe-inline" not in response.headers["content-security-policy"]
        assert response.headers["strict-transport-security"]
        sitemap = client.get("/sitemap.xml").text
        assert "/en/jobs/open-role" in sitemap and "/ru/locations/moskva" in sitemap
        for path in ("draft-role", "closed-role", "expired-role", "/account", "/admin", "/login", "/register"):
            assert path not in sitemap
        for path in ("draft-role", "closed-role", "expired-role"):
            unavailable = client.get("/en/jobs/" + path)
            assert unavailable.status_code == 404 and "application/ld+json" not in unavailable.text
        assert "application/ld+json" not in client.get("/en/jobs").text
        assert "noindex" in client.get("/en/account").headers["x-robots-tag"]
        robots = client.get("/robots.txt").text
        assert "Disallow: /admin" in robots and "Disallow: /api/" in robots and "Disallow: /en/account" in robots
