"""Bilingual HTML, crawlable vacancy content, canonical URLs and selective sitemaps."""
import base64
import hashlib
from html import escape
import json
import re
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, PlainTextResponse, RedirectResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .dependencies import database
from .job_routes import visible_jobs
from .models import Job
from .serializers import company_json, iso

router = APIRouter()
PUBLIC_PATHS = {"", "jobs", "employers", "privacy", "account", "login", "register"}
PRIVATE_PATHS = {"account", "login", "register"}
META = {
    "ru": {
        "": ("Кадровое агентство и подбор персонала", "Подбор персонала, вакансии и карьерные консультации. Создайте профиль, отправьте резюме или оставьте заявку на подбор сотрудников."),
        "jobs": ("Вакансии", "Актуальные вакансии: поиск по городу, сфере деятельности и формату работы. Отправьте резюме и отслеживайте свой отклик в личном кабинете."),
        "employers": ("Подбор персонала для работодателей", "Расскажите о вашей компании и открытой позиции. Команда по подбору персонала рассмотрит заявку и обсудит следующие шаги."),
        "privacy": ("Конфиденциальность и персональные данные", "Как обрабатываются профиль соискателя, резюме, отклики и заявки работодателей."),
        "account": ("Личный кабинет", "Профиль, документы и отклики на вакансии."),
        "login": ("Вход в личный кабинет", "Войдите в свой аккаунт соискателя."),
        "register": ("Регистрация соискателя", "Создайте профиль соискателя для отправки резюме и отслеживания откликов.")},
    "en": {
        "": ("Recruitment and career consulting", "Recruitment, vacancies and career consulting. Create your candidate profile, submit a résumé or request recruitment support for your company."),
        "jobs": ("Current vacancies", "Browse current jobs by location, sector and working arrangement. Submit your résumé and track applications in your candidate account."),
        "employers": ("Recruitment for employers", "Tell us about your company and your hiring needs. Our recruitment team will review your request and discuss the next steps."),
        "privacy": ("Privacy and personal data", "How candidate profiles, résumés, job applications and employer enquiries are handled."),
        "account": ("Candidate account", "Your profile, documents and job applications."),
        "login": ("Sign in", "Sign in to your candidate account."),
        "register": ("Create a candidate account", "Create your candidate profile to submit a résumé and track applications.")}}


def origin(request):
    return request.app.state.settings.public_base_url or str(request.base_url).rstrip("/")


def best_language(request):
    explicit = request.cookies.get("akber_language")
    if explicit in {"ru", "en"}:
        return explicit
    choices = []
    for index, part in enumerate(request.headers.get("accept-language", "").split(",")[:30]):
        language, *parameters = part.strip().split(";")
        language = language.lower().split("-")[0]
        quality = 1.0
        for parameter in parameters:
            if parameter.strip().startswith("q="):
                try:
                    quality = float(parameter.strip()[2:])
                except ValueError:
                    quality = 0
        if language in {"ru", "en"} and 0 < quality <= 1:
            choices.append((quality, -index, language))
    return max(choices)[2] if choices else "ru"


@router.get("/")
def landing(request: Request):
    response = RedirectResponse(f"/{best_language(request)}/", status_code=302)
    response.headers["Vary"] = "Accept-Language, Cookie"
    response.headers["Cache-Control"] = "no-store"
    return response


@router.get("/robots.txt", response_class=PlainTextResponse)
def robots(request: Request):
    if request.app.state.settings.app_env != "production":
        return "User-agent: *\nDisallow: /\n"
    paths = ["/admin", "/api/", "/ru/account", "/en/account", "/ru/login", "/en/login", "/ru/register", "/en/register"]
    return "User-agent: *\n" + "".join(f"Disallow: {path}\n" for path in paths) + f"Sitemap: {origin(request)}/sitemap.xml\n"


@router.get("/sitemap.xml")
def sitemap(request: Request, db: Session = Depends(database)):
    base = origin(request)
    paths = [(path, None) for path in ("", "jobs", "employers", "privacy")]
    jobs = db.scalars(visible_jobs().order_by(Job.created_at.desc()).limit(20000)).all()
    paths.extend((f"jobs/{job.slug}", iso(job.updated_at)) for job in jobs)
    paths.extend((f"locations/{slug}", None) for slug in sorted({job.city_slug for job in jobs}))
    entries = []
    for path, updated in paths:
        alternatives = "".join(f'<xhtml:link rel="alternate" hreflang="{language}" href="{escape(base + "/" + language + "/" + path, quote=True)}"/>' for language in ("ru", "en"))
        for language in ("ru", "en"):
            url = escape(f"{base}/{language}/{path}", quote=True)
            last = f"<lastmod>{updated}</lastmod>" if updated else ""
            entries.append(f"<url><loc>{url}</loc>{last}{alternatives}</url>")
    xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">' + "".join(entries) + "</urlset>"
    return Response(xml, media_type="application/xml")


@router.get("/admin")
@router.get("/admin/login")
@router.get("/admin/setup")
def admin_shell(request: Request):
    path = request.app.state.settings.static_dir / "admin.html"
    if not path.is_file():
        raise HTTPException(503, "Administration interface is not available.")
    return HTMLResponse(path.read_text(encoding="utf-8"), headers={"Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow"})


def structured_job(job, language, company, canonical):
    description = "".join("<p>" + escape(line) + "</p>" for line in (getattr(job, "description_" + language) + "\n" + getattr(job, "requirements_" + language)).splitlines() if line.strip())
    if job.remote_mode == "remote":
        description += "<p>" + ("Страна проживания кандидата для удалённой работы: " if language == "ru" else "Eligible country of residence for remote applicants: ") + job.country_code + ".</p>"
    data = {"@context": "https://schema.org", "@type": "JobPosting", "title": getattr(job, "title_" + language),
            "description": description,
            "datePosted": iso(job.created_at), "identifier": {"@type": "PropertyValue", "name": company["name"], "value": job.id},
            "url": canonical, "employmentType": {"full_time": "FULL_TIME", "part_time": "PART_TIME", "contract": "CONTRACTOR", "temporary": "TEMPORARY"}[job.employment_type],
            "hiringOrganization": {"@type": "Organization", "name": "confidential"},
            "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": job.city, "addressCountry": job.country_code}}}
    if job.valid_until:
        data["validThrough"] = iso(job.valid_until)
    if job.remote_mode == "remote":
        data["jobLocationType"] = "TELECOMMUTE"
        data["applicantLocationRequirements"] = {"@type": "Country", "name": job.country_code}
    # Salary period is deliberately omitted: it is not collected by the job model.
    return data


def server_content(language, path, title, description, jobs, job=None):
    e = escape
    content = f'<section class="section"><div class="container"><h1>{e(title)}</h1><p>{e(description)}</p>'
    if job:
        content += f'<p>{e(job.city)}, {e(job.country_code)} · {e(job.category)}</p><h2>{"Описание вакансии" if language == "ru" else "Job description"}</h2>'
        content += "".join(f"<p>{e(paragraph)}</p>" for paragraph in getattr(job, "description_" + language).splitlines() if paragraph)
        requirements = getattr(job, "requirements_" + language)
        if requirements:
            content += f'<h2>{"Требования" if language == "ru" else "Requirements"}</h2>' + "".join(f"<p>{e(paragraph)}</p>" for paragraph in requirements.splitlines() if paragraph)
        if job.remote_mode == "remote":
            content += '<p>' + ("Страна проживания кандидата для удалённой работы: " if language == "ru" else "Eligible country of residence for remote applicants: ") + e(job.country_code) + ".</p>"
        content += f'<p><a href="/{language}/register">{"Создать профиль и откликнуться" if language == "ru" else "Create a profile to apply"}</a></p>'
    elif jobs:
        content += f'<h2>{"Актуальные вакансии" if language == "ru" else "Current vacancies"}</h2><ul>'
        for item in jobs:
            content += f'<li><a href="/{language}/jobs/{e(item.slug, quote=True)}">{e(getattr(item, "title_" + language))}</a> — {e(item.city)}</li>'
        content += "</ul>"
    content += f'<p><a href="/{language}/jobs">{"Все вакансии" if language == "ru" else "Browse vacancies"}</a> · <a href="/{language}/employers">{"Работодателям" if language == "ru" else "For employers"}</a></p></div></section>'
    return content


def unavailable_page(request, language):
    title = "Страница не найдена" if language == "ru" else "Page not found"
    description = "Эта страница или вакансия больше не доступна. Посмотрите актуальные вакансии." if language == "ru" else "This page or vacancy is no longer available. Browse the current vacancies."
    template = request.app.state.settings.static_dir / "index.html"
    if not template.is_file():
        raise HTTPException(404, "Page not found.")
    content = template.read_text(encoding="utf-8")
    content = re.sub(r'<html\s+lang="[^"]*"', f'<html lang="{language}"', content, count=1)
    content = re.sub(r"<title>.*?</title>", "<title>" + title + " | AKBER IMPEX</title>", content, count=1, flags=re.S)
    content = re.sub(r'(<main\b[^>]*>).*?(</main>)', lambda match: match[1] + server_content(language, "", title, description, []) + match[2], content, count=1, flags=re.S)
    content = content.replace("</head>", '<meta name="robots" content="noindex, nofollow"></head>', 1)
    return HTMLResponse(content, status_code=404, headers={"Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow"})


@router.get("/{language}")
def language_root(language: str):
    if language not in {"ru", "en"}:
        raise HTTPException(404, "Page not found.")
    return RedirectResponse(f"/{language}/", status_code=302)


@router.get("/{language}/{path:path}")
def public_shell(language: str, path: str, request: Request, db: Session = Depends(database)):
    if language not in {"ru", "en"}:
        raise HTTPException(404, "Page not found.")
    if path.endswith("/") and path:
        return RedirectResponse(f"/{language}/{path.rstrip('/')}", status_code=308)
    company = company_json(db)
    job, items = None, []
    if path.startswith("jobs/"):
        job = db.scalar(visible_jobs().where(Job.slug == path[5:]))
        if not job:
            return unavailable_page(request, language)
        title = getattr(job, "title_" + language) + " — " + job.city
        description = " ".join(getattr(job, "description_" + language).split())[:180]
    elif path.startswith("locations/"):
        items = db.scalars(visible_jobs().where(Job.city_slug == path[10:]).order_by(Job.created_at.desc()).limit(30)).all()
        if not items:
            return unavailable_page(request, language)
        title = ("Вакансии: " if language == "ru" else "Jobs in ") + items[0].city
        description = ("Актуальные вакансии и поддержка соискателей: " if language == "ru" else "Current vacancies and candidate support in ") + items[0].city + "."
    elif path in PUBLIC_PATHS:
        title, description = META[language][path]
        if path in {"", "jobs"}:
            items = db.scalars(visible_jobs().order_by(Job.created_at.desc()).limit(12)).all()
    else:
        return unavailable_page(request, language)
    title = title + " | " + company["name"]
    canonical = origin(request) + "/" + language + "/" + path
    html_path = request.app.state.settings.static_dir / "index.html"
    if not html_path.is_file():
        raise HTTPException(503, "Public website is not available.")
    content = html_path.read_text(encoding="utf-8")
    content = re.sub(r'<html\s+lang="[^"]*"', f'<html lang="{language}"', content, count=1)
    content = re.sub(r"<title>.*?</title>", lambda _: "<title>" + escape(title) + "</title>", content, count=1, flags=re.S)
    content = re.sub(r'<meta\b[^>]*(?:name="(?:description|robots)"|property="og:[^"]*")[^>]*>', "", content)
    content = re.sub(r'<link\b[^>]*rel="(?:canonical|alternate)"[^>]*>', "", content)
    private = path in PRIVATE_PATHS
    tags = [f'<meta name="description" content="{escape(description, quote=True)}">',
            f'<link rel="canonical" href="{escape(canonical, quote=True)}">',
            f'<meta property="og:title" content="{escape(title, quote=True)}">',
            f'<meta property="og:description" content="{escape(description, quote=True)}">',
            f'<meta property="og:url" content="{escape(canonical, quote=True)}">',
            '<meta property="og:type" content="website">',
            f'<meta property="og:locale" content="{"ru_RU" if language == "ru" else "en_US"}">']
    for lang in ("ru", "en"):
        tags.append(f'<link rel="alternate" hreflang="{lang}" href="{escape(origin(request) + "/" + lang + "/" + path, quote=True)}">')
    tags.append(f'<link rel="alternate" hreflang="x-default" href="{escape(origin(request) + "/ru/" + path, quote=True)}">')
    if private or request.app.state.settings.app_env != "production":
        tags.append('<meta name="robots" content="noindex, nofollow">')
    headers = {"Cache-Control": "no-store" if private else "no-cache"}
    if job and request.app.state.settings.app_env == "production":
        document = json.dumps(structured_job(job, language, company, canonical), ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
        checksum = base64.b64encode(hashlib.sha256(document.encode()).digest()).decode()
        tags.append('<script type="application/ld+json">' + document + '</script>')
        headers["Content-Security-Policy"] = f"default-src 'self'; script-src 'self' 'sha256-{checksum}'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    content = content.replace("</head>", "\n".join(tags) + "\n</head>", 1)
    fallback = server_content(language, path, title, description, items, job)
    content = re.sub(r'(<main\b[^>]*>).*?(</main>)', lambda match: match[1] + fallback + match[2], content, count=1, flags=re.S)
    return HTMLResponse(content, headers=headers)
