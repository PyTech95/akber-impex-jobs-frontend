"""What search engines and link previews get for every address of the website.

The website is a React app: the server sends the same page shell for every
address and the browser builds the page. A search robot that does not run
scripts would see an empty page with one title for the whole site. This module
fills that gap on the server:

* a title, description, canonical address, language alternates, link-preview
  tags and structured data in the <head> of every page;
* the page's own text as plain HTML inside the shell (React replaces it as
  soon as it starts);
* the right answer code: 404 for addresses that do not exist;
* sitemap.xml and robots.txt.

The browser gets the same data from /api/public/seo, so the head stays right
when a visitor moves between pages without reloading.

The built-in titles and descriptions are in PAGE_TEXT below. Each of them can
be replaced in the admin panel (Admin -> SEO) without touching the code.
"""
import html
import json
import re
from dataclasses import dataclass, field
from datetime import datetime
from typing import List, Optional, Tuple
from urllib.parse import quote

from bson import ObjectId
from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import PlainTextResponse, Response

from .config import settings
from .db import get_db
from .security import require_admin
from .seed import get_settings_doc

LANGS = ("ru", "en")
DEFAULT_LANG = "ru"
BRAND = "AKBER IMPEX"
OG_IMAGE = "/og.jpg"  # frontend/public/og.jpg, 1200 x 630
PRIVATE_PAGES = ("login", "register", "account")  # personal pages: never in search results

# --------------------------------------------------------------------------- #
# Built-in texts. `h1` and `intro` repeat what the page itself shows.
# --------------------------------------------------------------------------- #
PAGE_TEXT = {
    "home": {
        "ru": {
            "title": "Рабочие и персонал из Индии для компаний России | AKBER IMPEX",
            "description": "Акбер Импекс, Москва: подбор персонала из Индии для компаний России. Рабочие и специалисты под заявку, проверка кандидатов, документы, виза и сопровождение.",
            "h1": "Рабочие и персонал из Индии для компаний России",
            "intro": "Подбираем персонал для российских компаний и сопровождаем специалистов из Индии на каждом этапе: от отклика до первого рабочего дня.",
        },
        "en": {
            "title": "Jobs in Russia for Indians | AKBER IMPEX, Moscow",
            "description": "AKBER IMPEX, a recruitment agency in Moscow, places workers and specialists from India with Russian employers: vacancies, visa support and help until day one.",
            "h1": "Jobs in Russia for Indians · Staff from India",
            "intro": "We recruit for Russian companies and guide specialists from India through every stage, from the application to the first day at work.",
        },
    },
    "jobs": {
        "ru": {
            "title": "Вакансии в России для специалистов из Индии | AKBER IMPEX",
            "description": "Актуальные вакансии в российских компаниях: строительство, производство, склад и другие направления. Выберите вакансию и отправьте отклик с резюме.",
            "h1": "Вакансии в России",
            "intro": "Актуальные вакансии в российских компаниях. Найдите подходящую и отправьте отклик с резюме.",
        },
        "en": {
            "title": "Jobs in Russia for Indians: Current Vacancies | AKBER IMPEX",
            "description": "Open vacancies with Russian employers for workers from India: construction, manufacturing, warehouse and more. Choose a job and apply with your resume.",
            "h1": "Jobs in Russia for Indians",
            "intro": "Current vacancies at Russian companies. Find a suitable one and apply with your resume.",
        },
    },
    "candidates": {
        "ru": {
            "title": "Кандидаты из Индии: анкеты рабочих и специалистов | AKBER IMPEX",
            "description": "Анкеты специалистов из Индии, готовых к работе в России: строители, сварщики, рабочие на склад и производство. Резюме и контакты присылаем по заявке работодателя.",
            "h1": "Профили кандидатов из Индии",
            "intro": "Специалисты, готовые к работе в России. Выберите профиль и запросите кандидата — резюме и контакты пришлём после вашей заявки.",
        },
        "en": {
            "title": "Candidates from India Ready to Work in Russia | AKBER IMPEX",
            "description": "Profiles of pre-screened workers and specialists from India who are ready to work in Russia. Resumes and contacts are sent at the employer's request.",
            "h1": "Candidates from India",
            "intro": "Specialists ready to work in Russia. Choose a profile and request the candidate: we send the resume and contacts after your request.",
        },
    },
    "placed": {
        "ru": {
            "title": "Специалисты из Индии, которые уже работают в России | AKBER IMPEX",
            "description": "Специалисты из Индии, которые прошли весь путь вместе с AKBER IMPEX — от отклика до выхода на работу — и сейчас работают в российских компаниях.",
            "h1": "Уже трудоустроены",
            "intro": "Специалисты, которые прошли весь путь вместе с AKBER IMPEX и работают в России.",
        },
        "en": {
            "title": "Indian Specialists Already Working in Russia | AKBER IMPEX",
            "description": "Specialists from India who went through the whole process with AKBER IMPEX, from application to first working day, and now work for Russian companies.",
            "h1": "Already placed",
            "intro": "Specialists who went through the whole process with AKBER IMPEX and now work in Russia.",
        },
    },
    "visa": {
        "ru": {
            "title": "Рабочая виза в Россию для работников из Индии | AKBER IMPEX",
            "description": "Как оформить работника из Индии: приглашение, разрешительные документы, рабочая виза и переезд. Этапы трудоустройства от заявки до первого рабочего дня.",
            "h1": "Рабочая виза и переезд в Россию",
            "intro": "Как проходит трудоустройство специалиста из Индии в российскую компанию — от первой заявки до выхода на работу.",
        },
        "en": {
            "title": "Russia Work Visa for Indians: Step-by-Step Process | AKBER IMPEX",
            "description": "How a worker from India moves to a job in Russia: invitation, permit documents, work visa and relocation, from the first application to the first working day.",
            "h1": "Russia work visa and relocation for Indians",
            "intro": "How a specialist from India is employed by a Russian company, from the first application to the first day at work.",
        },
    },
    "employers": {
        "ru": {
            "title": "Подбор персонала из Индии: нанять рабочих из Индии | AKBER IMPEX",
            "description": "Нанять рабочих из Индии через агентство AKBER IMPEX: оставьте заявку, получите анкеты проверенных кандидатов и проведите собеседования. Помогаем с документами и визой.",
            "h1": "Подбор персонала из Индии для работодателей",
            "intro": "Расскажите о компании и открытой позиции. Команда подбора рассмотрит заявку и обсудит дальнейшие шаги.",
        },
        "en": {
            "title": "Hire Workers from India for Your Company in Russia | AKBER IMPEX",
            "description": "Recruit staff from India through AKBER IMPEX: send a request, receive profiles of screened candidates, hold interviews. We help with documents and the work visa.",
            "h1": "Recruitment of staff from India for employers",
            "intro": "Tell us about your company and the open position. The recruitment team will review the request and discuss the next steps.",
        },
    },
    "products": {
        "ru": {
            "title": "Продукты из Индии оптом: поставщик AKBER IMPEX, Москва",
            "description": "Поставщик продуктов из Индии: специи, рис, бобовые, овощи и фрукты, медицинские изделия. Выберите категорию и запросите цены и условия поставки в Россию.",
            "h1": "Продукты из Индии оптом",
            "intro": "Продукты питания и товары из Индии, которые AKBER IMPEX поставляет оптом в Россию. Выберите категорию и отправьте запрос — сообщим цены и условия поставки.",
        },
        "en": {
            "title": "Indian Products Wholesale: Supplier to Russia | AKBER IMPEX",
            "description": "Wholesale supplier of products from India: spices, rice, pulses, vegetables and fruits, medical supplies. Choose a category and ask for prices and delivery terms.",
            "h1": "Products from India, wholesale",
            "intro": "Food products and goods from India that AKBER IMPEX supplies wholesale to Russia. Choose a category and send an enquiry: we will reply with prices and delivery terms.",
        },
    },
    "news": {
        "ru": {
            "title": "Новости и статьи о найме персонала из Индии | AKBER IMPEX",
            "description": "Новости компании и понятные инструкции: как нанять работника из Индии, как подготовить резюме для работы в России, что нужно для визы и переезда.",
            "h1": "Новости и статьи",
            "intro": "Новости компании и понятные инструкции для работодателей и кандидатов.",
        },
        "en": {
            "title": "News and Guides: Jobs in Russia, Hiring from India | AKBER IMPEX",
            "description": "Company news and plain guides: how to apply for jobs in Russia from India, how to prepare a resume, and how employers hire workers from India.",
            "h1": "News and articles",
            "intro": "Company news and plain guides for employers and candidates.",
        },
    },
    "reviews": {
        "ru": {
            "title": "Отзывы об AKBER IMPEX: работодатели и специалисты",
            "description": "Отзывы работодателей и специалистов из Индии о работе с кадровым агентством AKBER IMPEX. Оставьте свой отзыв — он появится на сайте после проверки.",
            "h1": "Отзывы об AKBER IMPEX",
            "intro": "Что говорят работодатели и специалисты о работе с AKBER IMPEX.",
        },
        "en": {
            "title": "Reviews of AKBER IMPEX from Employers and Workers",
            "description": "What employers and specialists from India say about working with the recruitment agency AKBER IMPEX. Leave your own review: it is published after a check.",
            "h1": "Reviews of AKBER IMPEX",
            "intro": "What employers and specialists say about working with AKBER IMPEX.",
        },
    },
    "about": {
        "ru": {
            "title": "О компании AKBER IMPEX (Акбер Импекс): кадровое агентство, Москва",
            "description": "AKBER IMPEX (Акбер Импекс) — кадровое агентство в Москве: подбор персонала из Индии для российских компаний, трудоустройство специалистов и поставки товаров из Индии.",
            "h1": "О компании AKBER IMPEX",
            "intro": "В центре внимания — люди: соискатели, которые ищут работу, и компании, которым нужны сотрудники.",
        },
        "en": {
            "title": "About AKBER IMPEX: Recruitment Agency in Moscow for Indians",
            "description": "AKBER IMPEX is a recruitment agency in Moscow: jobs in Russia for workers from India, staff from India for Russian companies, and supply of goods from India.",
            "h1": "About AKBER IMPEX",
            "intro": "People are at the centre: candidates looking for work and companies looking for staff.",
        },
    },
    "contact": {
        "ru": {
            "title": "Контакты AKBER IMPEX (Акбер Импекс) в Москве: телефон, адрес",
            "description": "Свяжитесь с AKBER IMPEX в Москве: телефон, адрес и часы работы. Вопросы о подборе персонала из Индии, вакансиях и поставках — ответим в рабочее время.",
            "h1": "Контакты AKBER IMPEX",
            "intro": "Есть вопрос о поиске работы или сотрудничестве? Напишите нам — ответим в рабочее время.",
        },
        "en": {
            "title": "Contact AKBER IMPEX, Moscow: Phone and Address",
            "description": "Contact AKBER IMPEX in Moscow: phone, address and working hours. Questions about jobs in Russia, hiring from India or product supply are answered in working hours.",
            "h1": "Contact AKBER IMPEX",
            "intro": "A question about finding work or working together? Write to us and we will reply during working hours.",
        },
    },
    "privacy": {
        "ru": {
            "title": "Политика конфиденциальности | AKBER IMPEX",
            "description": "Как AKBER IMPEX собирает, использует и хранит персональные данные посетителей сайта, соискателей и работодателей.",
            "h1": "Политика конфиденциальности",
            "intro": "",
        },
        "en": {
            "title": "Privacy Policy | AKBER IMPEX",
            "description": "How AKBER IMPEX collects, uses and stores the personal data of website visitors, candidates and employers.",
            "h1": "Privacy policy",
            "intro": "",
        },
    },
}
PAGE_KEYS = tuple(PAGE_TEXT)  # also the address of each page after the language ("home" = "")

WORDS = {
    "ru": {
        "home": "Главная", "jobs": "Вакансии", "candidates": "Кандидаты", "placed": "Трудоустроены",
        "visa": "Виза и переезд", "employers": "Работодателям", "products": "Продукция", "news": "Новости",
        "reviews": "Отзывы", "about": "О компании", "contact": "Контакты", "privacy": "Конфиденциальность",
        "not_found_title": "Страница не найдена | AKBER IMPEX", "not_found": "Страница не найдена",
        "private_title": "Личный кабинет | AKBER IMPEX",
        "job_title": "{title} — вакансия{city} | AKBER IMPEX", "city_in": ", {city}",
        "dept_jobs_title": "Вакансии: {name} — работа в России | AKBER IMPEX",
        "dept_jobs_description": "Вакансии в России по направлению «{name}»: {about} Выберите вакансию и отправьте отклик с резюме.",
        "dept_jobs_h1": "Вакансии: {name}",
        "cat_title": "{name} из Индии оптом: поставки в Россию | AKBER IMPEX",
        "cat_description": "{name} из Индии оптом от поставщика AKBER IMPEX{items}. Запросите цены и условия поставки в Россию.",
        "cat_h1": "{name} из Индии оптом",
        "candidate_title": "{position} — кандидат {code} | AKBER IMPEX",
        "requirements": "Требования", "benefits": "Условия", "salary": "Зарплата", "per_month": "в месяц",
        "from": "от", "to": "до", "departments": "Направления подбора", "faq": "Вопросы и ответы",
        "steps": "Этапы", "phone": "Телефон", "address": "Адрес", "hours": "Часы работы", "email": "Эл. почта",
        "years": "лет опыта", "latest_jobs": "Актуальные вакансии", "categories": "Категории продукции",
    },
    "en": {
        "home": "Home", "jobs": "Vacancies", "candidates": "Candidates", "placed": "Already placed",
        "visa": "Visa & relocation", "employers": "For employers", "products": "Products", "news": "News",
        "reviews": "Reviews", "about": "About us", "contact": "Contact", "privacy": "Privacy",
        "not_found_title": "Page not found | AKBER IMPEX", "not_found": "Page not found",
        "private_title": "My account | AKBER IMPEX",
        "job_title": "{title}: Job{city} | AKBER IMPEX", "city_in": " in {city}",
        "dept_jobs_title": "{name} Jobs in Russia for Indians | AKBER IMPEX",
        "dept_jobs_description": "{name} jobs in Russia for workers from India: {about} Choose a vacancy and apply with your resume.",
        "dept_jobs_h1": "{name} jobs in Russia",
        "cat_title": "{name} from India, Wholesale Supply to Russia | AKBER IMPEX",
        "cat_description": "{name} from India, wholesale from the supplier AKBER IMPEX{items}. Ask for prices and delivery terms to Russia.",
        "cat_h1": "{name} from India, wholesale",
        "candidate_title": "{position}, candidate {code} | AKBER IMPEX",
        "requirements": "Requirements", "benefits": "Conditions", "salary": "Salary", "per_month": "per month",
        "from": "from", "to": "to", "departments": "Recruitment areas", "faq": "Questions and answers",
        "steps": "Stages", "phone": "Phone", "address": "Address", "hours": "Working hours", "email": "Email",
        "years": "years of experience", "latest_jobs": "Current vacancies", "categories": "Product categories",
    },
}
NAV = ("jobs", "candidates", "placed", "visa", "employers", "products", "news", "reviews", "about", "contact")
EMPLOYMENT = {"full_time": "FULL_TIME", "part_time": "PART_TIME", "contract": "CONTRACTOR", "rotation": "OTHER"}


# --------------------------------------------------------------------------- #
# Small helpers
# --------------------------------------------------------------------------- #
def esc(value) -> str:
    return html.escape(str(value or ""), quote=True)


def tr(doc: dict, name: str, lang: str) -> str:
    """The field in the page language; the other language if that one is empty."""
    other = "en" if lang == "ru" else "ru"
    return str(doc.get(f"{name}_{lang}") or doc.get(f"{name}_{other}") or "").strip()


def plain(text: str) -> str:
    """Article and description text without its simple markup, on one line."""
    text = re.sub(r"(?m)^\s*(##+|-|\*|•)\s+", "", text or "")
    return re.sub(r"\s+", " ", text).strip()


def clip(text: str, limit: int = 160) -> str:
    text = plain(text)
    if len(text) <= limit:
        return text
    cut = text[: limit - 1]
    cut = cut[: cut.rfind(" ")] if " " in cut[60:] else cut
    return cut.rstrip(" ,.;:—-") + "…"


def text_html(text: str) -> str:
    """The site's simple markup (blank line = paragraph, "## " heading, "- " list item) as HTML."""
    out: List[str] = []
    items: List[str] = []

    def flush():
        if items:
            out.append("<ul>" + "".join(f"<li>{esc(i)}</li>" for i in items) + "</ul>")
            items.clear()

    for block in re.split(r"\n\s*\n", (text or "").strip()):
        for line in block.split("\n"):
            line = line.strip()
            if not line:
                continue
            if re.match(r"^(-|\*|•)\s+", line):
                items.append(re.sub(r"^(-|\*|•)\s+", "", line))
                continue
            flush()
            if line.startswith("## "):
                out.append(f"<h2>{esc(line[3:])}</h2>")
            else:
                out.append(f"<p>{esc(line)}</p>")
        flush()
    return "".join(out)


def to_id(value: str) -> Optional[ObjectId]:
    return ObjectId(value) if ObjectId.is_valid(value or "") else None


def url(lang: str, path: str = "") -> str:
    """Absolute address of a page: url("ru", "jobs") -> https://site/ru/jobs."""
    return f"{settings.site_url}/{lang}" + (f"/{path}" if path else "")


def file_url(file_id: str) -> str:
    return f"{settings.site_url}/api/public/files/{file_id}"


def verification_code(value: str) -> str:
    """The bare code, also when the whole <meta ...> tag was pasted into the admin field."""
    value = (value or "").strip()
    found = re.search(r'content\s*=\s*["\']([^"\']+)["\']', value)
    code = found.group(1) if found else value
    return code if re.fullmatch(r"[A-Za-z0-9_\-]{6,120}", code) else ""


def counter_id(value: str) -> str:
    value = (value or "").strip()
    return value if re.fullmatch(r"\d{4,12}", value) else ""


def ga4_id(value: str) -> str:
    value = (value or "").strip().upper()
    return value if re.fullmatch(r"G-[A-Z0-9]{4,16}", value) else ""


# --------------------------------------------------------------------------- #
# One page as a search engine should see it
# --------------------------------------------------------------------------- #
@dataclass
class Page:
    lang: str = DEFAULT_LANG
    path: str = ""                 # address after the language: "", "jobs", "jobs/<id>"
    key: str = ""                  # entry in PAGE_TEXT, if the page has one
    status: int = 200
    title: str = ""
    description: str = ""
    index: bool = True             # False = keep out of search results
    canonical: str = ""            # address after the language, if it differs from `path`
    alternates: bool = True        # the same page exists in the other language
    kind: str = "website"          # link-preview type: website | article
    image: str = ""                # absolute address of the preview picture
    h1: str = ""
    intro: str = ""
    body: str = ""                 # ready HTML under the heading
    crumbs: List[Tuple[str, str]] = field(default_factory=list)   # (name, address after the language)
    jsonld: List[dict] = field(default_factory=list)
    redirect: str = ""             # send the visitor to this address instead
    redirect_code: int = 302
    shell_only: bool = False       # the admin panel: no texts, no tags


def organization(site: dict, lang: str) -> dict:
    """The company, for search engines' knowledge panels."""
    org = {
        "@type": "EmploymentAgency",
        "@id": f"{settings.site_url}/#organization",
        "name": BRAND,
        "alternateName": ["Акбер Импекс", "Akber Impex"],
        "url": url(lang),
        "logo": f"{settings.site_url}/logo.png",
        "image": settings.site_url + OG_IMAGE,
        "address": {"@type": "PostalAddress", "addressCountry": "RU", "addressLocality": "Москва" if lang == "ru" else "Moscow"},
        "areaServed": ["RU", "IN"],
    }
    street = tr(site, "address", lang)
    if re.search(r"\d", street):  # a real street address, not just "Moscow, Russia"
        org["address"]["streetAddress"] = street
    if site.get("phone"):
        org["telephone"] = site["phone"]
        org["contactPoint"] = {
            "@type": "ContactPoint", "telephone": site["phone"], "contactType": "customer service",
            "availableLanguage": ["Russian", "English"],
        }
    if site.get("email"):
        org["email"] = site["email"]
    same = [site.get(k) for k in ("social_vk", "social_max", "social_dzen", "social_tenchat") if site.get(k)]
    if same:
        org["sameAs"] = same
    return org


def _nav(lang: str) -> str:
    links = "".join(f'<a href="/{lang}/{key}">{esc(WORDS[lang][key])}</a> ' for key in NAV)
    return f'<nav><a href="/{lang}"><b>{BRAND}</b></a> {links}</nav>'


def _contacts(site: dict, lang: str) -> str:
    w = WORDS[lang]
    rows = [(w["address"], tr(site, "address", lang)), (w["phone"], site.get("phone")),
            (w["email"], site.get("email")), (w["hours"], tr(site, "hours", lang))]
    return "".join(f"<p>{esc(name)}: {esc(value)}</p>" for name, value in rows if value)


def _salary(job: dict, lang: str) -> str:
    w = WORDS[lang]
    low, high, cur = job.get("salary_min"), job.get("salary_max"), job.get("currency") or "RUB"
    if low and high:
        amount = f"{low:,}–{high:,}".replace(",", " ")
    elif low:
        amount = f"{w['from']} {low:,}".replace(",", " ")
    elif high:
        amount = f"{w['to']} {high:,}".replace(",", " ")
    else:
        return ""
    return f"{amount} {cur} {w['per_month']}"


def _job_line(job: dict, lang: str) -> str:
    bits = [b for b in (tr(job, "city", lang), _salary(job, lang)) if b]
    tail = f" — {esc(', '.join(bits))}" if bits else ""
    return f'<li><a href="/{lang}/jobs/{job["_id"]}">{esc(tr(job, "title", lang))}</a>{tail}</li>'


def _faq(site: dict, lang: str) -> Tuple[str, Optional[dict]]:
    pairs = [(tr(f, "q", lang), tr(f, "a", lang)) for f in site.get("faqs") or []]
    pairs = [(q, a) for q, a in pairs if q and a]
    if not pairs:
        return "", None
    body = f"<h2>{esc(WORDS[lang]['faq'])}</h2>" + "".join(f"<h3>{esc(q)}</h3><p>{esc(a)}</p>" for q, a in pairs)
    data = {
        "@context": "https://schema.org", "@type": "FAQPage",
        "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in pairs],
    }
    return body, data


def _departments(lang: str) -> list:
    return list(get_db().departments.find({"active": True}).sort([("order", 1), ("name_en", 1)]))


def _categories() -> list:
    return list(get_db().product_categories.find({"active": True}).sort([("order", 1), ("name_en", 1)]))


def _products(category: dict) -> list:
    return list(get_db().products.find({"category_id": str(category["_id"]), "active": True}).sort([("order", 1), ("name_en", 1)]))


def _static(page: Page, key: str, site: dict) -> Page:
    """Title, description and heading of a page from PAGE_TEXT, or the admin's own."""
    text = PAGE_TEXT[key][page.lang]
    own = (site.get("seo_pages") or {}).get(key) or {}
    page.key = key
    page.title = (own.get(f"title_{page.lang}") or "").strip() or text["title"]
    page.description = (own.get(f"description_{page.lang}") or "").strip() or text["description"]
    page.h1, page.intro = text["h1"], text["intro"]
    if key != "home":
        page.crumbs = [(WORDS[page.lang][key], key)]
    return page


def _not_found(page: Page) -> Page:
    w = WORDS[page.lang]
    page.status, page.index, page.alternates = 404, False, False
    page.key, page.title, page.h1, page.description = "", w["not_found_title"], w["not_found"], ""
    page.intro, page.body, page.crumbs, page.jsonld = "", "", [], []
    return page


def resolve(raw_path: str, query: dict, prefer: str = DEFAULT_LANG) -> Page:
    """Everything a search engine needs to know about one address."""
    db = get_db()
    parts = [p for p in raw_path.strip("/").split("/") if p]
    tail = "?" + "&".join(f"{quote(k)}={quote(str(v))}" for k, v in query.items()) if query else ""

    if parts and parts[0] == "admin":
        return Page(index=False, alternates=False, shell_only=True, title=f"{BRAND} — admin")
    if not parts:
        return Page(redirect=f"/{prefer}{tail}")
    if parts[0] not in LANGS:
        if parts[0] in PAGE_KEYS or parts[0] in PRIVATE_PAGES:  # an address without the language
            return Page(redirect=f"/{prefer}/{'/'.join(parts)}{tail}")
        return _not_found(Page(lang=prefer))
    if raw_path.endswith("/"):  # one address per page: no trailing slash
        return Page(redirect="/" + "/".join(parts) + tail, redirect_code=301)

    lang, rest = parts[0], parts[1:]
    page = Page(lang=lang, path="/".join(rest))
    site = get_settings_doc()
    w = WORDS[lang]
    first = rest[0] if rest else "home"

    if first in PRIVATE_PAGES and len(rest) == 1:
        page.index, page.title = False, w["private_title"]
        return page
    if first not in PAGE_KEYS or (first == "home" and rest) or len(rest) > 2:
        return _not_found(page)
    if len(rest) == 2 and first not in ("jobs", "candidates", "products", "news"):
        return _not_found(page)
    _static(page, first, site)

    # ---- Home
    if first == "home":
        blocks = []
        departments = _departments(lang)
        if departments:
            blocks.append(f"<h2>{esc(w['departments'])}</h2><ul>" + "".join(
                f'<li><a href="/{lang}/jobs?department={d["_id"]}">{esc(tr(d, "name", lang))}</a>: {esc(tr(d, "description", lang))}</li>'
                for d in departments) + "</ul>")
        jobs = list(db.jobs.find({"status": "published"}).sort([("featured", -1), ("created_at", -1)]).limit(8))
        if jobs:
            blocks.append(f"<h2>{esc(w['latest_jobs'])}</h2><ul>" + "".join(_job_line(j, lang) for j in jobs) + "</ul>")
        categories = _categories()
        if categories:
            blocks.append(f"<h2>{esc(w['categories'])}</h2><ul>" + "".join(
                f'<li><a href="/{lang}/products/{esc(c.get("slug") or "")}">{esc(tr(c, "name", lang))}</a></li>' for c in categories) + "</ul>")
        faq_html, faq_data = _faq(site, lang)
        blocks.append(faq_html)
        page.body = "".join(blocks) + _contacts(site, lang)
        page.jsonld.append({
            "@context": "https://schema.org", "@type": "WebSite", "@id": f"{settings.site_url}/#website",
            "url": url(lang), "name": BRAND, "inLanguage": lang, "publisher": {"@id": f"{settings.site_url}/#organization"},
        })
        if faq_data:
            page.jsonld.append(faq_data)
        return page

    # ---- Vacancies
    if first == "jobs" and len(rest) == 1:
        find = {"status": "published"}
        dept = db.departments.find_one({"_id": to_id(query.get("department", "")), "active": True}) if query.get("department") else None
        if dept:
            find["department_id"] = str(dept["_id"])
            name = tr(dept, "name", lang)
            page.key = ""
            page.title = w["dept_jobs_title"].format(name=name)
            page.description = clip(w["dept_jobs_description"].format(name=name, about=tr(dept, "description", lang)), 170)
            page.h1 = w["dept_jobs_h1"].format(name=name)
            page.canonical = f"jobs?department={dept['_id']}"
            page.crumbs.append((name, page.canonical))
        jobs = list(db.jobs.find(find).sort([("featured", -1), ("created_at", -1)]).limit(60))
        if dept and not jobs:
            page.index = False  # an empty list is not worth a place in search results
        page.body = ("<ul>" + "".join(_job_line(j, lang) for j in jobs) + "</ul>") if jobs else ""
        return page

    if first == "jobs":
        job = db.jobs.find_one({"_id": to_id(rest[1]), "status": "published"}) if to_id(rest[1]) else None
        if not job:
            return _not_found(page)
        title, city = tr(job, "title", lang), tr(job, "city", lang)
        page.key = ""
        page.title = w["job_title"].format(title=title, city=w["city_in"].format(city=city) if city else "")
        description = tr(job, "description", lang)
        page.description = clip(description or page.title, 165)
        page.h1, page.intro = title, ", ".join(b for b in (city, _salary(job, lang)) if b)
        requirements, benefits = tr(job, "requirements", lang), tr(job, "benefits", lang)
        page.body = text_html(description)
        if requirements:
            page.body += f"<h2>{esc(w['requirements'])}</h2>" + text_html(requirements)
        if benefits:
            page.body += f"<h2>{esc(w['benefits'])}</h2>" + text_html(benefits)
        page.crumbs.append((title, page.path))
        posting = {
            "@context": "https://schema.org", "@type": "JobPosting",
            "title": title,
            "description": page.body or f"<p>{esc(title)}</p>",
            "identifier": {"@type": "PropertyValue", "name": BRAND, "value": str(job["_id"])},
            "hiringOrganization": {"@type": "Organization", "name": BRAND, "sameAs": settings.site_url,
                                   "logo": f"{settings.site_url}/logo.png"},
            "jobLocation": {"@type": "Place", "address": {
                "@type": "PostalAddress", "addressCountry": "RU", **({"addressLocality": city} if city else {})}},
            "employmentType": EMPLOYMENT.get(job.get("employment") or "", "FULL_TIME"),
            "directApply": True,
            "url": url(lang, page.path),
        }
        if isinstance(job.get("created_at"), datetime):
            posting["datePosted"] = job["created_at"].date().isoformat()
        low, high = job.get("salary_min"), job.get("salary_max")
        if low or high:
            value = {"@type": "QuantitativeValue", "unitText": "MONTH"}
            if low and high:
                value.update(minValue=low, maxValue=high)
            else:
                value["value"] = low or high
            posting["baseSalary"] = {"@type": "MonetaryAmount", "currency": job.get("currency") or "RUB", "value": value}
        if job.get("vacancies"):
            posting["totalJobOpenings"] = job["vacancies"]
        page.jsonld.append(posting)
        return page

    # ---- Candidates. The list is public; a person's own page is not put into search results.
    if first == "candidates" and len(rest) == 1:
        people = list(db.candidates.find({"site_section": "profiles"}).sort([("featured", -1), ("created_at", -1)]).limit(60))
        rows = []
        for person in people:
            years = person.get("experience_years")
            extra = f" — {years} {w['years']}" if years else ""
            rows.append(f'<li><a href="/{lang}/candidates/{person["_id"]}">{esc(tr(person, "position", lang))}</a>{esc(extra)}</li>')
        page.body = ("<ul>" + "".join(rows) + "</ul>") if rows else ""
        return page

    if first == "candidates":
        person = db.candidates.find_one({"_id": to_id(rest[1]), "site_section": {"$in": ["profiles", "placed"]}}) if to_id(rest[1]) else None
        if not person:
            return _not_found(page)
        page.key, page.index = "", False
        page.title = w["candidate_title"].format(position=tr(person, "position", lang), code=person.get("code", ""))
        page.description, page.h1, page.intro = "", tr(person, "position", lang), ""
        return page

    # ---- Products: the whole catalogue, and one address per category
    if first == "products":
        categories = _categories()
        chosen = None
        if len(rest) == 2:
            chosen = next((c for c in categories if c.get("slug") == rest[1]), None)
            if not chosen:
                return _not_found(page)
        elif query.get("category"):  # the old address with ?category=<id>
            chosen = next((c for c in categories if str(c["_id"]) == query["category"]), None)
            if chosen and chosen.get("slug"):
                page.canonical = f"products/{chosen['slug']}"
        if chosen:
            name = tr(chosen, "name", lang)
            items = [tr(p, "name", lang) for p in _products(chosen)]
            listed = ": " + ", ".join(i.lower() if lang == "ru" else i for i in items[:6]) if items else ""
            page.key = ""
            page.title = w["cat_title"].format(name=name)
            page.description = clip(w["cat_description"].format(name=name, items=listed), 170)
            page.h1, page.intro = w["cat_h1"].format(name=name), tr(chosen, "description", lang)
            page.body = ("<ul>" + "".join(f"<li>{esc(i)}</li>" for i in items) + "</ul>") if items else ""
            page.crumbs.append((name, f"products/{chosen.get('slug') or ''}"))
            if chosen.get("image_id"):
                page.image = file_url(chosen["image_id"])
            return page
        blocks = []
        for category in categories:
            items = ", ".join(tr(p, "name", lang) for p in _products(category))
            blocks.append(
                f'<h2><a href="/{lang}/products/{esc(category.get("slug") or "")}">{esc(tr(category, "name", lang))}</a></h2>'
                + (f"<p>{esc(items)}</p>" if items else ""))
        page.body = "".join(blocks)
        return page

    # ---- News
    if first == "news" and len(rest) == 1:
        articles = list(db.articles.find({"published": True}).sort([("date", -1), ("created_at", -1)]).limit(60))
        if not articles:
            page.index = False  # the section is hidden on the site until the first article is published
        page.body = "".join(
            f'<h2><a href="/{lang}/news/{esc(a["slug"])}">{esc(tr(a, "title", lang))}</a></h2><p>{esc(tr(a, "summary", lang))}</p>'
            for a in articles)
        return page

    if first == "news":
        article = db.articles.find_one({"slug": rest[1], "published": True})
        if not article:
            return _not_found(page)
        title, summary, body = tr(article, "title", lang), tr(article, "summary", lang), tr(article, "body", lang)
        page.key, page.kind = "", "article"
        page.title = f"{title} | {BRAND}"
        page.description = clip(summary or body, 165)
        page.h1, page.intro, page.body = title, summary, text_html(body)
        page.crumbs.append((title, page.path))
        if article.get("image_id"):
            page.image = file_url(article["image_id"])
        data = {
            "@context": "https://schema.org", "@type": "Article", "headline": title[:110],
            "description": page.description, "inLanguage": lang, "mainEntityOfPage": url(lang, page.path),
            "image": [page.image or settings.site_url + OG_IMAGE],
            "author": {"@type": "Organization", "name": BRAND, "url": settings.site_url},
            "publisher": {"@type": "Organization", "name": BRAND,
                          "logo": {"@type": "ImageObject", "url": f"{settings.site_url}/logo.png"}},
        }
        if article.get("date"):
            data["datePublished"] = article["date"]
        if isinstance(article.get("updated_at"), datetime):
            data["dateModified"] = article["updated_at"].date().isoformat()
        page.jsonld.append(data)
        return page

    # ---- Pages with their own text
    if first == "visa":
        steps = [(tr(s, "title", lang), tr(s, "text", lang)) for s in site.get("visa_steps") or []]
        steps = [(t, x) for t, x in steps if t]
        if steps:
            page.body = f"<h2>{esc(w['steps'])}</h2><ol>" + "".join(f"<li><b>{esc(t)}</b>. {esc(x)}</li>" for t, x in steps) + "</ol>"
        faq_html, faq_data = _faq(site, lang)
        page.body += faq_html
        if faq_data:
            page.jsonld.append(faq_data)
    elif first == "employers":
        departments = _departments(lang)
        if departments:
            page.body = f"<h2>{esc(w['departments'])}</h2><ul>" + "".join(
                f"<li>{esc(tr(d, 'name', lang))}: {esc(tr(d, 'description', lang))}</li>" for d in departments) + "</ul>"
        page.body += _contacts(site, lang)
    elif first == "about":
        page.body = text_html(tr(site, "about", lang)) + _contacts(site, lang)
    elif first == "contact":
        page.body = _contacts(site, lang)
    elif first == "reviews":
        reviews = list(db.reviews.find({"published": True}).sort([("order", 1), ("created_at", -1)]).limit(30))
        page.body = "".join(
            f"<blockquote><p>{esc(tr(r, 'text', lang))}</p><p>{esc(r.get('author', ''))}</p></blockquote>" for r in reviews)
    return page


# --------------------------------------------------------------------------- #
# Head tags and the page shell
# --------------------------------------------------------------------------- #
def head_tags(page: Page, site: dict) -> List[Tuple[str, dict]]:
    """The <meta> and <link> tags of the page, the same list for the server and for the browser."""
    tags: List[Tuple[str, dict]] = []
    if page.description:
        tags.append(("meta", {"name": "description", "content": page.description}))
    tags.append(("meta", {"name": "robots", "content": "index, follow, max-image-preview:large" if page.index else "noindex, follow"}))
    if page.shell_only:
        return tags
    here = url(page.lang, page.canonical or page.path)
    if page.status == 200 and page.index:
        tags.append(("link", {"rel": "canonical", "href": here}))
        if page.alternates:
            for lang in LANGS:
                tags.append(("link", {"rel": "alternate", "hreflang": lang, "href": url(lang, page.canonical or page.path)}))
            tags.append(("link", {"rel": "alternate", "hreflang": "x-default", "href": url(DEFAULT_LANG, page.canonical or page.path)}))
        image = page.image or settings.site_url + OG_IMAGE
        tags += [
            ("meta", {"property": "og:type", "content": page.kind}),
            ("meta", {"property": "og:site_name", "content": BRAND}),
            ("meta", {"property": "og:title", "content": page.title}),
            ("meta", {"property": "og:description", "content": page.description}),
            ("meta", {"property": "og:url", "content": here}),
            ("meta", {"property": "og:locale", "content": "ru_RU" if page.lang == "ru" else "en_US"}),
            ("meta", {"property": "og:image", "content": image}),
            ("meta", {"name": "twitter:card", "content": "summary_large_image"}),
        ]
        if not page.image:
            tags += [("meta", {"property": "og:image:width", "content": "1200"}),
                     ("meta", {"property": "og:image:height", "content": "630"})]
    google, yandex = verification_code(site.get("seo_google_verification")), verification_code(site.get("seo_yandex_verification"))
    if google:
        tags.append(("meta", {"name": "google-site-verification", "content": google}))
    if yandex:
        tags.append(("meta", {"name": "yandex-verification", "content": yandex}))
    return tags


def structured_data(page: Page, site: dict) -> List[dict]:
    if page.shell_only or page.status != 200 or not page.index:
        return []
    data = [{"@context": "https://schema.org", **organization(site, page.lang)}]
    if page.crumbs:
        trail = [(WORDS[page.lang]["home"], "")] + page.crumbs
        data.append({
            "@context": "https://schema.org", "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": i, "name": name, "item": url(page.lang, path)}
                for i, (name, path) in enumerate(trail, start=1)
            ],
        })
    return data + page.jsonld


def _ld(data: dict) -> str:
    """JSON that is safe inside a <script> element."""
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def snapshot(page: Page, site: dict) -> str:
    """The page's text as plain HTML. Robots read it; in a browser React replaces it at once."""
    if page.shell_only or not page.h1:
        return ""
    intro = f"<p>{esc(page.intro)}</p>" if page.intro else ""
    return (
        f'<div class="snapshot">{_nav(page.lang)}<main><h1>{esc(page.h1)}</h1>{intro}{page.body}</main>'
        f"<footer><p>{BRAND}. {esc(tr(site, 'address', page.lang))}. {esc(site.get('phone') or '')}</p></footer></div>"
    )


HEAD_MARK, BODY_MARK = "<!--seo:head-->", "<!--seo:body-->"


def render(shell: str, page: Page) -> str:
    """The page shell (frontend/dist/index.html) filled in for one address."""
    site = get_settings_doc()
    out = re.sub(r"<html lang=\"[a-z-]+\"", f'<html lang="{page.lang}"', shell, count=1)
    out = re.sub(r"<title>.*?</title>", "", out, count=1, flags=re.S)
    out = re.sub(r"<meta\s+name=\"description\".*?/?>", "", out, count=1, flags=re.S)
    head = [f"<title>{esc(page.title or BRAND)}</title>"]
    for name, attrs in head_tags(page, site):
        head.append(f"<{name} " + " ".join(f'{k}="{esc(v)}"' for k, v in attrs.items()) + " data-seo />")
    for data in structured_data(page, site):
        head.append(f'<script type="application/ld+json" data-seo>{_ld(data)}</script>')
    block = "\n    ".join(head)
    out = out.replace(HEAD_MARK, block, 1) if HEAD_MARK in out else out.replace("</head>", block + "\n  </head>", 1)
    body = snapshot(page, site)
    if BODY_MARK in out:
        out = out.replace(BODY_MARK, body, 1)
    elif body:
        out = out.replace('<div id="root"></div>', f'<div id="root">{body}</div>', 1)
    return out


# --------------------------------------------------------------------------- #
# Sitemap and robots.txt
# --------------------------------------------------------------------------- #
def sitemap_entries() -> List[Tuple[str, Optional[str]]]:
    """(address after the language, last change) of every page that should be found in search."""
    db = get_db()
    entries: List[Tuple[str, Optional[str]]] = []

    def day(doc: dict) -> Optional[str]:
        stamp = doc.get("updated_at") or doc.get("created_at")
        return stamp.date().isoformat() if isinstance(stamp, datetime) else None

    has_news = db.articles.count_documents({"published": True}) > 0
    for key in PAGE_KEYS:
        if key == "news" and not has_news:
            continue
        entries.append(("" if key == "home" else key, None))
    for dept in db.departments.find({"active": True}).sort([("order", 1)]):
        if db.jobs.count_documents({"status": "published", "department_id": str(dept["_id"])}):
            entries.append((f"jobs?department={dept['_id']}", None))
    for job in db.jobs.find({"status": "published"}).sort([("created_at", -1)]).limit(2000):
        entries.append((f"jobs/{job['_id']}", day(job)))
    for category in _categories():
        if category.get("slug"):
            entries.append((f"products/{category['slug']}", day(category)))
    for article in db.articles.find({"published": True}).sort([("date", -1)]).limit(2000):
        entries.append((f"news/{article['slug']}", day(article)))
    return entries


def sitemap_xml() -> str:
    rows = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for path, changed in sitemap_entries():
        for lang in LANGS:
            rows.append("  <url>")
            rows.append(f"    <loc>{esc(url(lang, path))}</loc>")
            if changed:
                rows.append(f"    <lastmod>{changed}</lastmod>")
            for other in LANGS:
                rows.append(f'    <xhtml:link rel="alternate" hreflang="{other}" href="{esc(url(other, path))}"/>')
            rows.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{esc(url(DEFAULT_LANG, path))}"/>')
            rows.append("  </url>")
    rows.append("</urlset>")
    return "\n".join(rows) + "\n"


def robots_txt() -> str:
    # The public API stays open: a robot that runs the page's scripts needs it to load the content.
    closed = ["/admin", "/api/admin", "/api/auth", "/api/me", "/*/account", "/*/login", "/*/register"]
    rules = "\n".join(f"Disallow: {path}" for path in closed)
    return (
        f"User-agent: *\n{rules}\n\n"
        # Yandex reads only its own block, so the rules are repeated; Clean-param is a Yandex directive.
        f"User-agent: Yandex\n{rules}\n"
        "Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&gclid&fbclid\n\n"
        f"Sitemap: {settings.site_url}/sitemap.xml\n"
    )


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #
router = APIRouter()


def prefer_lang(request: Request) -> str:
    """The language for an address without one: the visitor's own choice, then the browser's, then Russian."""
    saved = request.cookies.get("akber_lang")
    if saved in LANGS:
        return saved
    for part in (request.headers.get("accept-language") or "").lower().split(","):
        code = part.split(";")[0].strip()[:2]
        if code in LANGS:
            return code
        if code:  # another language comes first: not a Russian speaker
            return "en"
    return DEFAULT_LANG


@router.get("/api/public/seo")
def page_head(path: str = Query("/", max_length=300), department: str = Query("", max_length=40),
              category: str = Query("", max_length=40)):
    """Title and head tags of one address, for the browser to apply after a move between pages."""
    query = {k: v for k, v in (("department", department), ("category", category)) if v}
    page = resolve(path, query)
    site = get_settings_doc()
    return {
        "status": page.status, "lang": page.lang, "title": page.title or BRAND,
        "tags": [[name, attrs] for name, attrs in head_tags(page, site)],
        "jsonld": structured_data(page, site),
    }


@router.get("/sitemap.xml", include_in_schema=False)
def sitemap():
    return Response(sitemap_xml(), media_type="application/xml", headers={"Cache-Control": "public, max-age=600"})


@router.get("/robots.txt", include_in_schema=False)
def robots():
    return PlainTextResponse(robots_txt(), headers={"Cache-Control": "public, max-age=600"})


@router.get("/api/admin/seo", dependencies=[Depends(require_admin)])
def seo_overview():
    """For Admin -> SEO: every page with its built-in title and description."""
    pages = []
    for key in PAGE_KEYS:
        row = {"key": key, "path": "" if key == "home" else key}
        for lang in LANGS:
            row[f"title_{lang}"] = PAGE_TEXT[key][lang]["title"]
            row[f"description_{lang}"] = PAGE_TEXT[key][lang]["description"]
        pages.append(row)
    return {"site_url": settings.site_url, "pages": pages}
