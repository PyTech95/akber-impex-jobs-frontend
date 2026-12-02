# Release validation — 3 December 2026

## Completed local checks

- **27 Python integration/edge tests passed.** Recruitment workflows use isolated
  synthetic SQLite databases: bootstrap, registration, jobs, applications, owner
  and admin document access, invalid uploads, consent, CSRF/origin, duplicate
  applications, session revocation, record deletion and persistence across a new
  application instance. Focused cases cover schema migration, metadata escaping,
  production configuration, live-only sitemap/structured data and bounded Argon2
  admission.
- **34 JavaScript virtual-DOM tests passed.** The actual public and admin scripts
  execute with synthetic API fixtures, covering both languages, profile and
  document forms, application submission/withdrawal, admin CRUD/review, failure
  feedback, session expiry, busy responses and unsaved changes.
- JavaScript syntax and Git whitespace checks passed.
- Browser inspection verified the real RU/EN public pages, language switching,
  initial admin setup screen and a synthetic employer enquiry saved through the
  actual API. Its persisted database record was independently confirmed.
- Desktop and 390 px component layouts were visually inspected using the actual
  generated HTML/CSS and inactive synthetic fixtures. Public home, candidate
  profile, vacancy, admin overview, job list and candidate detail had no page
  horizontal overflow. Private workflows were tested through API and virtual DOM
  suites; no real user credentials or applicant records were used.

## Focused review fixes

An independent review identified and resolved literal backslashes breaking HTML
metadata replacement and unbounded concurrent Argon2 memory use on the smallest
web service. The admin password field's DOM construction error was also fixed
and covered by boot tests. Versionless scripts/styles revalidate across releases.

## Deployment verification

GitHub Actions is configured to run the workflow suite with PostgreSQL 17 as
well as SQLite. Results on the published commit must be checked before launch.
The PostgreSQL job uses a dedicated test database and a new schema per workflow
case; migration and rendering edge cases retain their isolated SQLite fixtures.

The production Render web service/database have not been activated by this local
validation. Final launch requires approval of the reviewed paid resource plan,
healthy deployment, initial administrator setup, company-approved public contact
and privacy information, and checks on the final HTTPS origin. Mail delivery and
custom domain DNS are not configured by source code alone.

The first Render planning attempt returned `need_payment_info` for both proposed
resources. The Blueprint record exists, but it has no provisioned resources and
no applied sync. Add the account owner's billing information after approving the
new recurring hosting cost, then re-plan and review the resulting changes before
activation. The existing static demo remains on its original main commit.
