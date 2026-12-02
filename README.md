# AKBER IMPEX — recruitment platform

Bilingual recruitment website with a candidate portal, private résumé/photo
uploads, and an administrator workspace. This branch upgrades the approved
Russian static demo into a database-backed application.

## Public website and candidate account

- Russian and English routes; a saved language choice takes priority over browser
  detection, with Russian as the fallback.
- Search and filter real published jobs, open job details, and browse location
  pages generated from active vacancies.
- Candidate registration, login, profile editing, password change, and logout.
- Upload a PDF/DOCX résumé (8 MiB) and JPEG/PNG photo (2 MiB).
- Apply with a résumé snapshot, track review status, and withdraw an application.
- Employer enquiries persist in the administrator's inbox.
- Responsive pine-green design with local Cyrillic fonts and recruitment imagery.

## Administrator workspace

- One-time administrator setup with a private environment token.
- Create, edit, publish, close, and delete bilingual vacancies.
- Create, edit, deactivate, inspect, and delete candidate records.
- Review applications, access private attachments, update status, and add
  internal notes that candidates cannot see.
- Manage employer/general enquiries, company contact settings, and audit history.

## Architecture

FastAPI + SQLAlchemy serve the frontend and API on one origin. Production uses
PostgreSQL. SQLite is accepted only for local development and tests. Uploaded
documents are restricted database records rather than public static files.
Opaque session cookies, server-side roles, password hashing, CSRF checks,
same-origin mutation checks, rate limits, and bounded file validation protect the
core flows. See [the API contract](docs/API_CONTRACT.md).

No real applicants, default admin passwords, private company documents, or
invented live jobs are included. Verified contact details are entered through
Admin → Settings. Mail delivery is not configured; the application does not
claim that it has sent emails.

## Local development

```bash
python -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
mkdir -p .local
npm ci
```

Set `ADMIN_BOOTSTRAP_TOKEN` to a fresh random value in your local environment or
an ignored `.local/preview.env` file. Start the server:

```bash
npm run dev -- --port 3000
```

Open `/admin/setup` to create the first administrator. Set `PUBLIC_BASE_URL` to
the exact local preview origin if a proxy is in use. For ChatGPT managed previews,
use `sites-preview start <absolute-repository-path>` rather than launching a
separate preview process.

## Verification

```bash
npm run check:frontend
.venv/bin/python -m pytest tests -q
npm run test:ui
```

The workflow suite exercises access controls, actual CRUD, private uploads,
application snapshots and status changes, session invalidation, consent checks,
language routing, enquiry persistence, and audit records. It uses synthetic
records in isolated test databases.

GitHub Actions runs the suite on both SQLite and PostgreSQL 17. For a local
PostgreSQL run, set `TEST_DATABASE_URL` to a dedicated database whose name begins
with `akber_test`; every test creates and drops its own temporary schema. Never
point test tooling at a live applicant database.

## Deployment

Use the reviewed [Render Blueprint](render.yaml) for a new same-origin web
service and persistent PostgreSQL database. This is a paid production proposal;
resource creation requires the account owner's approval. Free Render databases
are temporary and are not the production storage plan.

[Operations and deployment instructions](docs/OPERATIONS.md) cover administrator
setup, domain configuration, backups, health checks, release procedure, capacity,
and current boundaries. Keep the approved static demo available until the new
service is verified on its production origin.

## Assets

Recruitment photograph: Vitaly Gariev / Unsplash.

- Source: https://unsplash.com/photos/two-women-shaking-hands-across-a-desk-9TF9pMrCFMo
- License: https://unsplash.com/license

The photograph illustrates recruitment and is not presented as company staff.
Manrope is licensed under SIL Open Font License 1.1; the license is retained in
`MANROPE-LICENSE.txt` and with the font assets.
