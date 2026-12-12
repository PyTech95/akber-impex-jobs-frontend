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
| News and articles, each with its own page | `/ru/news`, `/ru/news/:slug` |
| Reviews, with a "Leave a review" form | `/ru/reviews` |
| About, Contact, Privacy | `/ru/about`, `/ru/contact`, `/ru/privacy` |
| Candidate sign in, registration, account | `/ru/login`, `/ru/register`, `/ru/account` |

**On every page**

- Top bar with the phone, working hours, "Request a call" and "Send a request"
- A request window (call me back / request staff) and a floating call button
- Share buttons on vacancies and articles (VK in Russian, WhatsApp in English)
- A short notice about data kept on the visitor's device
- Motion: blocks fade up as they scroll into view, pages fade in, the sticky
  header lifts off with a shadow, and on the home page the map draws the
  India → Russia route with a light travelling along it. The code is in
  `frontend/src/lib/motion.js` and the "Motion" part of `site.css`. Nothing
  is hidden without scripts, and all of it is switched off for visitors whose
  device asks for reduced motion
- Footer credit: "Design and development by pytechdigital.com"

**Home page blocks**, in order: hero with the India → Russia map and the
company's ratings · numbers · client logos · services · departments ·
vacancies · candidates · why hiring abroad alone is hard · for employers ·
selection funnel · guarantees · request band · video · products · placed ·
visa · reviews · news · FAQ · contact.

Every block that states a fact about the company — ratings, the company's own
numbers, client logos, guarantees, video, reviews, news, team, social links —
is filled in the admin panel and **stays hidden while it is empty**. Nothing
of that kind is hard-coded.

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
- Messages: contact form, employer requests, product enquiries and call-back
  requests
- Reviews, clients, team: add, edit, order, hide, with photos and logos.
  A review sent from the website arrives hidden with a "From the website"
  tag and is shown only after the admin switches it on
- News and articles: Russian and English text, category, date, cover, page
  address; simple formatting (`## ` heading, `- ` list item, blank line
  between paragraphs)
- Site content: contact details, About text, home page photo, the company's
  numbers, ratings on review platforms, guarantees, video link (RuTube,
  VK Video or YouTube), social networks (VK, MAX, Dzen, TenChat), visa
  stages, FAQ
- Admin interface in Russian and English

**Candidate accounts**

- Registration, profile, resume and photo upload
- One-click application with the profile resume, and application status
- Resume builder: the filled-in profile downloads as a PDF in English or
  Russian (**Account → Resume and photo**)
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
departments, 8 vacancies, 12 candidate profiles (8 available, 4 placed) and
sample content for the new blocks: 2 reviews, 4 client tiles, 3 team members
and 3 articles (`backend/app/content_data.py`). Everything sample carries a
"Demo / Sample" tag on the website, and the sample reviews, clients and team
say in their own text that they are placeholders.
**Admin → Overview → Delete sample data** removes them all before launch;
departments stay.

### Starter articles

The three articles in `backend/app/content_data.py` are real texts written
for this site. On a site that runs without demo data they are added once to
an empty news list as **hidden drafts**: read each one in **Admin → News and
articles** and switch it on, or delete it. The News section and the News links
appear on the website with the first published article.

### Product catalogue

With `SEED_PRODUCTS=true` an empty catalogue is filled once with the product
list the client supplied (`backend/app/catalog_data.py`): 7 categories and 54
products in Russian and English. This is real content, not sample data, so it
is not tagged and not removed by "Delete sample data". Photos are added in
**Admin → Products**. A category whose products have no photos is shown as a
compact list; once a product has a photo, that category is shown as picture
cards. Product and category photos are public only while the item is shown on
the website.

## Search engines (SEO)

The site is a React app, so the server (`backend/app/seo.py`) prepares every
address for search engines before the page is sent:

- **Head of every page**: its own title and description, canonical address,
  `hreflang` links between the Russian and English versions, Open Graph tags
  with a preview picture (`frontend/public/og.jpg`), and structured data
  (the company on every page; `JobPosting` on a vacancy, `FAQPage`, `Article`,
  breadcrumbs).
- **Page text as HTML**: the heading, the text, and the lists of vacancies,
  products or articles are inside the page that the server sends, so a robot
  that does not run scripts still reads them. In a browser React replaces
  that block at once.
- **Right answer codes**: 404 for an address, vacancy, article or product
  category that does not exist; `/` goes to `/ru` or `/en` (the visitor's own
  choice, then the browser language, then Russian); an address with a slash
  at the end goes to the one without.
- **`/sitemap.xml`** lists every public page in both languages with the open
  vacancies, product categories and published articles; **`/robots.txt`**
  names it and closes the admin panel, the private API and personal pages.
- **Not offered to search engines**: a candidate's own page, the account,
  sign-in and registration pages, the admin panel.
- **Product categories** have their own addresses: `/ru/products/spices`,
  `/ru/products/rice` and so on. The address part is made once from the
  English name and does not change when the category is renamed.

**Admin → SEO and analytics** holds everything that changes without a
developer:

- verification codes for Yandex Webmaster and Google Search Console (paste
  the code or the whole meta tag);
- the Yandex Metrica counter number and, if wanted, a Google Analytics 4 ID;
- an own title and description for every main page, in Russian and English.
  An empty field means the built-in text from `PAGE_TEXT` in `seo.py`.

Visitor counters are loaded only after the visitor agrees in the notice at
the bottom of the page; the Privacy page names the service and has a switch
to withdraw the consent. Session recording (Webvisor) is off. Google
Analytics sends visitor data outside Russia: for a Russian company that
needs a notice to Roskomnadzor and carries a risk of fines, so the field is
empty by default and should be filled only after a lawyer has agreed.

Goals sent to the counters when a form is sent (create goals of the type
"JavaScript event" with these names in Metrica): `lead_callback`,
`lead_employer`, `lead_contact`, `lead_product`, `job_apply`, `review_sent`.

Google Search Console is confirmed in two ways that must both stay in place:
the file `frontend/public/googlef824a011927ad187.html` and the code in
`DEFAULT_SETTINGS["seo_google_verification"]`.

**Deployment tools.** `ops/vps-updater` and `ops/live-update` compare `/ru`,
`/en` and `/admin` byte for byte with the built `index.html`. Their requests
(curl with the header `Cache-Control: no-cache`) therefore get the untouched
file; see `_deploy_check` in `backend/app/main.py`. To see what a search
robot gets, ask without that header: `curl -s https://akberimpex.ru/ru`.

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
| `SITE_URL` | Public address of the website, used in canonical links, the sitemap and link previews (default `https://akberimpex.ru`) |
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
    content_data.py  sample reviews, clients and team (demo only), starter articles
    seed.py          first admin account, demo data
    seo.py           what search engines get: head tags, page text, sitemap, robots.txt
    routers/
      public.py      site data, vacancies, profiles, apply, messages
      auth.py        register, login, change password
      me.py          candidate account
      admin.py       admin panel API
      catalog.py     product catalogue (public page and admin management)
      content.py     reviews, clients, team, news (public pages and admin)
  assets/fonts/      DejaVu fonts for the PDF (Cyrillic)
  tests/             API tests
  run_demo.py        preview with an in-memory database
frontend/
  src/
    App.jsx          routes and language handling
    i18n/            ru.js, en.js, language detection
    lib/             API client, auth, site data, formatting,
                     head.js (search-engine tags), stats.js (visitor counters)
    components/      header, footer, cards, forms, request window, widgets
    pages/           public pages and candidate account
                     (HomeSections.jsx holds the home page blocks)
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
- Reviews, client logos, numbers, ratings and guarantees must be real:
  publish a client's logo or review only with their agreement, copy ratings
  from the review platform as they are, and write only guarantees the
  company puts in its contracts.
- Check with the client where candidates' personal data has to be hosted
  before choosing the hosting region.
- Set a strong `JWT_SECRET` and admin password, and serve the site over HTTPS.
- Recommended additions for production: email notifications for new
  applications (SMTP), email verification for candidate accounts, rate
  limiting on the public forms and login, and pre-rendering for search
  engines (the site is a single-page app).
