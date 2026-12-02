# AKBER IMPEX — deployment and operations

## Deployment model

One FastAPI service serves the public website, candidate account, admin console,
and API on the same HTTPS origin. PostgreSQL stores accounts, jobs, applications,
audit records, enquiry records, sessions, and private uploaded documents. A
service restart or redeploy must not erase these records.

`render.yaml` proposes a new web service and database. It does not modify the
approved static demo. The Blueprint has no default passwords or real applicant
records. Approve its reviewed infrastructure plan before incurring charges.

| Resource | Initial configuration |
| --- | --- |
| Web | Python 3.12, one worker, 512 MB, plan `0.5c-512mb` |
| Database | PostgreSQL 17, 256 MB, plan `0.1c-256mb`, 5 GB storage |
| Network | Same Render region; database accepts private-network connections only |
| Health | `/healthz` performs a database query |
| Deployment | Pinned dependencies, pre-deploy migration, manual release |

The smallest paid plans are an initial low-volume configuration. Monitor latency,
memory, database size, and connection use as applicant volume grows. Uploads are
bounded per file and per candidate. Database blobs simplify private access and
consistent backup for this initial deployment; larger recruitment volumes should
move attachments to private object storage through a reviewed migration.

Reference pricing reviewed 3 December 2026: web $7/month, database compute
$6/month, database storage $0.30/GB/month. Five GB gives an estimated baseline of
$14.50/month, excluding tax, domain registration, workspace charges, and metered
overages. Recheck the actual Render plan before approval.

Official references:

- https://render.com/pricing
- https://render.com/docs/blueprint-spec
- https://render.com/docs/compute-plans
- https://render.com/docs/free

## First administrator

1. After a healthy deployment, open the new service's `/admin/setup` page.
2. Retrieve `ADMIN_BOOTSTRAP_TOKEN` from that service's Render Environment page.
   Do not paste it into a public issue, repository, URL, or screenshot.
3. Enter the token, administrator name, email, and a unique password with at
   least 12 characters. There is no published or built-in administrator password.
4. The setup endpoint locks after the first administrator is created. Remove
   `ADMIN_BOOTSTRAP_TOKEN` from the runtime environment after setup.
5. Fill in the verified company contact and privacy contact in Admin → Settings.
6. Add real vacancies with both Russian and English content, then publish them.

Applicant email delivery is not configured in this release. In-app status
tracking is supported. Do not tell applicants an email or password reset has
been sent unless a tested mail delivery integration is added.

## Domain and release

- Add the purchased domain to the new Render web service and follow the DNS
  records Render provides. Wait for certificate issuance.
- Set `PUBLIC_BASE_URL` to the final HTTPS origin, without a trailing path, once
  DNS and TLS work. This updates origin validation, canonical links, and sitemap.
- Without a custom domain, the app uses Render's `RENDER_EXTERNAL_URL`.
- Verify Russian and English home pages, login, private uploads, a real vacancy,
  application submission, and admin review on that exact public origin.
- Publish company-approved contact and privacy wording before collecting live
  applicant records. Do not use generated/sample vacancies as real openings.
- Preserve the old approved demo until the new deployment passes these checks.

## Backups and recovery

The PostgreSQL database is the complete persistent data store, including file
bytes. Use Render's paid PostgreSQL backup and point-in-time recovery features;
verify the current retention window in the dashboard. Keep an encrypted logical
export in an access-controlled location before schema changes and important
releases. An export contains candidate personal data and must never enter Git.

To make an authorized logical export from a secure environment with network
access, use `pg_dump --format=custom --no-owner --no-acl --file=backup.dump` with
the standard `PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, and TLS environment
variables configured privately. This avoids placing credentials in shell history.
Use a PostgreSQL client version compatible with the server.

Restore first into a separate database using `pg_restore --no-owner --no-acl`
and a separate empty target. Verify record counts, candidate authentication,
private résumé download, and application status before changing the live app's
connection. Do not run a destructive restore against the current production
database without an explicit recovery decision and a fresh export.

## Monitoring and maintenance

- Check `/healthz`, Render deploy logs, memory, HTTP latency, and database size.
- Alert before database storage is full; automatic storage increases are disabled
  to keep spending deliberate. Uploaded files are not stored on ephemeral disk.
- Keep the repository and Render account protected with MFA.
- Install dependency security updates through a branch, run the full workflow
  suite on SQLite and PostgreSQL, then review and deploy.
- Admin actions write minimal audit events. Internal review notes stay in admin
  responses. Candidate deletion removes the candidate's accounts, sessions,
  uploads, and applications; a deleted job keeps historical application snapshots.
- A code rollback does not roll back database changes. Future schema changes
  require explicit versioned migrations and a documented rollback/restore plan.

## Existing boundaries

- There is no automatic translation service: editors provide both job languages.
- Location pages are derived from real published vacancies. The platform does not
  publish hundreds of fabricated city pages or promise rankings/indexing.
- PDF and DOCX validation reduces unsafe uploads but is not a malware scanning
  service. Staff should use managed document viewers and endpoint protection.
- This is a single-region initial deployment, without a contractual uptime SLA or
  high-availability replica. Scale and recovery objectives should follow traffic.
