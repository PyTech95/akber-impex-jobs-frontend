"""End-to-end API tests. They run against an in-memory MongoDB (mongomock),
so no database server is needed:

    pip install -r requirements-dev.txt
    pytest
"""
import io
import os
import zipfile

os.environ["ADMIN_EMAIL"] = "admin@test.local"
os.environ["ADMIN_PASSWORD"] = "test-admin-pass"
os.environ["JWT_SECRET"] = "test-secret-key-test-secret-key-test-secret"
os.environ["SEED_DEMO_DATA"] = "true"
os.environ["FRONTEND_DIST"] = "/nonexistent"

import mongomock  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from mongomock.gridfs import enable_gridfs_integration  # noqa: E402
from PIL import Image  # noqa: E402

from app import db as app_db  # noqa: E402
from app.main import app  # noqa: E402

enable_gridfs_integration()

PDF = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"


def png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), (23, 63, 53)).save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    app_db.set_client(mongomock.MongoClient(tz_aware=True))
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def admin(client):
    r = client.post("/api/auth/login", json={"email": "admin@test.local", "password": "test-admin-pass"})
    assert r.status_code == 200, r.text
    assert r.json()["user"]["role"] == "admin"
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_health_and_seed(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    site = client.get("/api/public/site").json()
    assert site["stats"]["departments"] == 7
    assert site["stats"]["jobs"] == 8
    assert site["stats"]["profiles"] == 8
    assert site["stats"]["placed"] == 4
    assert len(site["settings"]["visa_steps"]) == 7
    assert site["departments"][0]["name_en"] == "Construction"


def test_public_jobs_and_filters(client):
    all_jobs = client.get("/api/public/jobs").json()
    assert all_jobs["total"] == 8 and len(all_jobs["cities"]) >= 6
    moscow = client.get("/api/public/jobs", params={"city": "Moscow"}).json()
    assert moscow["total"] == 2
    moscow_ru = client.get("/api/public/jobs", params={"city": "Москва"}).json()
    assert moscow_ru["total"] == 2
    search = client.get("/api/public/jobs", params={"q": "сварщик"}).json()
    assert search["total"] == 1
    job = client.get(f"/api/public/jobs/{search['items'][0]['id']}").json()
    assert job["title_en"] == "MIG/MAG Welder"
    assert client.get("/api/public/jobs/not-an-id").status_code == 404
    # regex characters in the search box must not break the query
    assert client.get("/api/public/jobs", params={"q": "(.*"}).status_code == 200


def test_public_candidates_hide_private_data(client):
    profiles = client.get("/api/public/candidates").json()["items"]
    assert len(profiles) == 8
    for p in profiles:
        assert "email" not in p and "phone" not in p and "notes" not in p and "resume_id" not in p
    featured = client.get("/api/public/candidates", params={"featured": "true"}).json()["items"]
    assert len(featured) == 4
    placed = client.get("/api/public/candidates", params={"section": "placed"}).json()["items"]
    assert len(placed) == 4 and placed[0]["placed_city_en"]
    detail = client.get(f"/api/public/candidates/{profiles[0]['id']}")
    assert detail.status_code == 200 and "email" not in detail.json()


def test_closed_registration_preserves_login(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "registration_enabled", False)
    assert client.get("/api/public/site").json()["registration_enabled"] is False
    email = "closed-signup@example.org"
    result = client.post("/api/auth/register", json={
        "email": email, "name": "Closed Signup", "password": "sample-pass-1234", "consent": True,
    })
    assert result.status_code == 403 and result.json()["detail"] == "registration_closed"
    assert app_db.get_db().users.find_one({"email": email}) is None
    assert app_db.get_db().candidates.find_one({"email": email}) is None
    login = client.post("/api/auth/login", json={"email": "admin@test.local", "password": "test-admin-pass"})
    assert login.status_code == 200


def test_admin_requires_login(client):
    assert client.get("/api/admin/dashboard").status_code == 401
    assert client.get("/api/admin/candidates", headers={"Authorization": "Bearer nope"}).status_code == 401
    bad = client.post("/api/auth/login", json={"email": "admin@test.local", "password": "wrong"})
    assert bad.status_code == 401 and bad.json()["detail"] == "invalid_credentials"


def test_guest_application_flow(client, admin):
    job = client.get("/api/public/jobs", params={"q": "Cook"}).json()["items"][0]
    form = {
        "name": "Rohit Das", "email": "Rohit.Das@Example.com", "phone": "+91 00000 00000",
        "city": "Patna", "message": "Ready to relocate", "job_id": job["id"], "lang": "en",
        "consent": "true",
    }
    # consent is required
    r = client.post("/api/public/apply", data={**form, "consent": "false"}, files={"resume": ("cv.pdf", PDF, "application/pdf")})
    assert r.status_code == 400 and r.json()["detail"] == "consent_required"
    # a renamed non-document is rejected
    r = client.post("/api/public/apply", data=form, files={"resume": ("cv.pdf", b"MZ not a pdf", "application/pdf")})
    assert r.status_code == 400 and r.json()["detail"] == "resume_type"
    r = client.post("/api/public/apply", data=form, files={"resume": ("virus.exe", b"MZ", "application/octet-stream")})
    assert r.status_code == 400
    # a valid application
    r = client.post("/api/public/apply", data=form, files={"resume": ("Rohit CV.pdf", PDF, "application/pdf")})
    assert r.status_code == 200, r.text

    apps = client.get("/api/admin/applications", headers=admin).json()
    assert apps["total"] == 1
    a = apps["items"][0]
    assert a["email"] == "rohit.das@example.com" and a["job_title_en"] == "Hot Kitchen Cook"
    assert a["has_resume"] and a["candidate_code"].startswith("AI-")

    # the applicant is now a candidate profile, hidden from the website
    found = client.get("/api/admin/candidates", params={"q": "Rohit"}, headers=admin).json()
    assert found["total"] == 1
    c = found["items"][0]
    assert c["source"] == "website" and c["site_section"] == "hidden" and c["resume_name"] == "Rohit CV.pdf"
    assert c["position_en"] == "Hot Kitchen Cook" and c["department_id"] == job["department_id"]

    resume = client.get(f"/api/admin/applications/{a['id']}/resume", headers=admin)
    assert resume.status_code == 200 and resume.content == PDF
    assert "attachment" in resume.headers["content-disposition"]
    assert client.get(f"/api/admin/applications/{a['id']}/resume").status_code == 401

    r = client.put(f"/api/admin/applications/{a['id']}", json={"status": "shortlisted"}, headers=admin)
    assert r.json()["status"] == "shortlisted"
    assert client.put(f"/api/admin/applications/{a['id']}", json={"status": "bogus"}, headers=admin).status_code == 422

    # a second application with the same email does not create a duplicate profile
    r = client.post("/api/public/apply", data={**form, "job_id": ""}, files={"resume": ("cv2.pdf", PDF, "application/pdf")})
    assert r.status_code == 200
    assert client.get("/api/admin/candidates", params={"q": "Rohit"}, headers=admin).json()["total"] == 1
    assert client.get("/api/admin/applications", headers=admin).json()["total"] == 2


def test_admin_candidate_management(client, admin):
    deps = client.get("/api/admin/departments", headers=admin).json()["items"]
    r = client.post(
        "/api/admin/candidates",
        json={
            "full_name": "Нагендра Кумар", "email": "nagendra@example.com", "department_id": deps[0]["id"],
            "position_ru": "Арматурщик", "position_en": "Steel Fixer", "experience_years": 5,
            "skills": ["Rebar", " Formwork ", ""], "languages": ["Hindi"], "has_passport": True,
            "summary_ru": "Опытный арматурщик.", "notes": "Internal note",
        },
        headers=admin,
    )
    assert r.status_code == 200, r.text
    c = r.json()
    cid = c["id"]
    assert c["code"].startswith("AI-") and c["skills"] == ["Rebar", "Formwork"] and c["site_section"] == "hidden"
    assert client.post("/api/admin/candidates", json={"email": "x@example.com"}, headers=admin).status_code == 400

    # files
    r = client.post(f"/api/admin/candidates/{cid}/resume", files={"file": ("резюме.docx", b"PK\x03\x04docx", "application/zip")}, headers=admin)
    assert r.status_code == 200 and r.json()["resume_name"] == "резюме.docx"
    r = client.post(f"/api/admin/candidates/{cid}/photo", files={"file": ("p.png", png_bytes(), "image/png")}, headers=admin)
    assert r.status_code == 200 and r.json()["photo_id"]
    photo_id = r.json()["photo_id"]
    r = client.post(f"/api/admin/candidates/{cid}/photo", files={"file": ("p.png", b"not an image", "image/png")}, headers=admin)
    assert r.status_code == 400 and r.json()["detail"] == "image_type"

    # A hidden candidate's uploads are available only to authorised viewers.
    assert client.get(f"/api/public/files/{photo_id}").status_code == 404
    assert client.get(f"/api/admin/candidates/{cid}/photo").status_code == 401
    preview = client.get(f"/api/admin/candidates/{cid}/photo", headers=admin)
    assert preview.status_code == 200 and preview.headers["content-type"] == "image/jpeg"
    assert "no-store" in preview.headers["cache-control"]
    resume_id = client.get(f"/api/admin/candidates/{cid}", headers=admin).json()["resume_id"]
    assert client.get(f"/api/public/files/{resume_id}").status_code == 404

    # hidden profiles are not on the website
    assert client.get(f"/api/public/candidates/{cid}").status_code == 404
    # publish and feature
    r = client.put(f"/api/admin/candidates/{cid}", json={"site_section": "profiles", "featured": True}, headers=admin)
    assert r.json()["site_section"] == "profiles" and r.json()["position_en"] == "Steel Fixer"
    published_photo = client.get(f"/api/public/files/{photo_id}")
    assert published_photo.status_code == 200 and published_photo.content == preview.content
    assert "no-store" in published_photo.headers["cache-control"]
    pub = client.get(f"/api/public/candidates/{cid}").json()
    assert pub["name"] == "Нагендра Кумар" and pub["featured"] and "notes" not in pub
    assert len(client.get("/api/public/candidates", params={"featured": "true"}).json()["items"]) == 5

    # move to "Already placed": status follows
    r = client.put(
        f"/api/admin/candidates/{cid}",
        json={"site_section": "placed", "placed_city_ru": "Тула", "placed_city_en": "Tula", "placed_date": "2026-12", "public_name": "Nagendra K."},
        headers=admin,
    )
    assert r.json()["status"] == "placed"
    placed = client.get("/api/public/candidates", params={"section": "placed"}).json()["items"]
    assert placed[0]["name"] == "Nagendra K." and placed[0]["placed_city_en"] == "Tula"

    # downloads
    for lang in ("ru", "en"):
        pdf = client.get(f"/api/admin/candidates/{cid}/profile.pdf", params={"lang": lang}, headers=admin)
        assert pdf.status_code == 200 and pdf.content[:5] == b"%PDF-" and len(pdf.content) > 5000
    package = client.get(f"/api/admin/candidates/{cid}/package.zip", headers=admin)
    names = zipfile.ZipFile(io.BytesIO(package.content)).namelist()
    assert len(names) == 3 and any(n.endswith("profile.pdf") for n in names) and any("резюме.docx" in n for n in names)
    csv_file = client.get("/api/admin/candidates/export.csv", headers=admin)
    assert csv_file.status_code == 200 and "Нагендра Кумар" in csv_file.content.decode("utf-8-sig")

    # filters
    assert client.get("/api/admin/candidates", params={"section": "placed"}, headers=admin).json()["total"] == 5
    assert client.get("/api/admin/candidates", params={"status": "placed", "department": deps[0]["id"]}, headers=admin).json()["total"] == 3

    assert client.get(f"/api/public/files/{photo_id}").status_code == 200
    assert client.put(f"/api/admin/candidates/{cid}", json={"site_section": "hidden"}, headers=admin).status_code == 200
    assert client.get(f"/api/public/files/{photo_id}").status_code == 404
    assert client.get(f"/api/admin/candidates/{cid}/photo", headers=admin).content == preview.content

    # delete removes files too
    assert client.delete(f"/api/admin/candidates/{cid}", headers=admin).status_code == 200
    assert client.get(f"/api/public/files/{photo_id}").status_code == 404
    assert client.get(f"/api/admin/candidates/{cid}", headers=admin).status_code == 404


def test_departments_and_jobs(client, admin):
    r = client.post("/api/admin/departments", json={"name_ru": "Клининг", "name_en": "Cleaning", "icon": "cleaning"}, headers=admin)
    assert r.status_code == 200
    dep = r.json()
    assert dep["active"] and dep["order"] == 8
    assert client.get("/api/public/site").json()["stats"]["departments"] == 8

    r = client.post(
        "/api/admin/jobs",
        json={"title_ru": "Уборщик", "title_en": "Cleaner", "department_id": dep["id"], "city_ru": "Сочи", "city_en": "Sochi", "salary_min": 60000},
        headers=admin,
    )
    job = r.json()
    assert job["status"] == "draft"
    assert client.get(f"/api/public/jobs/{job['id']}").status_code == 404  # drafts are not public
    r = client.put(f"/api/admin/jobs/{job['id']}", json={"status": "published", "salary_min": None}, headers=admin)
    assert r.json()["status"] == "published" and r.json()["salary_min"] is None and r.json()["title_en"] == "Cleaner"
    assert client.get(f"/api/public/jobs/{job['id']}").status_code == 200
    assert client.get("/api/public/jobs", params={"department": dep["id"]}).json()["total"] == 1

    r = client.put(f"/api/admin/departments/{dep['id']}", json={"active": False}, headers=admin)
    assert r.json()["active"] is False and r.json()["name_en"] == "Cleaning"
    assert client.get("/api/public/site").json()["stats"]["departments"] == 7

    assert client.delete(f"/api/admin/departments/{dep['id']}", headers=admin).status_code == 200
    assert client.get(f"/api/public/jobs/{job['id']}").json()["department_id"] == ""
    assert client.delete(f"/api/admin/jobs/{job['id']}", headers=admin).status_code == 200
    assert client.delete(f"/api/admin/jobs/{job['id']}", headers=admin).status_code == 404


def test_messages(client, admin):
    r = client.post("/api/public/messages", json={"name": "Иван", "email": "ivan@example.com", "message": "Здравствуйте", "consent": True})
    assert r.status_code == 200
    r = client.post(
        "/api/public/messages",
        json={"type": "employer", "name": "Olga", "email": "olga@example.com", "company": "Factory", "position": "Welder", "headcount": "10", "candidate_code": "AI-0001", "consent": True},
    )
    assert r.status_code == 200
    assert client.post("/api/public/messages", json={"name": "No", "email": "bad", "consent": True}).status_code == 400
    assert client.post("/api/public/messages", json={"name": "No", "email": "a@b.co", "consent": False}).status_code == 400
    # honeypot: accepted silently, nothing stored
    assert client.post("/api/public/messages", json={"name": "Bot", "email": "bot@b.co", "consent": True, "website": "http://spam"}).status_code == 200

    msgs = client.get("/api/admin/messages", headers=admin).json()
    assert msgs["total"] == 2
    employer = client.get("/api/admin/messages", params={"type": "employer"}, headers=admin).json()["items"]
    assert len(employer) == 1 and employer[0]["candidate_code"] == "AI-0001" and employer[0]["status"] == "new"
    mid = employer[0]["id"]
    assert client.put(f"/api/admin/messages/{mid}", json={"status": "read"}, headers=admin).json()["status"] == "read"
    assert client.get("/api/admin/dashboard", headers=admin).json()["counts"]["messages_new"] == 1
    assert client.delete(f"/api/admin/messages/{mid}", headers=admin).status_code == 200


def test_candidate_account(client, admin):
    reg = {"name": "Amit Joshi", "email": "amit@example.com", "password": "amit-pass-123", "phone": "", "consent": True}
    assert client.post("/api/auth/register", json={**reg, "consent": False}).status_code == 400
    assert client.post("/api/auth/register", json={**reg, "password": "short"}).status_code == 422
    r = client.post("/api/auth/register", json=reg)
    assert r.status_code == 200, r.text
    me = {"Authorization": f"Bearer {r.json()['token']}"}
    assert r.json()["user"]["role"] == "candidate"
    assert client.post("/api/auth/register", json=reg).json()["detail"] == "email_taken"

    # a candidate cannot open the admin panel API
    assert client.get("/api/admin/candidates", headers=me).status_code == 403
    # and the admin has no candidate profile
    assert client.get("/api/me/profile", headers=admin).status_code == 403

    profile = client.get("/api/me/profile", headers=me).json()
    assert profile["full_name"] == "Amit Joshi" and "notes" not in profile
    deps = client.get("/api/public/site").json()["departments"]
    r = client.put(
        "/api/me/profile",
        json={"city": "Nagpur", "country": "India", "position": "Electrician", "summary": "5 years on sites", "skills": ["Wiring"], "experience_years": 5, "department_id": deps[0]["id"], "lang": "en"},
        headers=me,
    )
    assert r.status_code == 200 and r.json()["position_en"] == "Electrician" and r.json()["position_ru"] == ""

    job = client.get("/api/public/jobs").json()["items"][0]
    r = client.post("/api/me/applications", json={"job_id": job["id"]}, headers=me)
    assert r.status_code == 400 and r.json()["detail"] == "resume_required"
    r = client.post("/api/me/resume", files={"file": ("amit.pdf", PDF, "application/pdf")}, headers=me)
    assert r.status_code == 200 and r.json()["resume_name"] == "amit.pdf"
    assert client.get("/api/me/resume", headers=me).content == PDF
    r = client.post("/api/me/photo", files={"file": ("me.png", png_bytes(), "image/png")}, headers=me)
    assert r.status_code == 200 and r.json()["photo_id"]
    cid = profile["id"]
    own_photo = client.get("/api/me/photo", headers=me)
    assert own_photo.status_code == 200 and own_photo.headers["content-type"] == "image/jpeg"
    assert "no-store" in own_photo.headers["cache-control"]
    assert client.get("/api/me/photo").status_code == 401
    cv = client.get("/api/me/cv", params={"lang": "en"}, headers=me)
    assert cv.status_code == 200 and cv.content[:4] == b"%PDF" and "CV-Amit-Joshi.pdf" in cv.headers["content-disposition"]
    assert client.get("/api/me/cv").status_code == 401 and client.get("/api/me/cv", headers=admin).status_code == 403
    assert client.get(f"/api/public/files/{r.json()['photo_id']}").status_code == 404
    assert client.get(f"/api/admin/candidates/{cid}/photo", headers=me).status_code == 403
    assert client.get(f"/api/admin/candidates/{cid}/photo", headers=admin).content == own_photo.content
    other = client.post("/api/auth/register", json={**reg, "email": "other@example.com"}).json()
    assert client.get("/api/me/photo", headers={"Authorization": f"Bearer {other['token']}"}).status_code == 404
    assert client.post("/api/me/applications", json={"job_id": job["id"], "message": "Hi"}, headers=me).status_code == 200
    assert client.post("/api/me/applications", json={"job_id": job["id"]}, headers=me).json()["detail"] == "already_applied"
    mine = client.get("/api/me/applications", headers=me).json()["items"]
    assert len(mine) == 1 and mine[0]["status"] == "new"

    # admin sees the application with the profile's resume and updates the status
    apps = client.get("/api/admin/applications", params={"q": "Amit"}, headers=admin).json()["items"]
    assert len(apps) == 1 and apps[0]["has_resume"] and apps[0]["source"] == "account"
    assert client.get(f"/api/admin/applications/{apps[0]['id']}/resume", headers=admin).content == PDF
    client.put(f"/api/admin/applications/{apps[0]['id']}", json={"status": "interview"}, headers=admin)
    assert client.get("/api/me/applications", headers=me).json()["items"][0]["status"] == "interview"

    # password change
    assert client.post("/api/auth/change-password", json={"current_password": "wrong", "new_password": "new-pass-456"}, headers=me).status_code == 400
    assert client.post("/api/auth/change-password", json={"current_password": "amit-pass-123", "new_password": "new-pass-456"}, headers=me).status_code == 200
    assert client.post("/api/auth/login", json={"email": "AMIT@example.com", "password": "new-pass-456"}).status_code == 200

    # deleting the candidate removes the login and applications
    cid = client.get("/api/admin/candidates", params={"q": "amit@example.com"}, headers=admin).json()["items"][0]["id"]
    assert client.delete(f"/api/admin/candidates/{cid}", headers=admin).status_code == 200
    assert client.post("/api/auth/login", json={"email": "amit@example.com", "password": "new-pass-456"}).status_code == 401
    assert client.get("/api/me/profile", headers=me).status_code == 401


def test_home_page_content(client, admin):
    """Reviews, clients, team and news: sample data, admin management, what the public sees."""
    extras = client.get("/api/public/extras").json()
    assert len(extras["reviews"]) == 2 and len(extras["clients"]) == 4 and len(extras["team"]) == 3
    assert len(extras["articles"]) == 3 and "body_ru" not in extras["articles"][0]
    assert all(item["demo"] for item in extras["reviews"]) and "email" not in extras["reviews"][0]

    # --- a review sent from the website waits for approval
    sent = {"author": "Olga Petrova", "company": "Zavod", "role": "HR", "text": "We hired six welders and all of them started on time.", "rating": 5, "email": "olga@example.com", "lang": "en", "consent": True}
    assert client.post("/api/public/reviews", json={**sent, "consent": False}).json()["detail"] == "consent_required"
    assert client.post("/api/public/reviews", json={**sent, "text": "Too short"}).status_code == 422
    assert client.post("/api/public/reviews", json={**sent, "email": "nope"}).json()["detail"] == "invalid_email"
    assert client.post("/api/public/reviews", json={**sent, "website": "http://spam"}).status_code == 200  # honeypot
    assert client.post("/api/public/reviews", json=sent).status_code == 200
    assert len(client.get("/api/public/reviews").json()["items"]) == 2  # still only the published ones
    assert client.get("/api/admin/reviews").status_code == 401
    listed = client.get("/api/admin/reviews", headers=admin).json()["items"]
    assert len(listed) == 3 and listed[0]["status"] == "new" and listed[0]["email"] == "olga@example.com"
    assert client.get("/api/admin/dashboard", headers=admin).json()["counts"]["reviews_new"] == 1
    rid = listed[0]["id"]
    approved = client.put(f"/api/admin/reviews/{rid}", json={"published": True, "text_ru": "Мы наняли шесть сварщиков."}, headers=admin).json()
    assert approved["published"] and approved["status"] == "read" and approved["text_en"].startswith("We hired")
    public = client.get("/api/public/reviews").json()["items"]
    assert len(public) == 3 and all("email" not in item and "status" not in item for item in public)
    assert client.put(f"/api/admin/reviews/{rid}", json={"source_url": "javascript:alert(1)"}, headers=admin).json()["detail"] == "invalid_url"

    # --- clients: the logo is public only while the client is published
    assert client.post("/api/admin/clients", json={"name": ""}, headers=admin).json()["detail"] == "name_required"
    c = client.post("/api/admin/clients", json={"name": "Stroy Group", "url": "https://example.com"}, headers=admin).json()
    assert c["published"] and c["order"] == 5
    img = client.post(f"/api/admin/clients/{c['id']}/image", files={"file": ("logo.png", png_bytes(), "image/png")}, headers=admin).json()["image_id"]
    assert img and client.get(f"/api/public/files/{img}").status_code == 200
    client.put(f"/api/admin/clients/{c['id']}", json={"published": False}, headers=admin)
    assert client.get(f"/api/public/files/{img}").status_code == 404
    assert client.get(f"/api/admin/clients/{c['id']}/image", headers=admin).status_code == 200
    assert len(client.get("/api/public/extras").json()["clients"]) == 4
    assert client.delete(f"/api/admin/clients/{c['id']}/image", headers=admin).json()["image_id"] == ""
    assert client.delete(f"/api/admin/clients/{c['id']}", headers=admin).status_code == 200

    # --- team
    m = client.post("/api/admin/team", json={"name": "Anna Smirnova", "role_ru": "Рекрутер", "role_en": "Recruiter"}, headers=admin).json()
    assert [p["name"] for p in client.get("/api/public/extras").json()["team"]][-1] == "Anna Smirnova"
    assert client.delete(f"/api/admin/team/{m['id']}", headers=admin).status_code == 200

    # --- articles: address made from the title, drafts hidden, list without the full text
    assert client.post("/api/admin/articles", json={"summary_en": "No title"}, headers=admin).status_code == 400
    a1 = client.post("/api/admin/articles", json={"title_ru": "Квота на 2028 год", "title_en": "", "body_ru": "Текст", "category": "employers", "published": False}, headers=admin).json()
    assert a1["slug"] == "kvota-na-2028-god" and a1["date"]
    a2 = client.post("/api/admin/articles", json={"title_ru": "Квота на 2028 год", "category": "employers"}, headers=admin).json()
    assert a2["slug"] == "kvota-na-2028-god-2"
    assert client.get(f"/api/public/articles/{a1['slug']}").status_code == 404  # draft
    assert client.get(f"/api/public/articles/{a2['slug']}").json()["title_ru"] == "Квота на 2028 год"
    employers = client.get("/api/public/articles", params={"category": "employers"}).json()
    assert employers["total"] == 2 and "body_ru" not in employers["items"][0]
    assert client.get("/api/public/articles", params={"category": "nope"}).status_code == 422
    assert client.get("/api/public/articles", params={"limit": 2}).json()["total"] == 4
    renamed = client.put(f"/api/admin/articles/{a2['id']}", json={"slug": "Quota 2028!"}, headers=admin).json()
    assert renamed["slug"] == "quota-2028"
    for item in (a1, a2):
        assert client.delete(f"/api/admin/articles/{item['id']}", headers=admin).status_code == 200
    assert client.delete(f"/api/admin/reviews/{rid}", headers=admin).status_code == 200

    # --- "call me back": a phone number is enough, an email is not required
    assert client.post("/api/public/messages", json={"type": "callback", "name": "Pavel", "email": "", "phone": "12", "consent": True}).json()["detail"] == "phone_required"
    assert client.post("/api/public/messages", json={"type": "callback", "name": "Pavel", "email": "", "phone": "+7 900 000-00-00", "consent": True}).status_code == 200
    calls = client.get("/api/admin/messages", params={"type": "callback"}, headers=admin).json()["items"]
    assert len(calls) == 1 and calls[0]["phone"] == "+7 900 000-00-00"
    assert client.delete(f"/api/admin/messages/{calls[0]['id']}", headers=admin).status_code == 200


def test_search_engine_pages(client, admin):
    """What a search robot gets: head tags, readable text, answer codes, sitemap, robots.txt."""
    from starlette.requests import Request

    from app import seo
    from app.main import _deploy_check

    shell = (
        '<!doctype html><html lang="ru"><head><title>old</title><meta\n name="description"\n content="old" />'
        '<!--seo:head--></head><body><div id="root"><!--seo:body--></div></body></html>'
    )
    home = seo.resolve("/ru", {})
    html = seo.render(shell, home)
    assert home.status == 200 and "<title>Рабочие и персонал из Индии" in html
    assert html.count("<title>") == 1 and html.count('name="description"') == 1 and "old" not in html
    assert 'rel="canonical" href="https://akberimpex.ru/ru"' in html
    assert 'hreflang="en" href="https://akberimpex.ru/en"' in html and 'hreflang="x-default"' in html
    assert 'property="og:image" content="https://akberimpex.ru/og.jpg"' in html
    assert '"@type":"EmploymentAgency"' in html and '"@type":"FAQPage"' in html
    assert '<div id="root"><div class="snapshot">' in html and "<h1>Рабочие и персонал из Индии для компаний России</h1>" in html
    assert '<html lang="en"' in seo.render(shell, seo.resolve("/en", {}))

    # addresses without a language, with a trailing slash, unknown, private
    assert seo.resolve("/", {}).redirect == "/ru" and seo.resolve("/", {}, prefer="en").redirect == "/en"
    assert seo.resolve("/jobs", {"utm_source": "x"}).redirect == "/ru/jobs?utm_source=x"
    slash = seo.resolve("/ru/jobs/", {})
    assert (slash.redirect, slash.redirect_code) == ("/ru/jobs", 301)
    for missing in ("/ru/nothing", "/xx/jobs", "/ru/jobs/000000000000000000000000", "/ru/jobs/not-an-id", "/ru/products/none",
                    "/ru/news/none", "/ru/visa/extra", "/ru/home"):
        page = seo.resolve(missing, {})
        assert page.status == 404 and not page.index, missing
        assert "noindex" in seo.render(shell, page) and "canonical" not in seo.render(shell, page)
    assert seo.resolve("/ru/account", {}).index is False and seo.resolve("/en/login", {}).index is False
    panel = seo.resolve("/admin/seo", {})
    assert panel.shell_only and "noindex" in seo.render(shell, panel) and "snapshot" not in seo.render(shell, panel)

    # a vacancy: its own title and a JobPosting
    job = client.get("/api/public/jobs").json()["items"][0]
    page = seo.resolve(f"/en/jobs/{job['id']}", {})
    posting = next(d for d in page.jsonld if d["@type"] == "JobPosting")
    assert job["title_en"] in page.title and posting["title"] == job["title_en"] and posting["jobLocation"]["address"]["addressCountry"] == "RU"
    assert "</script" not in seo._ld({"x": "</script><script>alert(1)</script>"})

    # vacancies of one department: own title, own address; an empty department stays out of search
    site = client.get("/api/public/site").json()
    busy = next(d for d in site["departments"] if d["jobs"])
    page = seo.resolve("/en/jobs", {"department": busy["id"]})
    assert busy["name_en"] in page.title and page.canonical == f"jobs?department={busy['id']}" and page.index
    empty = [d for d in site["departments"] if not d["jobs"]]
    if empty:
        assert seo.resolve("/ru/jobs", {"department": empty[0]["id"]}).index is False

    # products: one address per category; the old ?category= link points to it
    cats = client.get("/api/public/products").json()["categories"]
    assert [c["slug"] for c in cats][:3] == ["vegetables", "fruits", "spices"] and len({c["slug"] for c in cats}) == len(cats)
    page = seo.resolve(f"/ru/products/{cats[2]['slug']}", {})
    assert page.title.startswith("Специи из Индии оптом") and page.h1 == "Специи из Индии оптом" and "<li>" in page.body
    assert seo.resolve("/ru/products", {"category": cats[2]["id"]}).canonical == "products/spices"
    made = client.post("/api/admin/product-categories", json={"name_ru": "Специи", "name_en": "Spices"}, headers=admin).json()
    assert made["slug"] == "spices-2"
    renamed = client.put(f"/api/admin/product-categories/{made['id']}", json={"name_en": "Tea"}, headers=admin).json()
    assert renamed["slug"] == "spices-2"  # the address does not change with the name
    client.delete(f"/api/admin/product-categories/{made['id']}", headers=admin)

    # a candidate's own page is never offered to search engines
    person = client.get("/api/public/candidates").json()["items"][0]
    page = seo.resolve(f"/ru/candidates/{person['id']}", {})
    assert page.status == 200 and page.index is False

    # sitemap, robots.txt, and the same head data for the browser
    r = client.get("/sitemap.xml")
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/xml")
    assert f"<loc>https://akberimpex.ru/ru/jobs/{job['id']}</loc>" in r.text and "<loc>https://akberimpex.ru/en/products/rice</loc>" in r.text
    assert "/candidates/" not in r.text and "/account" not in r.text and "/admin" not in r.text
    r = client.get("/robots.txt")
    assert "Sitemap: https://akberimpex.ru/sitemap.xml" in r.text and "Disallow: /admin" in r.text
    assert "Disallow: /api/public" not in r.text and "Disallow: /api\n" not in r.text  # robots that run scripts need the public API
    head = client.get("/api/public/seo", params={"path": "/en/visa"}).json()
    assert head["lang"] == "en" and head["status"] == 200 and "Visa" in head["title"]
    assert ["link", {"rel": "canonical", "href": "https://akberimpex.ru/en/visa"}] in head["tags"]
    assert client.get("/api/public/seo", params={"path": "/ru/nope"}).json()["status"] == 404

    # admin: verification codes (also when the whole tag is pasted), counters, own titles
    assert client.get("/api/admin/seo").status_code == 401
    overview = client.get("/api/admin/seo", headers=admin).json()
    assert overview["pages"][0]["key"] == "home" and overview["pages"][0]["title_en"].startswith("Jobs in Russia for Indians")
    r = client.put("/api/admin/settings", headers=admin, json={
        "seo_google_verification": '<meta name="google-site-verification" content="abcDEF123_code-000" />',
        "seo_yandex_verification": "0123456789abcdef", "seo_metrica_id": "12345678",
        "seo_pages": {"home": {"title_ru": " Свой заголовок "}, "bogus": {"title_ru": "x"}, "jobs": {"title_ru": ""}},
    })
    saved = r.json()
    assert saved["seo_google_verification"] == "abcDEF123_code-000" and saved["seo_metrica_id"] == "12345678"
    assert saved["seo_pages"] == {"home": {"title_ru": "Свой заголовок"}}
    for bad in ({"seo_ga4_id": "UA-123"}, {"seo_metrica_id": "12ab"}, {"seo_yandex_verification": "<script>"}):
        assert client.put("/api/admin/settings", json=bad, headers=admin).json() == {"detail": "invalid_code"}
    html = seo.render(shell, seo.resolve("/ru", {}))
    assert "<title>Свой заголовок</title>" in html and 'name="google-site-verification" content="abcDEF123_code-000"' in html
    assert 'name="yandex-verification" content="0123456789abcdef"' in html
    assert client.get("/api/public/site").json()["settings"]["seo_metrica_id"] == "12345678"
    client.put("/api/admin/settings", headers=admin, json={
        "seo_google_verification": "", "seo_yandex_verification": "", "seo_metrica_id": "", "seo_pages": {}})
    assert "verification" not in seo.render(shell, seo.resolve("/ru", {}))

    # the deployment tools (curl + "Cache-Control: no-cache") get the untouched page shell
    def ask(**headers):
        return Request({"type": "http", "headers": [(k.replace("_", "-").encode(), v.encode()) for k, v in headers.items()]})
    assert _deploy_check(ask(user_agent="curl/8.5.0", cache_control="no-cache"))
    assert not _deploy_check(ask(user_agent="curl/8.5.0")) and not _deploy_check(ask(user_agent="Mozilla/5.0", cache_control="no-cache"))
    assert seo.prefer_lang(ask(accept_language="en-US,en;q=0.9")) == "en" and seo.prefer_lang(ask()) == "ru"
    assert seo.prefer_lang(ask(accept_language="hi-IN,hi;q=0.9")) == "en" and seo.prefer_lang(ask(accept_language="ru-RU,ru")) == "ru"
    assert seo.prefer_lang(ask(accept_language="ru-RU", cookie="akber_lang=en")) == "en"


def test_settings_and_demo_cleanup(client, admin):
    s = client.get("/api/admin/settings", headers=admin).json()
    # The contact phone and the note on who answers it come with the defaults.
    assert s["phone"].startswith("+7") and s["phone_label_en"] == "Marketing manager" and s["phone_label_ru"]
    s["visa_steps"].append({"title_ru": "Новый шаг", "title_en": "New step", "text_ru": "", "text_en": ""})
    r = client.put(
        "/api/admin/settings",
        json={"phone": "+7 000 000-00-00", "phone_label_en": "Sales office", "visa_steps": s["visa_steps"]},
        headers=admin,
    )
    assert r.status_code == 200
    site = client.get("/api/public/site").json()["settings"]
    assert site["phone"] == "+7 000 000-00-00" and len(site["visa_steps"]) == 8 and len(site["faqs"]) == 6
    assert site["phone_label_en"] == "Sales office" and site["phone_label_ru"] == s["phone_label_ru"]
    # Home page blocks: empty rows are dropped, links must be real web addresses.
    blocks = {
        "figures": [{"value": "12", "label_ru": "лет в подборе", "label_en": "years in recruitment"}, {"value": "", "label_ru": "", "label_en": ""}],
        "ratings": [{"platform": "Yandex Maps", "rating": "4.9", "count": "56", "url": "https://yandex.ru/maps/org/1"}],
        "guarantees": [{"title_ru": "Замена", "title_en": "Replacement", "text_ru": "По договору.", "text_en": "As in the contract."}],
        "video_url": "https://rutube.ru/video/0123456789abcdef0123456789abcdef/",
        "social_vk": "https://vk.com/akberimpex",
    }
    saved = client.put("/api/admin/settings", json=blocks, headers=admin).json()
    assert len(saved["figures"]) == 1 and saved["ratings"][0]["rating"] == "4.9" and saved["social_vk"].endswith("akberimpex")
    assert client.get("/api/public/site").json()["settings"]["guarantees"][0]["title_en"] == "Replacement"
    for bad in ({"social_max": "max.ru/akber"}, {"video_url": "javascript:alert(1)"}, {"ratings": [{"platform": "2GIS", "rating": "5", "count": "", "url": "ftp://x"}]}):
        assert client.put("/api/admin/settings", json=bad, headers=admin).json()["detail"] == "invalid_url"
    # Clearing a field in the admin panel wins over the default.
    cleared = client.put("/api/admin/settings", json={"phone": "", "phone_label_en": ""}, headers=admin).json()
    assert cleared["phone"] == "" and cleared["phone_label_en"] == ""
    assert client.put("/api/admin/settings", json={"email": "nope"}, headers=admin).status_code == 400

    r = client.post("/api/admin/settings/hero-image", files={"file": ("hero.png", png_bytes(), "image/png")}, headers=admin)
    hero = r.json()["hero_image_id"]
    assert hero and client.get(f"/api/public/files/{hero}").status_code == 200
    assert client.delete("/api/admin/settings/hero-image", headers=admin).json()["hero_image_id"] == ""
    assert client.get(f"/api/public/files/{hero}").status_code == 404

    dash = client.get("/api/admin/dashboard", headers=admin).json()
    # 12 candidates + 8 vacancies + 12 sample reviews, clients, team members and articles
    assert dash["demo"] == 32 and dash["counts"]["jobs_published"] == 8
    r = client.delete("/api/admin/demo-data", headers=admin)
    assert r.json() == {"candidates": 12, "jobs": 8, "content": 12}
    extras = client.get("/api/public/extras").json()
    assert [d for kind in ("reviews", "clients", "team", "articles") for d in extras[kind] if d["demo"]] == []
    stats = client.get("/api/public/site").json()["stats"]
    assert stats["jobs"] == 0 and stats["profiles"] == 0 and stats["placed"] == 0
    assert stats["departments"] == 7  # departments stay


def test_product_catalogue(client, admin):
    # the client's product list is loaded on first start
    cats = client.get("/api/public/products").json()["categories"]
    assert [c["name_en"] for c in cats] == [
        "Vegetables", "Fruits", "Spices", "Powder spices", "Rice", "Pulses", "Medical supplies",
    ]
    assert len(cats[0]["products"]) == 12 and cats[0]["products"][0]["name_ru"] == "Зелёный перец чили"
    assert cats[3]["products"] == [] and "100 g" in cats[3]["description_en"]
    assert sum(len(c["products"]) for c in cats) == 54
    assert client.get("/api/admin/product-categories").status_code == 401

    # a new category with a product
    r = client.post("/api/admin/product-categories", json={"name_ru": "Чай", "name_en": "Tea", "icon": "coffee"}, headers=admin)
    cat = r.json()
    assert r.status_code == 200 and cat["active"] and cat["order"] == 8 and cat["products"] == []
    assert client.post("/api/admin/product-categories", json={"icon": "leaf"}, headers=admin).status_code == 400
    r = client.post("/api/admin/products", json={"category_id": cat["id"], "name_ru": "Чёрный чай", "name_en": "Black tea"}, headers=admin)
    prod = r.json()
    assert r.status_code == 200 and prod["order"] == 1 and prod["active"]
    assert client.post("/api/admin/products", json={"name_en": "No category"}, headers=admin).json()["detail"] == "category_required"
    assert client.post("/api/admin/products", json={"category_id": "0" * 24, "name_en": "X"}, headers=admin).status_code == 404

    # images
    r = client.post(f"/api/admin/products/{prod['id']}/image", files={"file": ("tea.png", png_bytes(), "image/png")}, headers=admin)
    image_id = r.json()["image_id"]
    assert r.status_code == 200 and image_id
    bad = client.post(f"/api/admin/products/{prod['id']}/image", files={"file": ("x.png", b"not an image", "image/png")}, headers=admin)
    assert bad.status_code == 400 and bad.json()["detail"] == "image_type"
    assert client.get(f"/api/public/files/{image_id}").headers["content-type"] == "image/jpeg"
    r = client.post(f"/api/admin/product-categories/{cat['id']}/image", files={"file": ("c.png", png_bytes(), "image/png")}, headers=admin)
    cat_image = r.json()["image_id"]
    assert cat_image and client.get(f"/api/public/files/{cat_image}").status_code == 200
    tea = client.get("/api/public/products").json()["categories"][-1]
    assert tea["name_en"] == "Tea" and tea["image_id"] == cat_image and tea["products"][0]["image_id"] == image_id

    # a hidden product, and its image, disappear from the website but not from the admin panel
    assert client.put(f"/api/admin/products/{prod['id']}", json={"active": False}, headers=admin).json()["active"] is False
    assert client.get("/api/public/products").json()["categories"][-1]["products"] == []
    assert client.get(f"/api/public/files/{image_id}").status_code == 404
    preview = client.get(f"/api/admin/products/{prod['id']}/image", headers=admin)
    assert preview.status_code == 200 and "no-store" in preview.headers["cache-control"]
    assert client.get(f"/api/admin/products/{prod['id']}/image").status_code == 401
    client.put(f"/api/admin/products/{prod['id']}", json={"active": True}, headers=admin)
    assert client.get(f"/api/public/files/{image_id}").status_code == 200

    # a hidden category hides everything in it
    client.put(f"/api/admin/product-categories/{cat['id']}", json={"active": False}, headers=admin)
    assert len(client.get("/api/public/products").json()["categories"]) == 7
    assert client.get(f"/api/public/files/{image_id}").status_code == 404
    assert client.get(f"/api/public/files/{cat_image}").status_code == 404
    assert client.get(f"/api/admin/product-categories/{cat['id']}/image", headers=admin).status_code == 200
    tree = client.get("/api/admin/product-categories", headers=admin).json()["items"]
    assert len(tree) == 8 and len(tree[-1]["products"]) == 1

    # edit and move between categories
    r = client.put(f"/api/admin/products/{prod['id']}", json={"name_en": "Assam black tea", "category_id": tree[0]["id"]}, headers=admin)
    assert r.json()["name_en"] == "Assam black tea" and r.json()["name_ru"] == "Чёрный чай" and r.json()["category_id"] == tree[0]["id"]
    assert len(client.get("/api/public/products").json()["categories"][0]["products"]) == 13
    client.put(f"/api/admin/products/{prod['id']}", json={"category_id": cat["id"]}, headers=admin)
    assert client.put(f"/api/admin/products/{prod['id']}", json={"name_ru": "", "name_en": ""}, headers=admin).status_code == 400
    assert client.put(f"/api/admin/products/{prod['id']}", json={"category_id": "0" * 24}, headers=admin).status_code == 404

    # delete
    assert client.delete(f"/api/admin/product-categories/{cat['id']}/image", headers=admin).json()["image_id"] == ""
    assert client.delete(f"/api/admin/product-categories/{cat['id']}", headers=admin).json() == {"ok": True, "products": 1}
    assert client.get(f"/api/admin/products/{prod['id']}/image", headers=admin).status_code == 404
    veg = client.get("/api/public/products").json()["categories"][0]["products"][0]
    assert client.delete(f"/api/admin/products/{veg['id']}", headers=admin).status_code == 200
    assert sum(len(c["products"]) for c in client.get("/api/public/products").json()["categories"]) == 53

    # product enquiry from the website
    r = client.post(
        "/api/public/messages",
        json={"type": "product", "name": "Buyer", "email": "buyer@example.com", "company": "Shop", "product": "Basmati rice", "message": "20 tonnes", "consent": True},
    )
    assert r.status_code == 200
    items = client.get("/api/admin/messages", params={"type": "product"}, headers=admin).json()["items"]
    assert len(items) == 1 and items[0]["product"] == "Basmati rice" and items[0]["status"] == "new"


def test_starter_articles_are_hidden_drafts(client, admin):
    """On a site without demo data the starter articles arrive unpublished."""
    from app.db import get_db
    from app.routers import content

    for item in client.get("/api/admin/articles", headers=admin).json()["items"]:
        client.delete(f"/api/admin/articles/{item['id']}", headers=admin)
    assert get_db().meta.find_one({"_id": "articles_seeded"})  # already decided at start-up: demo articles were there
    content.seed_starter_articles()
    assert client.get("/api/admin/articles", headers=admin).json()["items"] == []  # once only

    get_db().meta.delete_one({"_id": "articles_seeded"})
    content.seed_starter_articles()
    drafts = client.get("/api/admin/articles", headers=admin).json()["items"]
    assert len(drafts) == 3 and not any(d["published"] for d in drafts) and not any(d.get("demo") for d in drafts)
    assert client.get("/api/public/articles").json()["items"] == []
    assert client.get("/api/public/extras").json()["articles"] == []
    assert client.get(f"/api/public/articles/{drafts[0]['slug']}").status_code == 404

    client.put(f"/api/admin/articles/{drafts[0]['id']}", json={"published": True}, headers=admin)
    assert [a["slug"] for a in client.get("/api/public/articles").json()["items"]] == [drafts[0]["slug"]]
    content.seed_starter_articles()
    assert len(client.get("/api/admin/articles", headers=admin).json()["items"]) == 3
