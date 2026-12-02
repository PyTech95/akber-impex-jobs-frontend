# AKBER IMPEX recruitment platform — implementation contract

This upgrades the approved pine-green Russian demo into a bilingual same-origin web application. Keep the original `main` deployment unchanged until this branch is ready. Repository: PyTech95/akber-impex-jobs-frontend. Branch: feature/recruitment-platform.

## Ownership
- Backend agent: `backend/`, `requirements.txt`, migrations, backend implementation documentation.
- Public frontend agent: `dist/index.html`, `dist/app.js`, `dist/styles.css`, optional `dist/i18n.js` and public-only JS files.
- Admin frontend agent: `dist/admin.html`, `dist/admin.js`, `dist/admin.css` only. Keep it independent from public CSS/JS.
- Root: integration tests, deployment files, root README, packaging, source publication, hosting.
- Do not commit, push, create resources, or modify another agent's files. Communicate contract changes promptly.

## Backend/runtime
FastAPI with SQLAlchemy, PostgreSQL in production, SQLite only for local development/tests. The server serves both frontend and API on one origin. Store restricted upload bytes in the database (bounded files) so no uploaded document depends on an ephemeral Render filesystem. Never expose uploads as static files. No default admin password or seeded published vacancies.

`GET /healthz` => {status:"ok", database:"ok"} after checking DB.
Public HTML paths: `/ru/`, `/en/`, `/{lang}/jobs`, `/{lang}/jobs/{slug}`, `/{lang}/account`, `/{lang}/login`, `/{lang}/register`, `/{lang}/employers`, `/{lang}/privacy`, `/{lang}/locations/{city_slug}`. `/` redirects according to explicit `akber_language` cookie, otherwise weighted Accept-Language ru/en; fallback Russian. Language URL is authoritative. Frontend language switch preserves the current logical path and writes cookie + localStorage preference.
Admin HTML paths `/admin`, `/admin/login`, `/admin/setup` all serve admin.html. API authorization always enforced regardless of HTML availability.
Assets absolute-root URLs. Public source contains no private company identifiers, full residential address, credentials or real applicants.

## Conventions/security
All IDs are strings. JSON lists: {items:[], total:number, page:number, page_size:number}. GET list params `q`, `page`, `page_size` (max 50), plus documented filters. Timestamps ISO UTC.
Error body: {error:{code:string,message:string,fields?:object}}. Map `code` to RU/EN in the UI; show useful fallback text. Validation 422, auth 401, role/CSRF 403, missing404, conflict409, throttle429.
Authentication: opaque server-side sessions in HttpOnly SameSite=Lax cookies, Secure in production; password Argon2/scrypt hash. Session id stored hashed. Role is loaded server-side. `X-CSRF-Token` required for authenticated POST/PATCH/DELETE; fetch it from session/login response. JSON unauthenticated mutations require same-origin checks. Rate-limit login/register/setup/enquiries/uploads. Never log passwords, tokens, résumé bytes or applicant fields. Include no-store on private API/files, nosniff, safe CSP/frame denial. Render source secrets must come from environment.

## Authentication
- GET `/api/auth/session` => {user:null|User, csrf_token:null|string}.
- POST `/api/auth/register` {name,email,password,preferred_language,consent:true} => session response, 201. Candidate role only.
- POST `/api/auth/login` {email,password} => session response.
- POST `/api/auth/logout` => {ok:true}.
- POST `/api/auth/change-password` {current_password,new_password} => {ok:true}; invalidate other sessions.
- GET `/api/config` => {company:{name,city,contact_email,contact_phone,website_url,privacy_email},setup_required:boolean,email_enabled:boolean,registration_enabled:boolean,application_uploads:{resume_max_mb:8,photo_max_mb:2}}.
- POST `/api/setup` {token,name,email,password} => first admin session response. Enabled only while zero admins exist and ADMIN_BOOTSTRAP_TOKEN is configured. Constant-time verification, throttle. No token in URL.
- User: {id,name,email,role:"admin"|"candidate",preferred_language,active,created_at}.
- Reset-password UI must not pretend to send email if SMTP is not configured. Basic password change + admin candidate creation are required; an SMTP-backed reset flow is optional only if fully implemented.

## Job records
Job: {id,slug,title_ru,title_en,description_ru,description_en,requirements_ru,requirements_en,city,city_slug,category,employment_type,remote_mode,salary_min:null|number,salary_max:null|number,currency:"RUB"|"USD"|"EUR"|"INR",status:"draft"|"published"|"closed",created_at,updated_at,valid_until:null|string,applications_count?:number}.
`employment_type`: full_time, part_time, contract, temporary. `remote_mode`: onsite, hybrid, remote. Content plain text; never render input as HTML. Both language titles/descriptions required to publish. Minimum salary cannot exceed maximum.

`country_code`: normalized, validated ISO 3166-1 alpha-2 code, default RU. Editable in the job editor; used for the displayed work location and JobPosting country/remote eligibility. Do not infer country from salary currency.
- GET `/api/jobs` filter `q`, `city`, `category`, `employment_type`, `remote_mode`; published, nonexpired, nondeleted only.
- GET `/api/jobs/{slug}` => Job; same visibility rules.
- GET `/api/meta` => {cities:[{name,slug,count}],categories:[string],employment_types:[string],remote_modes:[string]}.
- GET `/api/admin/jobs` all nondeleted jobs, optional status filter.
- POST `/api/admin/jobs` => Job (201); PATCH `/api/admin/jobs/{id}` => Job; DELETE => {ok:true}. Remove publicly; preserve application job snapshots.

## Candidate profile and private uploads
Profile: {id,user_id,name,email,phone,city,headline,experience,skills,preferred_language,resume:null|FileInfo,photo:null|FileInfo,created_at,updated_at,admin_notes?:string,active?:boolean}.
FileInfo: {id,kind:"resume"|"photo",filename,mime_type,size,url:"/api/files/{id}"}.
- GET `/api/candidate/profile` => Profile.
- PATCH `/api/candidate/profile` {name,phone,city,headline,experience,skills,preferred_language} => Profile. Email changes not supported implicitly.
- POST `/api/candidate/files` multipart {kind,file} => FileInfo, updates current profile attachment. Resume PDF/DOCX <=8MiB; photo JPEG/PNG <=2MiB. Validate signatures/structure, filename sanitize, re-encode image and strip EXIF. Return clear validation codes. Preserve older resume if referenced by an application. Bound upload counts/total storage.
- DELETE `/api/candidate/files/{id}` only own unreferenced file => {ok:true}; reject409 if application uses it.
- GET `/api/files/{id}` only owning candidate or admin, never anonymous/other candidate. Resume attachment, photos safe image MIME; no-store/nosniff. Do not serve uploaded HTML/SVG or execute any uploaded file.

## Applications
Application: {id,candidate_id,job_id,job_title_ru,job_title_en,job_city,status,message,resume:FileInfo,photo:null|FileInfo,created_at,updated_at,candidate?:Profile,admin_notes?:string}. Candidate serialization NEVER exposes admin_notes.
Statuses: new, reviewing, shortlisted, interview, offered, hired, rejected, withdrawn.
- POST `/api/candidate/applications` {job_id,message,consent:true} => Application (201). Require existing profile resume, published/nonexpired job; unique candidate/job; record consent version/time.
- GET `/api/candidate/applications` => paginated own applications.
- PATCH `/api/candidate/applications/{id}/withdraw` => Application; ownership enforced.
- GET `/api/admin/applications` filters status,job_id,q.
- GET `/api/admin/applications/{id}` => detailed Application with candidate & attachments.
- PATCH `/api/admin/applications/{id}` {status,admin_notes} => Application.

## Candidate administration
- GET `/api/admin/candidates` => paginated Profiles; filters q.
- GET `/api/admin/candidates/{id}` => Profile plus `applications:[]`.
- POST `/api/admin/candidates` {name,email,password,phone,city,headline,experience,skills,preferred_language} => Profile (201). Admin explicitly chooses initial password >=12 chars. Never return password. New account may then sign in and change it.
- PATCH `/api/admin/candidates/{id}` {name,phone,city,headline,experience,skills,preferred_language,admin_notes,active} => Profile. Cannot edit admin accounts here.
- DELETE `/api/admin/candidates/{id}` => {ok:true}; removes candidate, sessions, private uploads and applications; protected admin route, explicit UI confirmation naming candidate.

## Employer / contact enquiries
Enquiry: {id,type:"employer"|"general",name,company,email,phone,role,city,message,status:"new"|"contacted"|"closed",admin_notes,created_at}.
- POST `/api/enquiries` {type,name,company,email,phone,role,city,message,consent:true} => {id,created_at},201. Employer requires company and role. Rate-limit and honeypot optional hidden website field.
- GET `/api/admin/enquiries` filters status,type,q.
- PATCH `/api/admin/enquiries/{id}` {status,admin_notes} => Enquiry.
- DELETE `/api/admin/enquiries/{id}` => {ok:true}; confirmation in UI.

## Admin overview / settings / audit
- GET `/api/admin/overview` => {jobs_total,jobs_published,candidates_total,applications_total,enquiries_new,applications_by_status:{},recent_applications:[]}.
- GET `/api/admin/settings` => company object (same shape as config.company).
- PATCH `/api/admin/settings` company fields => company object. Validate email/URL, plain text, empty contacts allowed; UI hide absent contacts.
- GET `/api/admin/audit` => paginated {id,action,entity_type,entity_id,actor_name,created_at}; don't store raw applicant data in audit.

## Frontend acceptance
RU and EN throughout including forms/errors/statuses/admin. A functional language selector, browser-aware root fallback, manual preference retained. Approved pine/white/Manrope visual identity and illustrative handshake photo. No fake metrics, employers, guarantees, live sample jobs, salary ranges or sent-success without API success. Empty jobs should show honest useful empty state. Candidate registration/login/profile/upload/apply/application history; employer real enquiry flow; admin first-run setup/login, CRUD jobs/candidates, review/filter applications & private files, status + notes, enquiries, company settings, logout. Accessible focus, error/status regions, mobile navigation/tables, min 16px inputs/body, destructive confirmations, loading/empty/failure states. All user strings escaped/rendered via textContent. APIs must work independently of UI restrictions.

## Deployment and QA
Root will supply deployment docs/blueprint and meaningful integration tests. Require production DATABASE_URL, APP_ENV=production, PUBLIC_BASE_URL, strong bootstrap token (until first admin) and secure cookies. Local .env and SQLite never committed. No public database connection strings or credentials. Production publication must not silently create a paid subscription or rely on a temporary free DB for real applicant data.
