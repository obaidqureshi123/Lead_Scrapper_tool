from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from .database import Base


class Settings(Base):
    __tablename__ = "settings"

    id = Column(Integer, primary_key=True, default=1)
    daily_total_credits = Column(Integer, nullable=False, default=83)
    default_user_credits = Column(Integer, nullable=False, default=80)
    serper_api_key = Column(String, nullable=True)
    gemini_api_key = Column(String, nullable=True)
    last_reset_date = Column(String(10), nullable=False)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String, nullable=False)
    company_name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False, index=True)
    username = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False, default="user")  # "user" | "admin"
    status = Column(String, nullable=False, default="active")  # "active" | "disabled"
    daily_credit_limit = Column(Integer, nullable=False, default=80)
    last_reset_date = Column(String(10), nullable=False)
    created_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    skills = relationship("Skill", back_populates="owner", cascade="all, delete-orphan")
    leads = relationship("Lead", back_populates="owner", cascade="all, delete-orphan")


class Skill(Base):
    __tablename__ = "skills"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_skills_user_name"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String, nullable=False, index=True)
    custom_query = Column(String, nullable=True)
    allocated_credits = Column(Integer, nullable=False, default=0)
    used_today = Column(Integer, nullable=False, default=0)
    is_custom_locked = Column(Boolean, nullable=False, default=False)
    is_active = Column(Boolean, nullable=False, default=True)

    owner = relationship("User", back_populates="skills")
    leads = relationship("Lead", back_populates="skill", cascade="all, delete-orphan")


class Lead(Base):
    __tablename__ = "leads"
    __table_args__ = (
        UniqueConstraint("user_id", "post_url", name="uq_leads_user_post_url"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True)
    platform = Column(String, nullable=False, index=True)
    client_name = Column(String, nullable=False)
    company_name = Column(String, nullable=True)
    contact_phone = Column(String, nullable=True)
    contact_email = Column(String, nullable=True)
    linkedin_url = Column(String, nullable=True)
    website_url = Column(String, nullable=True)
    requirement_summary = Column(Text, nullable=False)
    contact_clues = Column(String, nullable=False)
    match_score = Column(Integer, nullable=False, index=True)
    post_url = Column(String, nullable=False, index=True)
    post_date = Column(String, nullable=False, default="Recent")
    location = Column(String, nullable=True, index=True)
    is_archived = Column(Boolean, nullable=False, default=False, index=True)
    created_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    owner = relationship("User", back_populates="leads")
    skill = relationship("Skill", back_populates="leads")
