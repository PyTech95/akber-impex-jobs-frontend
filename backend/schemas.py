from datetime import datetime, date, time, timezone
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator
from .countries import validate_country

Language = Literal["ru", "en"]
Employment = Literal["full_time", "part_time", "contract", "temporary"]
RemoteMode = Literal["onsite", "hybrid", "remote"]
JobStatus = Literal["draft", "published", "closed"]
AppStatus = Literal["new", "reviewing", "shortlisted", "interview", "offered", "hired", "rejected", "withdrawn"]
Currency = Literal["RUB", "USD", "EUR", "INR"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    @field_validator("*", mode="before")
    @classmethod
    def reject_controls(cls, value):
        if isinstance(value, str) and any(ord(c) < 32 and c not in "\n\r\t" for c in value):
            raise ValueError("Unsupported control characters.")
        return value


class PasswordInput(Input):
    password: str = Field(min_length=12, max_length=128)


class Register(PasswordInput):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    preferred_language: Language = "ru"
    consent: Literal[True]


class Setup(PasswordInput):
    token: str = Field(min_length=1, max_length=256)
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr


class Login(Input):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ChangePassword(Input):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


class NonNullPatch(Input):
    @model_validator(mode="before")
    @classmethod
    def explicit_nulls(cls, values):
        if isinstance(values, dict):
            for key, value in values.items():
                if value is None and key not in {"salary_min", "salary_max", "valid_until"}:
                    raise ValueError(f"{key} cannot be null.")
        return values


class ProfilePatch(NonNullPatch):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=50)
    city: str | None = Field(default=None, max_length=120)
    headline: str | None = Field(default=None, max_length=200)
    experience: str | None = Field(default=None, max_length=10000)
    skills: str | None = Field(default=None, max_length=5000)
    preferred_language: Language | None = None


class CandidateCreate(PasswordInput):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(default="", max_length=50)
    city: str = Field(default="", max_length=120)
    headline: str = Field(default="", max_length=200)
    experience: str = Field(default="", max_length=10000)
    skills: str = Field(default="", max_length=5000)
    preferred_language: Language = "ru"


class CandidatePatch(ProfilePatch):
    admin_notes: str | None = Field(default=None, max_length=20000)
    active: bool | None = None


class JobCreate(Input):
    title_ru: str = Field(min_length=2, max_length=200)
    title_en: str = Field(min_length=2, max_length=200)
    description_ru: str = Field(default="", max_length=30000)
    description_en: str = Field(default="", max_length=30000)
    requirements_ru: str = Field(default="", max_length=20000)
    requirements_en: str = Field(default="", max_length=20000)
    city: str = Field(min_length=2, max_length=120)
    country_code: str = Field(default="RU", min_length=2, max_length=2)
    category: str = Field(min_length=2, max_length=120)
    employment_type: Employment = "full_time"
    remote_mode: RemoteMode = "onsite"
    salary_min: float | None = Field(default=None, ge=0, le=999999999, allow_inf_nan=False)
    salary_max: float | None = Field(default=None, ge=0, le=999999999, allow_inf_nan=False)
    currency: Currency = "RUB"
    status: JobStatus = "draft"
    valid_until: datetime | None = None
    country = field_validator("country_code", mode="before")(validate_country)

    @field_validator("valid_until", mode="before")
    @classmethod
    def parse_deadline(cls, value):
        if value in (None, ""):
            return None
        if isinstance(value, str) and len(value) == 10:
            return datetime.combine(date.fromisoformat(value), time(23, 59, 59), tzinfo=timezone.utc)
        return value

    @field_validator("valid_until")
    @classmethod
    def deadline_timezone(cls, value):
        if value and value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value


class JobPatch(NonNullPatch):
    title_ru: str | None = Field(default=None, min_length=2, max_length=200)
    title_en: str | None = Field(default=None, min_length=2, max_length=200)
    description_ru: str | None = Field(default=None, max_length=30000)
    description_en: str | None = Field(default=None, max_length=30000)
    requirements_ru: str | None = Field(default=None, max_length=20000)
    requirements_en: str | None = Field(default=None, max_length=20000)
    city: str | None = Field(default=None, min_length=2, max_length=120)
    country_code: str | None = Field(default=None, min_length=2, max_length=2)
    category: str | None = Field(default=None, min_length=2, max_length=120)
    employment_type: Employment | None = None
    remote_mode: RemoteMode | None = None
    salary_min: float | None = Field(default=None, ge=0, le=999999999, allow_inf_nan=False)
    salary_max: float | None = Field(default=None, ge=0, le=999999999, allow_inf_nan=False)
    currency: Currency | None = None
    status: JobStatus | None = None
    valid_until: datetime | None = None
    country = field_validator("country_code", mode="before")(validate_country)
    parse_deadline = field_validator("valid_until", mode="before")(JobCreate.parse_deadline.__func__)
    deadline_timezone = field_validator("valid_until")(JobCreate.deadline_timezone.__func__)


class Apply(Input):
    job_id: str = Field(min_length=1, max_length=36)
    message: str = Field(default="", max_length=10000)
    consent: Literal[True]


class ApplicationPatch(NonNullPatch):
    status: AppStatus | None = None
    admin_notes: str | None = Field(default=None, max_length=20000)


class EnquiryCreate(Input):
    type: Literal["employer", "general"]
    name: str = Field(min_length=2, max_length=120)
    company: str = Field(default="", max_length=200)
    email: EmailStr
    phone: str = Field(default="", max_length=50)
    role: str = Field(default="", max_length=200)
    city: str = Field(default="", max_length=120)
    message: str = Field(min_length=10, max_length=10000)
    consent: Literal[True]
    website: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def employer_fields(self):
        if self.type == "employer" and (len(self.company) < 2 or len(self.role) < 2):
            raise ValueError("Employer enquiries require a company and role.")
        return self


class EnquiryPatch(NonNullPatch):
    status: Literal["new", "contacted", "closed"] | None = None
    admin_notes: str | None = Field(default=None, max_length=20000)


class SettingsPatch(NonNullPatch):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    city: str | None = Field(default=None, max_length=120)
    contact_email: str | None = Field(default=None, max_length=254)
    contact_phone: str | None = Field(default=None, max_length=50)
    website_url: str | None = Field(default=None, max_length=500)
    privacy_email: str | None = Field(default=None, max_length=254)

    @field_validator("contact_email", "privacy_email")
    @classmethod
    def email_or_empty(cls, value):
        if value:
            from email_validator import validate_email
            return validate_email(value, check_deliverability=False).normalized
        return value

    @field_validator("website_url")
    @classmethod
    def safe_url(cls, value):
        if value:
            parsed = urlsplit(value)
            if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
                raise ValueError("Use a valid HTTPS URL without credentials.")
        return value
