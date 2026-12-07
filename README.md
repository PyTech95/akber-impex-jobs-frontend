# AKBER IMPEX — recruitment website

Recruitment website for AKBER IMPEX (India → Russia placements) with an admin
panel and candidate accounts.

- **Frontend:** React 18 + Vite + React Router (`frontend/`)
- **Backend:** Python + FastAPI (`backend/`)
- **Database:** MongoDB (resumes and photos are stored in MongoDB GridFS)

## What is included

**Public website** (Russian by default, English switch in the header)

| Page | Address |
| --- | --- |
| Home | `/ru`, `/en` |
| Vacancies, with search by keyword, city and department | `/ru/jobs` |
| Vacancy page with an application form and resume upload | `/ru/jobs/:id` |
| Candidate profiles published by the admin | `/ru/candidates` |
| Candidate page with a "Request this candidate" form | `/ru/candidates/:id` |
| Already placed | `/ru/placed` |
| Visa and relocation, India → Russia | `/ru/visa` |
| For employers, with a staffing request form | `/ru/employers` |
| Products: every category and product on one page, with an enquiry form | `/ru/products` |
| About, Contact, Privacy | `/ru/about`, `/ru/contact`, `/ru/privacy` |
| Candidate sign in, registration, account | `/ru/login`, `/ru/register`, `/ru/account` |

**Language**

- `/` opens in the visitor's browser language: Russian browser → `/ru`,
  English browser → `/en`, any other language → Russian.
- The RU / EN switch in the header changes the language and is remembered for
  the next visit (it then wins over the browser language).
- Logic: `frontend/src/i18n/index.jsx` (`detectLang`). Interface texts:
  `frontend/src/i18n/ru.js` and `en.js`.

**Admin panel** — `/admin`

- Overview with counters, latest applications and messages
- Candidates: add, edit, delete; upload and download resume and photo;
  download the profile as PDF (RU or EN) or the complete profile as a ZIP
  (PDF + resume + photo); export the list to CSV
- Website placement per candidate: *Hidden*, *Candidate profiles* or
  *Already placed*, plus "Show on home page"
- Departments (Manpower, Digital & IT, ...): create, edit, order, hide
- Products: categories (Vegetables, Fruits, Spices, ...) and the products in
  each, with photos; add, edit, reorder, hide, delete
- Vacancies: create, edit, publish, close, mark as urgent
- Applications from the website: status, resume download, link to the profile
- Messages: contact form, employer requests and product enquiries
- Site content: contact details, About text, home page photo, visa stages, FAQ
- Admin interface in Russian and English

**Candidate accounts**

- Registration, profile, resume and photo upload
- One-click application with the profile resume, and application status
- Visitors without an account can still apply with a form and a resume

Everyone who applies becomes a candidate profile in the admin panel (hidden
from the website until the admin publishes it). The public website never shows
a candidate's email, phone, resume or internal notes.

## Quick preview without MongoDB

```bash
cd frontend && npm install && npm run build
cd ../backend
pip install -r requirements-dev.txt
python run_demo.py
```

Open http://localhost:8000. This uses an in-memory database: all data is lost
when you stop it. The admin email and a temporary password are printed in the
console.

## Local development

Requirements: Python 3.10+, Node 20+, MongoDB (local or MongoDB Atlas).

```bash
# 1. Backend
cd backend
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # then edit .env
uvicorn app.main:app --reload --port 8000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev                                            # http://localhost:5173
```

In development Vite forwards `/api` to `http://localhost:8000`, so
`VITE_API_URL` can stay empty.

### Admin login

On the first start the backend creates the admin account from
`ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`. If `ADMIN_PASSWORD` is
empty, a random password is generated and printed once in the server log.
Change the password afterwards in **Admin → Settings**.

### Demo data

With `SEED_DEMO_DATA=true` an empty database is filled once with 7
departments, 8 vacancies and 12 candidate profiles (8 available, 4 placed).
Demo vacancies and profiles carry a "Demo / Sample" tag on the website.
**Admin → Overview → Delete sample data** removes them all before launch;
departments stay.

### Product catalogue

With `SEED_PRODUCTS=true` an empty catalogue is filled once with the product
list the client supplied (`backend/app/catalog_data.py`): 7 categories and 54
products in Russian and English. This is real content, not sample data, so it
is not tagged and not removed by "Delete sample data". Photos are added in
**Admin → Products**. A category whose products have no photos is shown as a
compact list; once a product has a photo, that category is shown as picture
cards. Product and category photos are public only while the item is shown on
the website.

## Environment variables

Backend (`backend/.env`, see `.env.example`):

| Variable | Purpose |
| --- | --- |
| `MONGO_URL` | MongoDB connection string |
| `DB_NAME` | Database name (default `akber_impex`) |
| `JWT_SECRET` | Long random string used to sign login tokens |
| `JWT_EXPIRE_HOURS` | Login lifetime (default 72) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin account |
| `CORS_ORIGINS` | Frontend address(es), comma-separated |
| `SEED_DEMO_DATA` | `true` / `false` |
| `SEED_PRODUCTS` | `true` / `false`: load the client's product list once into an empty catalogue |
| `MAX_RESUME_MB`, `MAX_PHOTO_MB` | Upload limits (default 5) |

Frontend (`frontend/.env`):

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Backend address when it is hosted separately; empty otherwise |

## Deployment

**Option A — two services (static frontend + API)**

1. *Database:* create a MongoDB Atlas cluster and copy its connection string.
2. *Backend* (for example a Render web service): root directory `backend`,
   build command `pip install -r requirements.txt`, start command
   `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Set the environment
   variables from the table above; `CORS_ORIGINS` must contain the frontend
   address.
3. *Frontend* (for example Netlify or a Render static site): base directory
   `frontend`, build command `npm install && npm run build`, publish directory
   `dist`, and `VITE_API_URL` set to the backend address. For Netlify the
   single-page-app rewrite is already in `frontend/public/_redirects`; on other
   static hosts add a rewrite of `/*` to `/index.html`.

**Option B — one service (VPS)**

Build the frontend (`npm run build`). If `frontend/dist` exists next to
`backend`, the API serves the website too, so one `uvicorn` process behind
nginx is enough. `CORS_ORIGINS` and `VITE_API_URL` are then not needed.

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
pytest                      # API tests on an in-memory database

cd ../frontend
npm run check:i18n          # RU and EN dictionaries have the same keys
```

## Project structure

```
backend/
  app/
    main.py          FastAPI app, CORS, optional serving of the built site
    config.py        settings from environment variables
    db.py            MongoDB + GridFS helpers
    security.py      password hashing, JWT, admin/candidate role checks
    storage.py       upload validation, file storage
    pdf.py           candidate profile PDF (RU / EN)
    schemas.py       request models
    defaults.py      default site texts and demo data
    catalog_data.py  the client's product list, loaded once
    seed.py          first admin account, demo data
    routers/
      public.py      site data, vacancies, profiles, apply, messages
      auth.py        register, login, change password
      me.py          candidate account
      admin.py       admin panel API
      catalog.py     product catalogue (public page and admin management)
  assets/fonts/      DejaVu fonts for the PDF (Cyrillic)
  tests/             API tests
  run_demo.py        preview with an in-memory database
frontend/
  src/
    App.jsx          routes and language handling
    i18n/            ru.js, en.js, language detection
    lib/             API client, auth, site data, formatting
    components/      header, footer, cards, forms
    pages/           public pages and candidate account
    admin/           admin panel
    styles/site.css  brand styles (colours and Manrope from akberimpex.ru)
```

## Before going live

- Delete the sample data and add real vacancies, profiles and contact details
  (Admin → Site content). Empty contact fields are not shown on the website.
- Review the default texts written for this build: the visa stages, the FAQ,
  the About text and the privacy policy (`frontend/src/i18n/*.js`, key
  `privacy`). They are drafts and should be checked by the company, the
  privacy policy by its lawyer.
- Publish candidate profiles and testimonials only with the candidate's
  consent.
- Check with the client where candidates' personal data has to be hosted
  before choosing the hosting region.
- Set a strong `JWT_SECRET` and admin password, and serve the site over HTTPS.
- Recommended additions for production: email notifications for new
  applications (SMTP), email verification for candidate accounts, rate
  limiting on the public forms and login, and pre-rendering for search
  engines (the site is a single-page app).
