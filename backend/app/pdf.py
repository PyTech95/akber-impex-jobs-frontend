"""Builds the downloadable candidate profile PDF (Russian or English)."""
import io
from datetime import datetime
from typing import Optional

from fpdf import FPDF
from PIL import Image, ImageOps

from .config import BASE_DIR

FONT_DIR = BASE_DIR / "assets" / "fonts"

LABELS = {
    "en": {
        "profile": "Candidate profile",
        "code": "Profile ID",
        "details": "Details",
        "department": "Department",
        "experience": "Experience",
        "years": "years",
        "location": "Location",
        "languages": "Languages",
        "education": "Education",
        "passport": "International passport",
        "yes": "Yes",
        "no": "No",
        "status": "Status",
        "contacts": "Contacts",
        "email": "Email",
        "phone": "Phone",
        "summary": "About the candidate",
        "skills": "Key skills",
        "placement": "Placement",
        "company": "Employer",
        "city": "City",
        "date": "Date",
        "notes": "Internal notes",
        "generated": "Generated",
    },
    "ru": {
        "profile": "Профиль кандидата",
        "code": "ID профиля",
        "details": "Данные",
        "department": "Направление",
        "experience": "Опыт",
        "years": "лет",
        "location": "Местоположение",
        "languages": "Языки",
        "education": "Образование",
        "passport": "Загранпаспорт",
        "yes": "Да",
        "no": "Нет",
        "status": "Статус",
        "contacts": "Контакты",
        "email": "Эл. почта",
        "phone": "Телефон",
        "summary": "О кандидате",
        "skills": "Ключевые навыки",
        "placement": "Трудоустройство",
        "company": "Работодатель",
        "city": "Город",
        "date": "Дата",
        "notes": "Внутренние заметки",
        "generated": "Сформировано",
    },
}

STATUS = {
    "en": {
        "new": "New", "screening": "Screening", "shortlisted": "Shortlisted",
        "interview": "Interview", "offer": "Offer", "visa": "Visa processing",
        "placed": "Placed", "rejected": "Rejected",
    },
    "ru": {
        "new": "Новый", "screening": "Проверка", "shortlisted": "В шорт-листе",
        "interview": "Собеседование", "offer": "Оффер", "visa": "Оформление визы",
        "placed": "Трудоустроен", "rejected": "Отклонён",
    },
}


def _pick(doc: dict, field: str, lang: str) -> str:
    other = "en" if lang == "ru" else "ru"
    return (doc.get(f"{field}_{lang}") or doc.get(f"{field}_{other}") or "").strip()


def build_candidate_pdf(
    c: dict,
    department_name: str = "",
    photo: Optional[bytes] = None,
    lang: str = "en",
    include_private: bool = True,
    show_status: bool = True,
) -> bytes:
    lang = lang if lang in LABELS else "en"
    t = LABELS[lang]

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.set_margins(15, 15, 15)
    pdf.add_font("DejaVu", "", str(FONT_DIR / "DejaVuSans.ttf"))
    pdf.add_font("DejaVu", "B", str(FONT_DIR / "DejaVuSans-Bold.ttf"))
    pdf.add_page()

    # Header band in the brand colour
    pdf.set_fill_color(23, 63, 53)
    pdf.rect(0, 0, 210, 48, style="F")
    pdf.set_text_color(220, 232, 187)
    pdf.set_font("DejaVu", "B", 8)
    pdf.set_xy(15, 10)
    pdf.cell(130, 5, "AKBER IMPEX  /  " + t["profile"].upper())
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("DejaVu", "B", 19)
    pdf.set_xy(15, 18)
    pdf.cell(140, 9, (c.get("full_name") or "")[:48])
    pdf.set_font("DejaVu", "", 11)
    pdf.set_xy(15, 29)
    pdf.cell(140, 6, _pick(c, "position", lang)[:70])
    pdf.set_font("DejaVu", "", 9)
    pdf.set_xy(15, 37)
    pdf.cell(140, 5, f"{t['code']}: {c.get('code', '')}")

    if photo:
        try:
            img = ImageOps.fit(Image.open(io.BytesIO(photo)).convert("RGB"), (400, 400))
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=88)
            buf.seek(0)
            pdf.image(buf, x=163, y=8, w=32, h=32)
        except Exception:
            pass

    pdf.set_y(58)

    def section(title: str) -> None:
        pdf.ln(2)
        pdf.set_font("DejaVu", "B", 11)
        pdf.set_text_color(23, 63, 53)
        pdf.cell(0, 7, title, new_x="LMARGIN", new_y="NEXT")
        pdf.set_draw_color(223, 230, 222)
        y = pdf.get_y()
        pdf.line(15, y, 195, y)
        pdf.ln(2.5)

    def row(label: str, value) -> None:
        if value in (None, "", []):
            return
        pdf.set_font("DejaVu", "", 9)
        pdf.set_text_color(97, 112, 104)
        pdf.cell(50, 6.5, label)
        pdf.set_font("DejaVu", "", 10)
        pdf.set_text_color(28, 48, 42)
        pdf.multi_cell(0, 6.5, str(value), new_x="LMARGIN", new_y="NEXT")

    def paragraph(text: str) -> None:
        pdf.set_font("DejaVu", "", 10)
        pdf.set_text_color(28, 48, 42)
        pdf.multi_cell(0, 5.8, text, new_x="LMARGIN", new_y="NEXT")

    section(t["details"])
    row(t["department"], department_name)
    years = c.get("experience_years")
    if years not in (None, ""):
        row(t["experience"], f"{years} {t['years']}")
    row(t["location"], ", ".join(x for x in [c.get("city"), c.get("country")] if x))
    row(t["languages"], ", ".join(c.get("languages") or []))
    row(t["education"], c.get("education"))
    if c.get("has_passport") is not None:
        row(t["passport"], t["yes"] if c.get("has_passport") else t["no"])
    if include_private and show_status:  # the agency's internal status, not for the candidate's own copy
        row(t["status"], STATUS[lang].get(c.get("status", ""), c.get("status", "")))

    if include_private and (c.get("email") or c.get("phone")):
        section(t["contacts"])
        row(t["email"], c.get("email"))
        row(t["phone"], c.get("phone"))

    summary = _pick(c, "summary", lang)
    if summary:
        section(t["summary"])
        paragraph(summary)

    if c.get("skills"):
        section(t["skills"])
        paragraph("  ·  ".join(c["skills"]))

    if c.get("site_section") == "placed" or c.get("status") == "placed":
        if c.get("placed_company") or _pick(c, "placed_city", lang) or c.get("placed_date"):
            section(t["placement"])
            row(t["company"], c.get("placed_company"))
            row(t["city"], _pick(c, "placed_city", lang))
            row(t["date"], c.get("placed_date"))

    if include_private and c.get("notes"):
        section(t["notes"])
        paragraph(c["notes"])

    pdf.ln(6)
    pdf.set_font("DejaVu", "", 8)
    pdf.set_text_color(97, 112, 104)
    pdf.cell(0, 5, f"{t['generated']}: {datetime.now().strftime('%d.%m.%Y')}  ·  akberimpex.ru")

    return bytes(pdf.output())
