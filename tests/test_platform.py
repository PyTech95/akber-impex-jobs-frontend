"""End-to-end API tests for persistence, privacy and recruitment workflows.

All people, files and company records created here are synthetic and confined
to a per-test local database. No external services or real applicant data.
"""
from contextlib import ExitStack
from io import BytesIO
import os
import uuid
import pytest
from fastapi.testclient import TestClient

BASE = "http://testserver"
TOKEN = "local-integration-bootstrap-token-not-for-production-2026"
PASSWORD = "Local-Test-Password-73!"
JOB = {
    "title_ru": "Менеджер по подбору персонала",
    "title_en": "Recruitment consultant",
    "description_ru": "Подбор персонала и общение с кандидатами. Описание тестовой вакансии.",
    "description_en": "Coordinate recruitment and communicate with candidates. A test vacancy.",
    "requirements_ru": "Опыт общения с клиентами и внимательность к деталям.",
    "requirements_en": "Client communication experience and attention to detail.",
    "city": "Москва", "country_code": "RU", "category": "Recruitment", "employment_type": "full_time",
    "remote_mode": "hybrid", "salary_min": 50000, "salary_max": 80000,
    "currency": "RUB", "status": "published", "valid_until": None,
}


def pdf_document():
    stream = b"BT /F1 12 Tf 10 100 Td (Synthetic test CV) Tj ET\n"
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"endstream",
    ]
    out = b"%PDF-1.4\n"
    offsets = [0]
    for index, value in enumerate(objects, 1):
        offsets.append(len(out)); out += f"{index} 0 obj\n".encode() + value + b"\nendobj\n"
    position = len(out)
    out += b"xref\n0 6\n0000000000 65535 f \n"
    out += b"".join(f"{offset:010d} 00000 n \n".encode() for offset in offsets[1:])
    return out + f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{position}\n%%EOF\n".encode()


@pytest.fixture
def platform(tmp_path, monkeypatch):
    # CI runs the same workflows in isolated SQLite files or PostgreSQL schemas.
    pg_engine = None
    schema = None
    app = None
    stack = ExitStack()
    try:
        database_url = f"sqlite:///{tmp_path / 'integration.sqlite'}"
        if os.environ.get("TEST_DATABASE_URL"):
            from sqlalchemy import create_engine
            from sqlalchemy.engine import make_url
            url = make_url(os.environ["TEST_DATABASE_URL"])
            if not (url.database or "").startswith("akber_test"):
                raise RuntimeError("TEST_DATABASE_URL must point to a dedicated akber_test database.")
            url = url.set(drivername="postgresql+psycopg")
            proposed_schema = "test_" + uuid.uuid4().hex
            pg_engine = create_engine(url)
            with pg_engine.begin() as connection:
                connection.exec_driver_sql(f'CREATE SCHEMA "{proposed_schema}"')
            schema = proposed_schema
            database_url = url.update_query_dict({"options": f"-csearch_path={schema}"}).render_as_string(hide_password=False)
        monkeypatch.setenv("APP_ENV", "test")
        monkeypatch.setenv("DATABASE_URL", database_url)
        monkeypatch.setenv("PUBLIC_BASE_URL", BASE)
        monkeypatch.setenv("ADMIN_BOOTSTRAP_TOKEN", TOKEN)
        from backend.app import create_app
        from backend.config import Settings
        app = create_app(Settings(rate_limit_enabled=False))
        def client():
            return stack.enter_context(TestClient(app, base_url=BASE, follow_redirects=False))
        yield app, client
    finally:
        try:
            stack.close()
        finally:
            if app is not None:
                app.state.engine.dispose()
            if pg_engine is not None:
                try:
                    if schema is not None:
                        with pg_engine.begin() as connection:
                            connection.exec_driver_sql(f'DROP SCHEMA "{schema}" CASCADE')
                finally:
                    pg_engine.dispose()


def write(client, method, path, **kwargs):
    headers = {"Origin": BASE}
    session = client.get("/api/auth/session").json()
    if session.get("csrf_token"):
        headers["X-CSRF-Token"] = session["csrf_token"]
    headers.update(kwargs.pop("headers", {}))
    return client.request(method, path, headers=headers, **kwargs)


def admin(client):
    response = client.post("/api/setup", headers={"Origin": BASE}, json={
        "token": TOKEN, "name": "Test Administrator", "email": "admin@example.com", "password": PASSWORD,
    })
    assert response.status_code in (200, 201), response.text
    assert response.json()["user"]["role"] == "admin"
    return client


def candidate(client, email="candidate@example.com"):
    response = client.post("/api/auth/register", headers={"Origin": BASE}, json={
        "name": "Synthetic Candidate", "email": email, "password": PASSWORD,
        "preferred_language": "ru", "consent": True,
    })
    assert response.status_code == 201, response.text
    assert response.json()["user"]["role"] == "candidate"
    return client


def job(client, **overrides):
    response = write(client, "POST", "/api/admin/jobs", json={**JOB, **overrides})
    assert response.status_code == 201, response.text
    return response.json()


def resume(client, filename="test-resume.pdf"):
    response = write(client, "POST", "/api/candidate/files", data={"kind": "resume"}, files={"file": (filename, pdf_document(), "application/pdf")})
    assert response.status_code in (200, 201), response.text
    return response.json()


def apply(client, record):
    response = write(client, "POST", "/api/candidate/applications", json={"job_id": record["id"], "message": "Synthetic application for integration verification.", "consent": True})
    assert response.status_code == 201, response.text
    return response.json()


def test_language_detection_and_explicit_choice(platform):
    _, new = platform; guest = new()
    for header, expected in [("ru-RU,ru;q=0.9,en;q=0.5", "/ru/"), ("en-GB,en;q=0.9", "/en/"), ("hi-IN,hi;q=0.9", "/ru/")]:
        response = guest.get("/", headers={"Accept-Language": header})
        assert response.status_code in (302, 307)
        assert response.headers["location"].endswith(expected)
    guest.cookies.set("akber_language", "ru")
    assert guest.get("/", headers={"Accept-Language": "en-US"}).headers["location"].endswith("/ru/")
    for language in ("ru", "en"):
        response = guest.get(f"/{language}/")
        assert response.status_code == 200
        assert f'lang="{language}"' in response.text


def test_bootstrap_is_one_time_and_no_public_admin_registration(platform):
    _, new = platform; owner = admin(new()); stranger = new()
    assert stranger.get("/api/admin/overview").status_code == 401
    response = stranger.post("/api/setup", headers={"Origin": BASE}, json={"token": TOKEN, "name": "Other", "email": "other@example.com", "password": PASSWORD})
    assert response.status_code in (403, 404, 409)
    candidate(stranger)
    assert stranger.get("/api/admin/overview").status_code == 403
    response = write(stranger, "PATCH", "/api/candidate/profile", json={"role": "admin"})
    assert response.status_code in (400, 422)
    assert stranger.get("/api/auth/session").json()["user"]["role"] == "candidate"


def test_csrf_and_origin_enforced(platform):
    _, new = platform; owner = admin(new())
    assert owner.post("/api/admin/jobs", headers={"Origin": BASE}, json=JOB).status_code == 403
    token = owner.get("/api/auth/session").json()["csrf_token"]
    response = owner.post("/api/admin/jobs", headers={"Origin": "https://untrusted.example", "X-CSRF-Token": token}, json=JOB)
    assert response.status_code == 403
    assert new().post("/api/auth/login", headers={"Origin": "https://untrusted.example"}, json={"email": "admin@example.com", "password": PASSWORD}).status_code == 403


def test_job_publication_search_and_closure(platform):
    _, new = platform; owner = admin(new()); guest = new()
    record = job(owner, status="draft")
    assert guest.get("/api/jobs").json()["total"] == 0
    assert guest.get(f"/api/jobs/{record['slug']}").status_code == 404
    response = write(owner, "PATCH", f"/api/admin/jobs/{record['id']}", json={"status": "published"})
    assert response.status_code == 200
    assert guest.get("/api/jobs", params={"q": "Recruitment", "city": "Москва"}).json()["total"] == 1
    assert guest.get("/api/jobs", params={"q": "nonexistent-title"}).json()["total"] == 0
    assert guest.get(f"/api/jobs/{record['slug']}").json()["title_ru"] == JOB["title_ru"]
    assert write(owner, "PATCH", f"/api/admin/jobs/{record['id']}", json={"status": "closed"}).status_code == 200
    assert guest.get("/api/jobs").json()["total"] == 0


def test_invalid_salary_and_incomplete_published_job_rejected(platform):
    _, new = platform; owner = admin(new())
    assert write(owner, "POST", "/api/admin/jobs", json={**JOB, "salary_min": 90000, "salary_max": 100}).status_code == 422
    assert write(owner, "POST", "/api/admin/jobs", json={**JOB, "description_en": ""}).status_code == 422


def test_private_resume_authorization_and_application_snapshot(platform):
    _, new = platform; owner = admin(new()); first = candidate(new()); other = candidate(new(), "other@example.com"); guest = new()
    record = job(owner)
    missing = write(first, "POST", "/api/candidate/applications", json={"job_id": record["id"], "message": "Please review my application.", "consent": True})
    assert missing.status_code in (409, 422)
    document = resume(first)
    response = first.get(document["url"])
    assert response.status_code == 200 and response.content.startswith(b"%PDF")
    assert "attachment" in response.headers.get("content-disposition", "")
    assert "no-store" in response.headers.get("cache-control", "")
    assert response.headers.get("x-content-type-options") == "nosniff"
    assert guest.get(document["url"]).status_code == 401
    assert other.get(document["url"]).status_code in (403, 404)
    assert owner.get(document["url"]).status_code == 200
    application = apply(first, record)
    newer = resume(first, "new-resume.pdf")
    assert newer["id"] != document["id"]
    assert first.get("/api/candidate/applications").json()["items"][0]["resume"]["id"] == document["id"]
    assert write(first, "DELETE", f"/api/candidate/files/{document['id']}").status_code == 409
    assert write(other, "PATCH", f"/api/candidate/applications/{application['id']}/withdraw").status_code in (403, 404)


def test_application_duplicate_review_notes_and_withdrawal(platform):
    _, new = platform; owner = admin(new()); applicant = candidate(new()); record = job(owner); resume(applicant)
    application = apply(applicant, record)
    response = write(applicant, "POST", "/api/candidate/applications", json={"job_id": record["id"], "message": "Duplicate", "consent": True})
    assert response.status_code == 409
    response = write(owner, "PATCH", f"/api/admin/applications/{application['id']}", json={"status": "shortlisted", "admin_notes": "Internal-only review note"})
    assert response.status_code == 200
    public = applicant.get("/api/candidate/applications").json()["items"][0]
    assert public["status"] == "shortlisted"
    assert "Internal-only" not in str(public) and "admin_notes" not in public
    assert write(applicant, "PATCH", f"/api/candidate/applications/{application['id']}/withdraw").json()["status"] == "withdrawn"


def test_upload_rejects_disguised_files_and_oversize(platform):
    _, new = platform; applicant = candidate(new())
    response = write(applicant, "POST", "/api/candidate/files", data={"kind": "resume"}, files={"file": ("resume.pdf", b"<html><script>alert(1)</script></html>", "application/pdf")})
    assert response.status_code in (400, 415, 422)
    response = write(applicant, "POST", "/api/candidate/files", data={"kind": "photo"}, files={"file": ("photo.svg", b'<svg xmlns="http://www.w3.org/2000/svg"></svg>', "image/svg+xml")})
    assert response.status_code in (400, 415, 422)
    response = write(applicant, "POST", "/api/candidate/files", data={"kind": "resume"}, files={"file": ("large.pdf", b"%PDF-1.4\n" + b"0" * (8 * 1024 * 1024 + 1), "application/pdf")})
    assert response.status_code == 413


def test_photo_is_validated_and_owned(platform):
    from PIL import Image
    _, new = platform; applicant = candidate(new()); data = BytesIO(); Image.new("RGB", (20, 20), (20, 80, 50)).save(data, format="PNG")
    response = write(applicant, "POST", "/api/candidate/files", data={"kind": "photo"}, files={"file": ("photo.png", data.getvalue(), "image/png")})
    assert response.status_code in (200, 201), response.text
    file = response.json()
    assert applicant.get(file["url"]).headers["content-type"].split(";")[0] in ("image/png", "image/jpeg")
    assert applicant.get("/api/candidate/profile").json()["photo"]["id"] == file["id"]


def test_employer_enquiry_is_persisted_and_admin_only(platform):
    _, new = platform; owner = admin(new()); guest = new()
    body = {"type": "employer", "name": "Synthetic Employer", "company": "Test Company", "email": "employer@example.com", "phone": "+70000000000", "role": "Consultant", "city": "Москва", "message": "We are testing the recruitment request workflow.", "consent": True}
    response = guest.post("/api/enquiries", headers={"Origin": BASE}, json=body)
    assert response.status_code == 201, response.text
    identifier = response.json()["id"]
    assert guest.get("/api/admin/enquiries").status_code == 401
    rows = owner.get("/api/admin/enquiries").json()["items"]
    assert any(row["id"] == identifier and row["company"] == "Test Company" for row in rows)
    assert write(owner, "PATCH", f"/api/admin/enquiries/{identifier}", json={"status": "contacted", "admin_notes": "Follow-up scheduled"}).status_code == 200


def test_admin_candidate_crud_and_removal_of_private_data(platform):
    _, new = platform; owner = admin(new()); applicant = candidate(new()); document = resume(applicant); record = job(owner); application = apply(applicant, record)
    profile = applicant.get("/api/candidate/profile").json()
    assert write(owner, "PATCH", f"/api/admin/candidates/{profile['id']}", json={"admin_notes": "Review privately", "city": "Казань"}).status_code == 200
    assert applicant.get("/api/candidate/profile").json()["city"] == "Казань"
    assert "admin_notes" not in applicant.get("/api/candidate/profile").json()
    assert write(owner, "DELETE", f"/api/admin/candidates/{profile['id']}").status_code == 200
    assert owner.get(document["url"]).status_code == 404
    assert owner.get(f"/api/admin/applications/{application['id']}").status_code == 404
    assert applicant.get("/api/candidate/profile").status_code == 401
    response = write(owner, "POST", "/api/admin/candidates", json={"name": "Created Candidate", "email": "created@example.com", "password": PASSWORD, "preferred_language": "en"})
    assert response.status_code == 201, response.text
    fresh = new()
    assert fresh.post("/api/auth/login", headers={"Origin": BASE}, json={"email": "created@example.com", "password": PASSWORD}).status_code == 200


def test_job_removal_retains_existing_application_snapshot(platform):
    _, new = platform; owner = admin(new()); applicant = candidate(new()); record = job(owner); resume(applicant); application = apply(applicant, record)
    assert write(owner, "DELETE", f"/api/admin/jobs/{record['id']}").status_code == 200
    assert new().get(f"/api/jobs/{record['slug']}").status_code == 404
    assert applicant.get("/api/candidate/applications").json()["items"][0]["job_title_en"] == JOB["title_en"]


def test_password_change_revokes_other_sessions(platform):
    _, new = platform; first = candidate(new()); second = new()
    assert second.post("/api/auth/login", headers={"Origin": BASE}, json={"email": "candidate@example.com", "password": PASSWORD}).status_code == 200
    response = write(first, "POST", "/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "Different-Local-Password-92!"})
    assert response.status_code == 200, response.text
    assert second.get("/api/candidate/profile").status_code == 401
    assert new().post("/api/auth/login", headers={"Origin": BASE}, json={"email": "candidate@example.com", "password": PASSWORD}).status_code == 401


def test_settings_audit_and_health(platform):
    _, new = platform; owner = admin(new()); guest = new()
    assert guest.get("/healthz").json()["database"] == "ok"
    assert write(owner, "PATCH", "/api/admin/settings", json={"contact_email": "hello@example.com", "contact_phone": "+70000000000"}).status_code == 200
    assert guest.get("/api/config").json()["company"]["contact_email"] == "hello@example.com"
    assert owner.get("/api/admin/audit").json()["total"] >= 1
    assert guest.get("/api/admin/audit").status_code == 401


def test_required_consent_cannot_be_bypassed(platform):
    _, new = platform; guest = new()
    response = guest.post("/api/auth/register", headers={"Origin": BASE}, json={"name": "No Consent", "email": "noconsent@example.com", "password": PASSWORD, "preferred_language": "en", "consent": False})
    assert response.status_code == 422
    body = {"type": "general", "name": "No Consent", "company": "", "email": "noconsent@example.com", "phone": "", "role": "", "city": "", "message": "Consent must be required by the server.", "consent": False}
    assert guest.post("/api/enquiries", headers={"Origin": BASE}, json=body).status_code == 422


def test_expired_jobs_are_hidden_and_cannot_receive_applications(platform):
    _, new = platform; owner = admin(new()); applicant = candidate(new()); resume(applicant)
    record = job(owner, valid_until="2020-01-01T00:00:00Z")
    assert new().get("/api/jobs").json()["total"] == 0
    assert new().get(f"/api/jobs/{record['slug']}").status_code == 404
    response = write(applicant, "POST", "/api/candidate/applications", json={"job_id": record["id"], "consent": True})
    assert response.status_code in (404, 409, 422)


def test_deactivation_and_logout_invalidate_access(platform):
    _, new = platform; owner = admin(new()); applicant = candidate(new()); document = resume(applicant)
    profile = applicant.get("/api/candidate/profile").json()
    assert write(owner, "PATCH", f"/api/admin/candidates/{profile['id']}", json={"active": False}).status_code == 200
    assert applicant.get(document["url"]).status_code == 401
    assert new().post("/api/auth/login", headers={"Origin": BASE}, json={"email": "candidate@example.com", "password": PASSWORD}).status_code == 401
    assert write(owner, "POST", "/api/auth/logout").status_code == 200
    assert owner.get("/api/admin/overview").status_code == 401


def test_records_and_uploads_survive_a_new_application_instance(platform):
    from backend.app import create_app
    app, new = platform; owner = admin(new()); applicant = candidate(new()); record = job(owner); document = resume(applicant); application = apply(applicant, record)
    # New server object and connection pool, same durable database.
    restarted = create_app(app.state.settings)
    with TestClient(restarted, base_url=BASE, follow_redirects=False) as client:
        assert client.post("/api/auth/login", headers={"Origin": BASE}, json={"email": "candidate@example.com", "password": PASSWORD}).status_code == 200
        assert client.get(document["url"]).content.startswith(b"%PDF")
        assert client.get("/api/candidate/applications").json()["items"][0]["id"] == application["id"]


def test_login_abuse_is_throttled_with_retry_header(platform):
    app, new = platform; client = new()
    app.state.settings.rate_limit_enabled = True
    codes = []
    for _ in range(11):
        response = client.post("/api/auth/login", headers={"Origin": BASE}, json={"email": "missing@example.com", "password": PASSWORD})
        codes.append(response.status_code)
    assert codes[-1] == 429
    assert int(response.headers["retry-after"]) > 0
    assert "password_hash" not in response.text


def test_originless_mutation_is_rejected(platform):
    _, new = platform
    response = new().post("/api/auth/register", json={"name": "Originless Request", "email": "originless@example.com", "password": PASSWORD, "preferred_language": "en", "consent": True})
    assert response.status_code == 403


def test_valid_docx_resume_can_be_uploaded_and_downloaded(platform):
    from zipfile import ZipFile, ZIP_DEFLATED
    _, new = platform; applicant = candidate(new()); body = BytesIO()
    with ZipFile(body, "w", ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        archive.writestr("_rels/.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        archive.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Synthetic candidate résumé</w:t></w:r></w:p></w:body></w:document>')
    response = write(applicant, "POST", "/api/candidate/files", data={"kind": "resume"}, files={"file": ("resume.docx", body.getvalue(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")})
    assert response.status_code in (200, 201), response.text
    download = applicant.get(response.json()["url"])
    assert download.status_code == 200 and download.content == body.getvalue()
    assert "attachment" in download.headers["content-disposition"]


def test_public_metadata_handles_literal_backslashes_and_html_safely(platform):
    _, new = platform; owner = admin(new()); guest = new()
    record = job(owner, title_en=r"Analyst \QA <Research>")
    response = guest.get(f"/en/jobs/{record['slug']}")
    assert response.status_code == 200
    assert r"Analyst \QA &lt;Research&gt;" in response.text
    assert write(owner, "PATCH", "/api/admin/settings", json={"name": r"AKBER \IMPEX"}).status_code == 200
    response = guest.get("/en/")
    assert response.status_code == 200 and r"AKBER \IMPEX" in response.text
