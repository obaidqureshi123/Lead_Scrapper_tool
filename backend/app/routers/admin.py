from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from ..config import get_env_gemini_key, get_env_serper_key
from ..database import get_db
from ..models import Lead, Settings, Skill, User
from ..schemas import (
    AdminDashboardOut,
    AdminSettingsOut,
    AdminSettingsUpdate,
    AdminUserCreditUpdate,
    AdminUserStatusUpdate,
    ApiKeyStatusOut,
    LeadOut,
    SkillCreate,
    SkillUpdate,
    UserOut,
)
from ..services.auth import require_admin
from ..services.credits import (
    build_credit_summary_for_user,
    build_skill_out,
    build_user_out,
    ensure_daily_reset,
    rebalance_skills_for_user,
)

router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)


def _mask_key(value: str | None) -> str:
    if not value:
        return ""
    stripped = value.strip()
    if len(stripped) <= 8:
        return "•" * len(stripped)
    return f"{stripped[:4]}{'•' * 8}{stripped[-4:]}"


def _build_key_status(db_value: str | None, env_value: str | None) -> ApiKeyStatusOut:
    db_clean = (db_value or "").strip()
    env_clean = (env_value or "").strip()
    if db_clean:
        return ApiKeyStatusOut(
            configured=True,
            source="database",
            masked_value=_mask_key(db_clean),
        )
    if env_clean:
        return ApiKeyStatusOut(
            configured=True,
            source="env",
            masked_value=_mask_key(env_clean),
        )
    return ApiKeyStatusOut(configured=False, source="missing", masked_value="")


def _build_dashboard(
    db: Session,
    settings: Settings,
    admin_user: User,
    unallocated: int = 0,
) -> AdminDashboardOut:
    skills = (
        db.query(Skill)
        .filter(Skill.user_id == admin_user.id)
        .order_by(Skill.id.asc())
        .all()
    )
    if unallocated == 0:
        active_skills = [s for s in skills if s.is_active]
        if active_skills and all(s.is_custom_locked for s in active_skills):
            unallocated = max(
                0,
                admin_user.daily_credit_limit - sum(s.allocated_credits for s in active_skills),
            )

    return AdminDashboardOut(
        settings=AdminSettingsOut(
            daily_total_credits=settings.daily_total_credits,
            default_user_credits=settings.default_user_credits,
            last_reset_date=settings.last_reset_date,
            serper_api_key=_build_key_status(settings.serper_api_key, get_env_serper_key()),
            gemini_api_key=_build_key_status(settings.gemini_api_key, get_env_gemini_key()),
        ),
        credits=build_credit_summary_for_user(db, admin_user),
        skills=[build_skill_out(s) for s in skills],
        unallocated_credits=unallocated,
    )


@router.get("/dashboard", response_model=AdminDashboardOut)
def get_admin_dashboard(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = ensure_daily_reset(db, admin_user)
    return _build_dashboard(db, settings, admin_user)


@router.put("/settings", response_model=AdminDashboardOut)
def update_admin_settings(
    payload: AdminSettingsUpdate,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = ensure_daily_reset(db, admin_user)

    if payload.daily_total_credits is not None:
        settings.daily_total_credits = payload.daily_total_credits
        admin_user.daily_credit_limit = payload.daily_total_credits

    if payload.default_user_credits is not None:
        settings.default_user_credits = payload.default_user_credits

    if payload.serper_api_key is not None:
        cleaned = payload.serper_api_key.strip()
        settings.serper_api_key = cleaned or None

    if payload.gemini_api_key is not None:
        cleaned = payload.gemini_api_key.strip()
        settings.gemini_api_key = cleaned or None

    unallocated = rebalance_skills_for_user(db, admin_user)
    db.commit()
    db.refresh(settings)
    return _build_dashboard(db, settings, admin_user, unallocated)


# --- Admin User Account Management ---
@router.get("/users", response_model=list[UserOut])
def list_registered_users(
    q: str = Query(default=""),
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, admin_user)
    query = db.query(User).filter(User.role != "admin")
    search_term = q.strip()
    if search_term:
        like_term = f"%{search_term}%"
        query = query.filter(
            or_(
                User.full_name.ilike(like_term),
                User.username.ilike(like_term),
                User.company_name.ilike(like_term),
                User.email.ilike(like_term),
            )
        )
    users = query.order_by(User.created_at.desc(), User.id.desc()).all()
    return [build_user_out(db, u) for u in users]


@router.patch("/users/{user_id}/credits", response_model=UserOut)
def update_user_daily_credits(
    user_id: int,
    payload: AdminUserCreditUpdate,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, admin_user)
    user = db.query(User).filter(User.id == user_id, User.role != "admin").first()
    if not user:
        raise HTTPException(status_code=404, detail="User account not found.")

    user.daily_credit_limit = payload.daily_credit_limit
    # Clear any stale custom locks if needed and rebalance user's active skills to match new limit
    db.query(Skill).filter(Skill.user_id == user.id).update({Skill.is_custom_locked: False})
    db.flush()
    rebalance_skills_for_user(db, user)
    db.commit()
    db.refresh(user)
    return build_user_out(db, user)


@router.patch("/users/{user_id}/status", response_model=UserOut)
def update_user_status(
    user_id: int,
    payload: AdminUserStatusUpdate,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, admin_user)
    user = db.query(User).filter(User.id == user_id, User.role != "admin").first()
    if not user:
        raise HTTPException(status_code=404, detail="User account not found.")

    user.status = payload.status
    db.commit()
    db.refresh(user)
    return build_user_out(db, user)


# --- Admin Skill Management (scoped to Admin workspace) ---
@router.post("/skills", response_model=AdminDashboardOut, status_code=201)
def create_skill(
    payload: SkillCreate,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = ensure_daily_reset(db, admin_user)

    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Skill name cannot be empty.")

    existing = (
        db.query(Skill)
        .filter(Skill.user_id == admin_user.id, func.lower(Skill.name) == name.lower())
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail=f'Skill "{name}" already exists.')

    custom_query = payload.custom_query.strip() if payload.custom_query else None
    has_manual_alloc = payload.allocated_credits is not None and payload.is_active

    skill = Skill(
        user_id=admin_user.id,
        name=name,
        custom_query=custom_query or None,
        allocated_credits=payload.allocated_credits if has_manual_alloc else 0,
        used_today=0,
        is_custom_locked=has_manual_alloc,
        is_active=payload.is_active,
    )
    db.add(skill)
    db.flush()

    unallocated = rebalance_skills_for_user(db, admin_user)
    db.commit()
    return _build_dashboard(db, settings, admin_user, unallocated)


@router.patch("/skills/{skill_id}", response_model=AdminDashboardOut)
def update_skill(
    skill_id: int,
    payload: SkillUpdate,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = ensure_daily_reset(db, admin_user)

    skill = db.query(Skill).filter(Skill.id == skill_id, Skill.user_id == admin_user.id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found.")

    if payload.name is not None:
        cleaned_name = payload.name.strip()
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="Skill name cannot be empty.")
        conflict = (
            db.query(Skill)
            .filter(
                Skill.user_id == admin_user.id,
                func.lower(Skill.name) == cleaned_name.lower(),
                Skill.id != skill_id,
            )
            .first()
        )
        if conflict:
            raise HTTPException(status_code=400, detail=f'Skill "{cleaned_name}" already exists.')
        skill.name = cleaned_name

    if payload.custom_query is not None:
        skill.custom_query = payload.custom_query.strip() or None

    if payload.is_active is not None:
        skill.is_active = payload.is_active

    if payload.allocated_credits is not None:
        skill.allocated_credits = payload.allocated_credits
        if payload.is_custom_locked is not False:
            skill.is_custom_locked = True

    if payload.is_custom_locked is not None:
        skill.is_custom_locked = payload.is_custom_locked

    unallocated = rebalance_skills_for_user(db, admin_user)
    db.commit()
    return _build_dashboard(db, settings, admin_user, unallocated)


@router.delete("/skills/{skill_id}", response_model=AdminDashboardOut)
def delete_skill(
    skill_id: int,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = ensure_daily_reset(db, admin_user)

    skill = db.query(Skill).filter(Skill.id == skill_id, Skill.user_id == admin_user.id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found.")

    db.delete(skill)
    db.flush()

    unallocated = rebalance_skills_for_user(db, admin_user)
    db.commit()
    return _build_dashboard(db, settings, admin_user, unallocated)


@router.post("/skills/reset-locks", response_model=AdminDashboardOut)
def reset_locks_and_balance(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = ensure_daily_reset(db, admin_user)
    db.query(Skill).filter(Skill.user_id == admin_user.id).update({Skill.is_custom_locked: False})
    db.flush()
    unallocated = rebalance_skills_for_user(db, admin_user)
    db.commit()
    return _build_dashboard(db, settings, admin_user, unallocated)


@router.get("/leads", response_model=list[LeadOut])
def list_admin_leads(
    q: str = Query(default=""),
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, admin_user)
    query = (
        db.query(Lead)
        .options(joinedload(Lead.skill), joinedload(Lead.owner))
        .join(Skill, Lead.skill_id == Skill.id)
    )
    search_term = q.strip()
    if search_term:
        like_term = f"%{search_term}%"
        query = query.filter(
            or_(
                Lead.client_name.ilike(like_term),
                Lead.company_name.ilike(like_term),
                Lead.contact_phone.ilike(like_term),
                Lead.contact_email.ilike(like_term),
                Lead.requirement_summary.ilike(like_term),
                Lead.contact_clues.ilike(like_term),
                Lead.platform.ilike(like_term),
                Skill.name.ilike(like_term),
            )
        )
    leads = query.order_by(Lead.created_at.desc(), Lead.id.desc()).all()
    return [
        LeadOut(
            id=lead.id,
            user_id=lead.user_id,
            owner_username=lead.owner.username if lead.owner else None,
            skill_id=lead.skill_id,
            skill_name=lead.skill.name if lead.skill else "Unknown",
            platform=lead.platform,
            client_name=lead.client_name,
            company_name=lead.company_name,
            contact_phone=lead.contact_phone,
            contact_email=lead.contact_email,
            linkedin_url=lead.linkedin_url,
            website_url=lead.website_url,
            requirement_summary=lead.requirement_summary,
            contact_clues=lead.contact_clues,
            match_score=lead.match_score,
            post_url=lead.post_url,
            post_date=lead.post_date,
            location=lead.location,
            is_archived=bool(lead.is_archived),
            created_at=lead.created_at,
        )
        for lead in leads
    ]


@router.delete("/leads/{lead_id}")
def delete_admin_lead(
    lead_id: int,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, admin_user)
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found.")
    db.delete(lead)
    db.commit()
    return {"deleted": True, "id": lead_id}
