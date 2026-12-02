# Backend operations

The application serves the public Russian/English website, candidate portal, administration interface and API from one origin. The runtime is Python 3.12, FastAPI and SQLAlchemy. Dependencies are pinned in the root `requirements.txt`; the tested local environment is `.venv`.

## Local startup

From the repository root:

```bash
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
export APP_ENV=development
export DATABASE_URL=sqlite:///./var/akber-development.db
export PUBLIC_BASE_URL=http://localhost:8000
export ADMIN_BOOTSTRAP_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(40))')"
.venv/bin/python -m backend.migrate
.venv/bin/python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000 --no-access-log
```

Create the first administrator at `/admin/setup` using the configured setup token and a unique password of at least 12 characters. No administrator account, candidate, vacancy or password is seeded. `/api/config` reports whether setup is available. The token is submitted in the request body, never in a URL. Setup is a database-guarded one-time operation; remove `ADMIN_BOOTSTRAP_TOKEN` from the service environment after the administrator exists.

The root `scripts/dev.py` provides the managed preview entrypoint; its `.local` configuration is separate from the example above. Do not reuse a development database, setup token or synthetic test accounts for a live launch.

## Runtime configuration

| Variable | Behavior |
|---|---|
| `APP_ENV` | `production` enables production checks, secure cookies and indexable public HTML; development/test responses are marked noindex. |
| `DATABASE_URL` | PostgreSQL is mandatory in production. `postgres://` and `postgresql://` normalize to the psycopg SQLAlchemy driver. SQLite is supported for local development and automated tests. |
| `PUBLIC_BASE_URL` | Canonical HTTPS origin in production, without a path. Falls back to Render's `RENDER_EXTERNAL_URL` when omitted or empty. Set explicitly for a custom domain. |
| `ADMIN_BOOTSTRAP_TOKEN` | Random secret of at least 32 characters in production; required only for first-admin setup. The setup endpoint cannot create a second administrator. |
| `REGISTRATION_ENABLED` | Defaults to `true`; set `false` to pause new public candidate registration while existing accounts still work. |
| `RATE_LIMIT_ENABLED` | Defaults to `true`. Disabling is accepted only in non-production test/development settings. |
| `TRUST_PROXY_HEADERS` | Defaults to `false`; enable only behind a controlled reverse proxy that replaces/normalizes forwarded client addresses. |

Use the provider's private database connection when available, and TLS for connections crossing a public network. The application never prints its database URL or credentials. Disable Uvicorn access logging so applicant names/emails in administrative search query strings are not written to request logs. Application error logs include only exception class names; SQLAlchemy hides bound parameters.

For tests or embedding:

```python
from backend.app import create_app
from backend.config import Settings

app = create_app(Settings(
    app_env="test",
    database_url="sqlite:///./var/test.sqlite",
    public_base_url="http://testserver",
    admin_bootstrap_token="a-long-test-only-bootstrap-token",
    rate_limit_enabled=False,
))
```

Use FastAPI `TestClient` as a context manager so startup migrations run. The app exposes `app.state.settings`, `engine` and `session_factory` for integration verification. Development/test OpenAPI JSON is available at `/api/openapi.json`. Production API documentation endpoints are disabled.

## Authentication and authorization

Passwords use Argon2id. A session contains a high-entropy opaque token in a Secure (production), HttpOnly, SameSite=Lax cookie; only the token hash is stored in PostgreSQL. Admin sessions expire after 8 hours; candidate sessions after 7 days. Roles and account activation are checked server-side for every protected request.

Argon2 keeps its 64 MiB memory cost. A shared process-wide admission guard allows at most two simultaneous hash/verification operations across all routes and the recovery helper. Additional attempts receive HTTP 503 `server_busy` and `Retry-After: 3`; they do not queue expensive work. Use one application worker on a 512 MiB service: the admission limit is per process, so multiple workers would multiply the memory budget.

All mutations require a matching `Origin`, with same-origin `Referer` accepted as a fallback. Authenticated mutations additionally require `X-CSRF-Token`, provided by the session/login response. Cross-origin requests are rejected; the service does not enable CORS. Password changes revoke other sessions. Candidate deactivation and deletion revoke that candidate's sessions immediately.

Login, setup, registration, enquiries, password changes, document uploads and applications use database-backed fixed-window rate limits, so counters survive worker restarts. Login limits apply separately to account identifiers and client addresses. Identifiers in rate-limit rows are hashed. Expired counters are pruned during rate-limit checks.

## Password recovery without SMTP

There is no email-based password reset or notification promise. `email_enabled` remains `false`. A signed-in user can change a password with the current password. An authorized server operator can recover an existing account using a private interactive server terminal:

```bash
python -m backend.manage reset-admin-password --email admin@example.com
python -m backend.manage reset-candidate-password --email candidate@example.com
```

The CLI prompts twice with hidden input, accepts no password command-line argument or redirected input, refuses nonexistent accounts, changes no role, revokes all sessions for that account and records an audit event. It does not create accounts or reactivate a disabled candidate. Verify a candidate's identity through the company's support process before using operator recovery. An actual recovery is an operational action; running `--help` is safe for verification.

## Durable private uploads

Résumés and photos are stored as private database binary objects. Database backups therefore include file contents and their application relationships. Nothing depends on a Render ephemeral upload directory, and there is no static uploads route.

Limits are 8 MiB for PDF/DOCX résumés and 2 MiB for JPEG/PNG photos. Each candidate has a maximum of 20 retained files and 64 MiB in total. HTTP bodies are bounded (9 MiB for the multipart upload route, 256 KiB otherwise), and upload streams are read in bounded chunks. Candidate row locks serialize quota/snapshot decisions on PostgreSQL.

PDF validation parses the catalog/page tree, rejects encrypted or excessive-complexity documents and detects embedded scripts, automatic actions and file attachments. DOCX validation bounds archive expansion, parses XML and rejects macros, OLE/active content and externally loaded relationships. Ordinary HTTP/HTTPS/mailto hyperlinks remain allowed. Photos are decoded, pixel-limited, re-encoded as JPEG, resized to at most 1600×1600 and stripped of original metadata. SVG/HTML and executable uploads are not accepted. These are file-format controls, not an antivirus service.

`GET /api/files/{id}` always checks the current session: only the owner or an administrator may read the file. Résumés use attachment disposition; sanitized images may display inline. Responses are no-store and nosniff. File metadata queries do not fetch binary data because the binary column is deferred.

Applying snapshots the candidate's current résumé/photo and the job's title/location. Replacing a profile file removes its previous version only when no application references it. A candidate cannot delete an attachment referenced by an existing application. Deleting the entire candidate through administration removes the account, sessions, applications and private files in one transaction.

## Schema and migrations

`python -m backend.migrate` and application startup invoke the same idempotent migration runner. The current schema version is **2**. Version 1 creates tables and default company settings; version 2 adds `jobs.country_code` with `RU` as the default for the original Russian deployment. The country field validates ISO 3166-1 alpha-2 identifiers and is editable per job. The migration preserves existing records. Unknown schema versions stop startup instead of guessing a migration.

Run migrations once as a pre-deploy step before starting workers; do not run concurrent migration processes. Back up the database before any future schema change. The initial implementation uses explicit reviewed SQL for its single additive upgrade; future schema changes must add a versioned, reviewed migration rather than relying on `create_all` to modify columns.

## Operational behavior

- `/healthz` returns HTTP 200 only after a database query succeeds; failed database health returns 503.
- Admin/job/candidate/application/enquiry/settings routes follow `docs/API_CONTRACT.md`. Job deletion closes and soft-deletes the vacancy, preserving application snapshots. Candidate deletion is an explicit full deletion.
- Only published, nonexpired, nondeleted jobs are public. Both language titles/descriptions are required to publish. City and a valid country code are stored per job; salary bounds are validated.
- Internal candidate/application notes are omitted from every candidate response. Audit entries record action, entity reference and administrator name; they contain no résumé, password or application message.
- The browser root detects weighted Russian/English preferences and honors an explicit language cookie; other languages fall back to Russian. Explicit `/ru/` and `/en/` URLs remain authoritative.
- Public pages receive server-rendered content, localized metadata, canonical/hreflang URLs and public-only sitemaps. Production job details contain JobPosting JSON-LD with a CSP hash; private pages and all non-production pages are noindex. Locations exist only where current public vacancies exist; no empty bulk doorway pages are generated.
- Placement vacancies use Google's documented `hiringOrganization.name = "confidential"` because this model does not collect a disclosed client employer. AKBER IMPEX is the publishing agency, not automatically the employer. Country is visible in vacancy details; for remote roles it defines eligible applicant residence. Administrators should publish complete, verified role details.
- Closed/deleted/expired jobs are removed from public APIs and sitemap and return 404 at their public detail URL. Search engine indexing/rankings are not guaranteed.

The root integration suite uses synthetic people and documents only. Before accepting real applicants, activate durable production PostgreSQL, set verified company/support contact details, create the live administrator, establish database backup/restore procedures and apply the deployment's data-hosting/privacy decisions. Production operations and provider plan selection are documented in the root deployment guide.
