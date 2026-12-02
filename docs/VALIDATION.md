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

## Published CI verification

GitHub Actions run [46955452800](https://github.com/PyTech95/akber-impex-jobs-frontend/actions/runs/46955452800)
completed successfully for release-code commit
`de854fdaebe198e20aad5baaf2d882467ee92014`:

- The SQLite job passed all 27 Python tests, all 34 JavaScript UI tests, and
  frontend syntax checks.
- The PostgreSQL 17 job passed all 27 Python tests. The workflow cases use a
  dedicated PostgreSQL test database with a new schema per case; migration and
  rendering edge cases retain their isolated SQLite fixtures.

The first PostgreSQL CI attempt stopped before test execution because its Docker
health-check arguments used single quotes. Double-quoted arguments fixed the
runner configuration; the successful run exercised the real PostgreSQL container.

## Deployment verification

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

## Selected handoff

The owner subsequently selected GitHub-only source delivery with direct VPS
deployment and an in-conversation interface preview. Render provisioning is no
longer the requested next step. No paid resource was created or activated.
`docs/VPS_DEPLOYMENT.md` now covers the selected server deployment route.

The offline review reuses the actual public/admin HTML, styles and scripts with
synthetic in-memory records. It is separate from production authentication and
persistence. No review data, selected files or form values are sent to an API.
Browser checks of the conversation sandbox verified RU/EN switching, candidate
profile edits appearing in the admin view, admin navigation and a 390 px mobile
layout without horizontal overflow. Native form submission is translated to local
UI events because the conversation sandbox does not permit form navigation.
