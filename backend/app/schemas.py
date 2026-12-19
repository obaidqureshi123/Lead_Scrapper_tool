from datetime import datetime
from typing import Literal, Optional

from pydantic import AliasChoices, BaseModel, Field


DateRangeLiteral = Literal["12h", "24h", "7d", "30d", "all"]
UserRoleLiteral = Literal["user", "admin"]
UserStatusLiteral = Literal["active", "disabled"]


# --- Auth & User schemas ---
class SignUpRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    company_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=180)
    password: str = Field(min_length=8, max_length=128)


class SignUpResponseOut(BaseModel):
    username: str
    full_name: str
    company_name: str
    email: str
    daily_credit_limit: int
    status: str


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=1, max_length=180)
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    id: int
    full_name: str
    company_name: str
    email: str
    username: str
    role: str
    status: str
    daily_credit_limit: int
    used_today: int = 0
    remaining_today: int = 0
    created_at: datetime


class AuthTokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AdminUserCreditUpdate(BaseModel):
    daily_credit_limit: int = Field(ge=1, le=10000)


class AdminUserStatusUpdate(BaseModel):
    status: UserStatusLiteral


# --- Gemini structured output schemas ---
class VerifiedLeadItem(BaseModel):
    index: int
    is_genuine_client: bool
    match_score: int = Field(ge=0, le=100)
    client_name: str
    company_name: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    linkedin_url: Optional[str] = None
    website_url: Optional[str] = None
    requirement_summary: str
    contact_clues: str = "Not listed in post"


class GeminiLeadsResponse(BaseModel):
    leads: list[VerifiedLeadItem]


class EnrichedLeadItem(BaseModel):
    index: int
    client_name: str
    company_name: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    linkedin_url: Optional[str] = None
    website_url: Optional[str] = None
    post_url: str
    platform: str
    requirement_summary: str
    match_score: int = Field(ge=0, le=100)


class EnrichedLeadsResponse(BaseModel):
    leads: list[EnrichedLeadItem]


class FollowUpContactResult(BaseModel):
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    linkedin_url: Optional[str] = None
    website_url: Optional[str] = None


# --- Skill schemas ---
class SkillOut(BaseModel):
    id: int
    name: str
    custom_query: Optional[str] = None
    allocated_credits: int
    used_today: int
    remaining_today: int
    is_custom_locked: bool
    is_active: bool

    model_config = {"from_attributes": True}


class SkillCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    custom_query: Optional[str] = None
    allocated_credits: Optional[int] = Field(default=None, ge=0)
    is_active: bool = True


class SkillUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    custom_query: Optional[str] = None
    allocated_credits: Optional[int] = Field(default=None, ge=0)
    is_custom_locked: Optional[bool] = None
    is_active: Optional[bool] = None


# --- Lead schemas ---
class LeadOut(BaseModel):
    id: int
    user_id: int
    owner_username: Optional[str] = None
    skill_id: int
    skill_name: str
    platform: str
    client_name: str
    company_name: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    linkedin_url: Optional[str] = None
    website_url: Optional[str] = None
    requirement_summary: str
    contact_clues: str
    match_score: int
    post_url: str
    post_date: str
    location: Optional[str] = None
    is_archived: bool = False
    created_at: datetime


# --- Settings / Overview schemas ---
class CreditSummaryOut(BaseModel):
    daily_total_credits: int
    total_used_today: int
    total_remaining_today: int
    last_reset_date: str


class PublicOverviewOut(BaseModel):
    credits: CreditSummaryOut
    skills: list[SkillOut]


class ScrapeRequest(BaseModel):
    date_range: DateRangeLiteral = Field(
        default="7d",
        validation_alias=AliasChoices("date_range", "time_filter"),
    )
    platform: str = "All"
    location: Optional[str] = None


class ScrapeResponseOut(BaseModel):
    skill: SkillOut
    credits: CreditSummaryOut
    raw_count: int
    verified_saved_count: int
    duplicates_skipped: int
    archived_previous_count: int = 0
    new_leads: list[LeadOut]


class ApiKeyStatusOut(BaseModel):
    configured: bool
    source: Literal["database", "env", "missing"]
    masked_value: str


class AdminSettingsOut(BaseModel):
    daily_total_credits: int
    default_user_credits: int
    last_reset_date: str
    serper_api_key: ApiKeyStatusOut
    gemini_api_key: ApiKeyStatusOut


class AdminSettingsUpdate(BaseModel):
    daily_total_credits: Optional[int] = Field(default=None, ge=1)
    default_user_credits: Optional[int] = Field(default=None, ge=1)
    serper_api_key: Optional[str] = None
    gemini_api_key: Optional[str] = None


class AdminDashboardOut(BaseModel):
    settings: AdminSettingsOut
    credits: CreditSummaryOut
    skills: list[SkillOut]
    unallocated_credits: int = 0
