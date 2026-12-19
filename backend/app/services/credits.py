from datetime import date

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..config import get_admin_credentials
from ..models import Settings, Skill, User
from ..schemas import CreditSummaryOut, SkillOut, UserOut
from .auth import hash_password

DEFAULT_DAILY_CREDITS = 83
DEFAULT_USER_CREDITS = 80
DEFAULT_SKILLS = [
    "Website Development",
    "App Development",
    "AI Automation",
    "Duct Cleaning",
]


def get_today_str() -> str:
    return date.today().isoformat()


def ensure_admin_user(db: Session, settings: Settings) -> User:
    """Ensure the Admin User record exists and stays synced with ADMIN_EMAIL / daily_total_credits."""
    admin_email, _ = get_admin_credentials()
    resolved_email = (admin_email or "admin@leadpulse.local").lower()

    admin_user = db.query(User).filter(User.role == "admin").order_by(User.id.asc()).first()
    today = get_today_str()
    if not admin_user:
        # Check if id=1 exists as non-admin? Usually id=1 is first created here on startup
        admin_user = User(
            full_name="Administrator",
            company_name="LeadPulse Admin",
            email=resolved_email,
            username="admin",
            password_hash=hash_password("env-managed-admin"),
            role="admin",
            status="active",
            daily_credit_limit=settings.daily_total_credits,
            last_reset_date=today,
        )
        db.add(admin_user)
        db.flush()
    else:
        if admin_user.email != resolved_email:
            admin_user.email = resolved_email
        if admin_user.daily_credit_limit != settings.daily_total_credits:
            admin_user.daily_credit_limit = settings.daily_total_credits
        admin_user.status = "active"
    return admin_user


def seed_initial_data(db: Session) -> Settings:
    """Create initial settings, admin account, and starter skills on first startup."""
    today = get_today_str()
    settings = db.query(Settings).filter(Settings.id == 1).first()
    if not settings:
        settings = Settings(
            id=1,
            daily_total_credits=DEFAULT_DAILY_CREDITS,
            default_user_credits=DEFAULT_USER_CREDITS,
            serper_api_key=None,
            gemini_api_key=None,
            last_reset_date=today,
        )
        db.add(settings)
        db.flush()

    admin_user = ensure_admin_user(db, settings)
    existing_admin_skills = db.query(Skill).filter(Skill.user_id == admin_user.id).count()
    if existing_admin_skills == 0:
        for name in DEFAULT_SKILLS:
            db.add(
                Skill(
                    user_id=admin_user.id,
                    name=name,
                    custom_query=None,
                    allocated_credits=0,
                    used_today=0,
                    is_custom_locked=False,
                    is_active=True,
                )
            )
        db.flush()
        rebalance_skills_for_user(db, admin_user)
    db.commit()
    db.refresh(settings)
    return settings


def seed_starter_skills_for_user(db: Session, user: User) -> None:
    """Seed the 4 starter skills for a newly registered user, balanced to their credit limit."""
    existing = db.query(Skill).filter(Skill.user_id == user.id).count()
    if existing > 0:
        return
    for name in DEFAULT_SKILLS:
        db.add(
            Skill(
                user_id=user.id,
                name=name,
                custom_query=None,
                allocated_credits=0,
                used_today=0,
                is_custom_locked=False,
                is_active=True,
            )
        )
    db.flush()
    rebalance_skills_for_user(db, user)


def ensure_daily_reset(db: Session, user: User | None = None) -> Settings:
    """Check midnight date boundary on every API read/write and reset used_today when day changes."""
    settings = db.query(Settings).filter(Settings.id == 1).first()
    if not settings:
        settings = seed_initial_data(db)

    today = get_today_str()
    if settings.last_reset_date != today:
        db.query(Skill).update({Skill.used_today: 0})
        db.query(User).update({User.last_reset_date: today})
        settings.last_reset_date = today
        db.commit()
        db.refresh(settings)
        if user:
            db.refresh(user)
    elif user and user.last_reset_date != today:
        db.query(Skill).filter(Skill.user_id == user.id).update({Skill.used_today: 0})
        user.last_reset_date = today
        db.commit()
        db.refresh(user)

    return settings


def rebalance_skills_for_user(db: Session, user: User) -> int:
    """
    Distribute user.daily_credit_limit across that user's active skills:
    - Locked active skills keep their allocated_credits.
    - Remaining credits are divided evenly across unlocked active skills.
    - Inactive skills get allocated_credits = 0.
    """
    all_skills = (
        db.query(Skill)
        .filter(Skill.user_id == user.id)
        .order_by(Skill.id.asc())
        .all()
    )
    active_skills = [s for s in all_skills if s.is_active]
    inactive_skills = [s for s in all_skills if not s.is_active]

    for inactive in inactive_skills:
        inactive.allocated_credits = 0
        inactive.is_custom_locked = False

    locked_active = [s for s in active_skills if s.is_custom_locked]
    unlocked_active = [s for s in active_skills if not s.is_custom_locked]

    locked_total = sum(s.allocated_credits for s in locked_active)
    if locked_total > user.daily_credit_limit:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Locked active skills total ({locked_total}) exceeds the daily credit limit "
                f"({user.daily_credit_limit}). Lower locked limits or raise the daily goal."
            ),
        )

    remaining = user.daily_credit_limit - locked_total
    if not unlocked_active:
        return remaining

    base = remaining // len(unlocked_active)
    extra = remaining % len(unlocked_active)
    for idx, skill in enumerate(unlocked_active):
        skill.allocated_credits = base + (1 if idx < extra else 0)

    return 0


def build_skill_out(skill: Skill) -> SkillOut:
    remaining = max(0, skill.allocated_credits - skill.used_today) if skill.is_active else 0
    return SkillOut(
        id=skill.id,
        name=skill.name,
        custom_query=skill.custom_query,
        allocated_credits=skill.allocated_credits,
        used_today=skill.used_today,
        remaining_today=remaining,
        is_custom_locked=skill.is_custom_locked,
        is_active=skill.is_active,
    )


def build_credit_summary_for_user(db: Session, user: User) -> CreditSummaryOut:
    user_skills = db.query(Skill).filter(Skill.user_id == user.id).all()
    total_used = sum(s.used_today for s in user_skills)
    total_remaining = max(0, user.daily_credit_limit - total_used)
    return CreditSummaryOut(
        daily_total_credits=user.daily_credit_limit,
        total_used_today=total_used,
        total_remaining_today=total_remaining,
        last_reset_date=user.last_reset_date,
    )


def build_user_out(db: Session, user: User) -> UserOut:
    user_skills = db.query(Skill).filter(Skill.user_id == user.id).all()
    used_today = sum(s.used_today for s in user_skills)
    remaining_today = max(0, user.daily_credit_limit - used_today)
    return UserOut(
        id=user.id,
        full_name=user.full_name,
        company_name=user.company_name,
        email=user.email,
        username=user.username,
        role=user.role,
        status=user.status,
        daily_credit_limit=user.daily_credit_limit,
        used_today=used_today,
        remaining_today=remaining_today,
        created_at=user.created_at,
    )
