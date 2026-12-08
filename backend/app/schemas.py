"""Request bodies. Update models are fully optional so the admin can send only
the fields that changed."""
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

CandidateStatus = Literal[
    "new", "screening", "shortlisted", "interview", "offer", "visa", "placed", "rejected"
]
SiteSection = Literal["hidden", "profiles", "placed"]
ApplicationStatus = Literal[
    "new", "reviewed", "shortlisted", "interview", "offer", "hired", "rejected"
]
JobStatus = Literal["draft", "published", "closed"]
Employment = Literal["full_time", "rotation", "contract", "part_time"]
MessageStatus = Literal["new", "read", "archived"]


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=160)
    password: str = Field(min_length=8, max_length=64)
    phone: str = Field(default="", max_length=40)
    consent: bool = False


class LoginIn(BaseModel):
    email: str = Field(max_length=160)
    password: str = Field(max_length=128)


class PasswordIn(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=8, max_length=64)


class CandidateIn(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    public_name: Optional[str] = Field(None, max_length=120)
    email: Optional[str] = Field(None, max_length=160)
    phone: Optional[str] = Field(None, max_length=40)
    country: Optional[str] = Field(None, max_length=80)
    city: Optional[str] = Field(None, max_length=80)
    department_id: Optional[str] = Field(None, max_length=40)
    position_ru: Optional[str] = Field(None, max_length=160)
    position_en: Optional[str] = Field(None, max_length=160)
    experience_years: Optional[int] = Field(None, ge=0, le=60)
    skills: Optional[List[str]] = None
    languages: Optional[List[str]] = None
    education: Optional[str] = Field(None, max_length=300)
    summary_ru: Optional[str] = Field(None, max_length=3000)
    summary_en: Optional[str] = Field(None, max_length=3000)
    has_passport: Optional[bool] = None
    status: Optional[CandidateStatus] = None
    site_section: Optional[SiteSection] = None
    featured: Optional[bool] = None
    placed_company: Optional[str] = Field(None, max_length=160)
    placed_city_ru: Optional[str] = Field(None, max_length=80)
    placed_city_en: Optional[str] = Field(None, max_length=80)
    placed_date: Optional[str] = Field(None, max_length=20)
    quote_ru: Optional[str] = Field(None, max_length=600)
    quote_en: Optional[str] = Field(None, max_length=600)
    notes: Optional[str] = Field(None, max_length=3000)


class ProfileIn(BaseModel):
    """What a candidate may change in their own profile."""
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    phone: Optional[str] = Field(None, max_length=40)
    country: Optional[str] = Field(None, max_length=80)
    city: Optional[str] = Field(None, max_length=80)
    department_id: Optional[str] = Field(None, max_length=40)
    position: Optional[str] = Field(None, max_length=160)
    summary: Optional[str] = Field(None, max_length=3000)
    experience_years: Optional[int] = Field(None, ge=0, le=60)
    skills: Optional[List[str]] = None
    languages: Optional[List[str]] = None
    education: Optional[str] = Field(None, max_length=300)
    has_passport: Optional[bool] = None
    lang: Literal["ru", "en"] = "ru"


class JobIn(BaseModel):
    title_ru: Optional[str] = Field(None, max_length=160)
    title_en: Optional[str] = Field(None, max_length=160)
    department_id: Optional[str] = Field(None, max_length=40)
    city_ru: Optional[str] = Field(None, max_length=80)
    city_en: Optional[str] = Field(None, max_length=80)
    salary_min: Optional[int] = Field(None, ge=0)
    salary_max: Optional[int] = Field(None, ge=0)
    currency: Optional[str] = Field(None, max_length=8)
    employment: Optional[Employment] = None
    vacancies: Optional[int] = Field(None, ge=0, le=100000)
    description_ru: Optional[str] = Field(None, max_length=6000)
    description_en: Optional[str] = Field(None, max_length=6000)
    requirements_ru: Optional[str] = Field(None, max_length=4000)
    requirements_en: Optional[str] = Field(None, max_length=4000)
    benefits_ru: Optional[str] = Field(None, max_length=4000)
    benefits_en: Optional[str] = Field(None, max_length=4000)
    status: Optional[JobStatus] = None
    featured: Optional[bool] = None


class DepartmentIn(BaseModel):
    name_ru: Optional[str] = Field(None, max_length=120)
    name_en: Optional[str] = Field(None, max_length=120)
    description_ru: Optional[str] = Field(None, max_length=400)
    description_en: Optional[str] = Field(None, max_length=400)
    icon: Optional[str] = Field(None, max_length=40)
    order: Optional[int] = Field(None, ge=0, le=9999)
    active: Optional[bool] = None


class ProductCategoryIn(BaseModel):
    """A main heading of the product catalogue, e.g. Vegetables."""
    name_ru: Optional[str] = Field(None, max_length=120)
    name_en: Optional[str] = Field(None, max_length=120)
    description_ru: Optional[str] = Field(None, max_length=600)
    description_en: Optional[str] = Field(None, max_length=600)
    icon: Optional[str] = Field(None, max_length=40)
    order: Optional[int] = Field(None, ge=0, le=9999)
    active: Optional[bool] = None


class ProductIn(BaseModel):
    """A product inside a category, e.g. Carrot."""
    category_id: Optional[str] = Field(None, max_length=40)
    name_ru: Optional[str] = Field(None, max_length=160)
    name_en: Optional[str] = Field(None, max_length=160)
    description_ru: Optional[str] = Field(None, max_length=600)
    description_en: Optional[str] = Field(None, max_length=600)
    order: Optional[int] = Field(None, ge=0, le=9999)
    active: Optional[bool] = None


class MessageIn(BaseModel):
    type: Literal["contact", "employer", "product"] = "contact"
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=160)
    phone: str = Field(default="", max_length=40)
    city: str = Field(default="", max_length=80)
    company: str = Field(default="", max_length=160)
    position: str = Field(default="", max_length=160)
    headcount: str = Field(default="", max_length=40)
    candidate_code: str = Field(default="", max_length=20)
    product: str = Field(default="", max_length=200)  # product enquiries
    message: str = Field(default="", max_length=4000)
    consent: bool = False
    website: str = Field(default="", max_length=200)  # honeypot, must stay empty


class ApplyIn(BaseModel):
    job_id: str = Field(max_length=40)
    message: str = Field(default="", max_length=2000)


class ApplicationUpdate(BaseModel):
    status: ApplicationStatus


class MessageUpdate(BaseModel):
    status: MessageStatus


class Step(BaseModel):
    title_ru: str = Field(default="", max_length=200)
    title_en: str = Field(default="", max_length=200)
    text_ru: str = Field(default="", max_length=1500)
    text_en: str = Field(default="", max_length=1500)


class Faq(BaseModel):
    q_ru: str = Field(default="", max_length=300)
    q_en: str = Field(default="", max_length=300)
    a_ru: str = Field(default="", max_length=2000)
    a_en: str = Field(default="", max_length=2000)


class SettingsIn(BaseModel):
    phone: Optional[str] = Field(None, max_length=60)
    phone_label_ru: Optional[str] = Field(None, max_length=80)
    phone_label_en: Optional[str] = Field(None, max_length=80)
    email: Optional[str] = Field(None, max_length=160)
    whatsapp: Optional[str] = Field(None, max_length=60)
    telegram: Optional[str] = Field(None, max_length=80)
    address_ru: Optional[str] = Field(None, max_length=300)
    address_en: Optional[str] = Field(None, max_length=300)
    hours_ru: Optional[str] = Field(None, max_length=160)
    hours_en: Optional[str] = Field(None, max_length=160)
    about_ru: Optional[str] = Field(None, max_length=6000)
    about_en: Optional[str] = Field(None, max_length=6000)
    visa_steps: Optional[List[Step]] = Field(None, max_length=20)
    faqs: Optional[List[Faq]] = Field(None, max_length=40)
