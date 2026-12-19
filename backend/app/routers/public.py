from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Optional

import requests
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from ..config import resolve_api_keys
from ..database import get_db
from ..models import Lead, Skill, User
from ..schemas import (
    DateRangeLiteral,
    LeadOut,
    PublicOverviewOut,
    ScrapeRequest,
    ScrapeResponseOut,
    SkillCreate,
)
from ..services.auth import get_current_user
from ..services.credits import (
    build_credit_summary_for_user,
    build_skill_out,
    ensure_daily_reset,
    rebalance_skills_for_user,
)
from ..services.gemini import (
    enrich_qualified_leads_with_gemini,
    extract_followup_contact_with_gemini,
    verify_leads_with_gemini,
)
from ..services.platforms import detect_platform, is_scrapeable_url
from ..services.researchers import run_dual_researchers, search_followup_contact
from ..services.serper import resolve_google_redirect_url, scrape_page_content

router = APIRouter(prefix="/api", tags=["workspace"])

_NULL_TOKENS = {"", "null", "none", "n/a", "na", "not listed", "not listed in post"}
_GENERIC_NAMES = {
    "project owner",
    "community poster",
    "poster",
    "unknown",
    "anonymous",
    "client",
    "hiring manager",
}


def _clean_optional(value: Optional[str], max_len: int = 240) -> Optional[str]:
    if not value:
        return None
    cleaned = value.strip()
    if cleaned.lower() in _NULL_TOKENS:
        return None
    return cleaned[:max_len]


def _clean_url(value: Optional[str]) -> Optional[str]:
    cleaned = _clean_optional(value, 500)
    if not cleaned:
        return None
    if cleaned.startswith(("http://", "https://")):
        return cleaned
    return None


def _compose_contact_clues(
    phone: Optional[str],
    email: Optional[str],
    company: Optional[str],
    linkedin: Optional[str],
    website: Optional[str],
    fallback: Optional[str] = None,
) -> str:
    parts: list[str] = []
    if phone:
        parts.append(f"Phone: {phone}")
    if email:
        parts.append(f"Email: {email}")
    if company:
        parts.append(f"Company: {company}")
    if linkedin:
        parts.append(f"LinkedIn: {linkedin}")
    if website:
        parts.append(f"Web: {website}")
    if parts:
        return " | ".join(parts)[:300]
    fb = _clean_optional(fallback, 300)
    return fb or "Not listed in post"


def _lead_to_out(lead: Lead) -> LeadOut:
    return LeadOut(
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


def _user_overview(db: Session, user: User) -> PublicOverviewOut:
    active_skills = (
        db.query(Skill)
        .filter(Skill.user_id == user.id, Skill.is_active.is_(True))
        .order_by(Skill.id.asc())
        .all()
    )
    return PublicOverviewOut(
        credits=build_credit_summary_for_user(db, user),
        skills=[build_skill_out(s) for s in active_skills],
    )


@router.get("/overview", response_model=PublicOverviewOut)
def get_public_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, current_user)
    return _user_overview(db, current_user)


@router.post("/skills", response_model=PublicOverviewOut, status_code=201)
def create_user_skill(
    payload: SkillCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allow logged-in user (or admin) to add their own skill within their assigned daily credit limit."""
    ensure_daily_reset(db, current_user)

    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Skill name cannot be empty.")

    existing = (
        db.query(Skill)
        .filter(Skill.user_id == current_user.id, func.lower(Skill.name) == name.lower())
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail=f'Skill "{name}" already exists.')

    custom_query = payload.custom_query.strip() if payload.custom_query else None

    skill = Skill(
        user_id=current_user.id,
        name=name,
        custom_query=custom_query or None,
        allocated_credits=0,
        used_today=0,
        is_custom_locked=False,
        is_active=True,
    )
    db.add(skill)
    db.flush()

    rebalance_skills_for_user(db, current_user)
    db.commit()
    return _user_overview(db, current_user)


@router.delete("/skills/{skill_id}", response_model=PublicOverviewOut)
def delete_user_skill(
    skill_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, current_user)

    skill = db.query(Skill).filter(Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found.")
    if skill.user_id != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized to delete this skill.")

    owner = db.query(User).filter(User.id == skill.user_id).first() or current_user
    db.delete(skill)
    db.flush()
    rebalance_skills_for_user(db, owner)
    db.commit()
    return _user_overview(db, current_user)


@router.get("/leads", response_model=list[LeadOut])
def list_public_leads(
    platform: str = Query(default="All"),
    date_range: DateRangeLiteral = Query(default="7d"),
    min_score: int = Query(default=75, ge=0, le=100),
    skill_id: Optional[int] = Query(default=None),
    include_archived: bool = Query(default=False),
    location: str = Query(default=""),
    q: str = Query(default=""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, current_user)

    effective_min_score = max(75, min_score)
    query = (
        db.query(Lead)
        .options(joinedload(Lead.skill), joinedload(Lead.owner))
        .join(Skill, Lead.skill_id == Skill.id)
        .filter(
            Lead.user_id == current_user.id,
            Lead.match_score >= effective_min_score,
        )
    )

    if not include_archived:
        query = query.filter(Lead.is_archived.is_(False))

    if platform and platform not in ("All", "All Platforms"):
        query = query.filter(Lead.platform == platform)

    if skill_id is not None:
        query = query.filter(Lead.skill_id == skill_id)

    if date_range != "all":
        delta_map = {
            "12h": timedelta(hours=12),
            "24h": timedelta(hours=24),
            "7d": timedelta(days=7),
            "30d": timedelta(days=30),
        }
        cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - delta_map[date_range]
        query = query.filter(Lead.created_at >= cutoff)

    loc_term = location.strip()
    if loc_term:
        primary_loc = loc_term.split(",")[0].strip()
        like_loc = f"%{primary_loc}%"
        query = query.filter(
            or_(
                Lead.location.ilike(like_loc),
                Lead.requirement_summary.ilike(like_loc),
                Lead.contact_clues.ilike(like_loc),
            )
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
                Skill.name.ilike(like_term),
            )
        )

    leads = query.order_by(Lead.created_at.desc(), Lead.id.desc()).all()
    return [_lead_to_out(lead) for lead in leads]


@router.get("/leads/history", response_model=list[LeadOut])
def list_leads_history(
    q: str = Query(default=""),
    owner: str = Query(default="mine"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Regular users see strictly their own history; Admin defaults to own leads with optional owner filter."""
    ensure_daily_reset(db, current_user)

    query = (
        db.query(Lead)
        .options(joinedload(Lead.skill), joinedload(Lead.owner))
        .join(Skill, Lead.skill_id == Skill.id)
        .join(User, Lead.user_id == User.id)
    )
    if current_user.role != "admin":
        query = query.filter(Lead.user_id == current_user.id)
    else:
        owner_filter = (owner or "mine").strip().lower()
        if owner_filter == "mine":
            query = query.filter(Lead.user_id == current_user.id)
        elif owner_filter != "all":
            query = query.filter(func.lower(User.username) == owner_filter)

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
    return [_lead_to_out(lead) for lead in leads]


@router.delete("/leads/{lead_id}")
def delete_lead(
    lead_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_daily_reset(db, current_user)
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found.")
    if current_user.role != "admin" and lead.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to delete this lead.")
    db.delete(lead)
    db.commit()
    return {"deleted": True, "id": lead_id}


@router.post("/scrape/{skill_id}", response_model=ScrapeResponseOut)
def scrape_skill_leads(
    skill_id: int,
    payload: ScrapeRequest = ScrapeRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = ensure_daily_reset(db, current_user)

    skill = db.query(Skill).filter(Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found.")
    if skill.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to use this skill.")
    if not skill.is_active:
        raise HTTPException(status_code=400, detail="This skill is currently inactive.")

    user_skills = db.query(Skill).filter(Skill.user_id == current_user.id).all()
    total_used_today = sum(s.used_today for s in user_skills)

    # Strict Per-User Quota Gate pre-check
    if (
        skill.used_today >= skill.allocated_credits
        or total_used_today >= current_user.daily_credit_limit
    ):
        return JSONResponse(
            status_code=429,
            content={
                "quota_reached": True,
                "detail": "Daily search limit reached for today. Please try again tomorrow or contact your administrator.",
                "skill_used_today": skill.used_today,
                "skill_allocated": skill.allocated_credits,
                "total_used_today": total_used_today,
                "daily_total_credits": current_user.daily_credit_limit,
            },
        )

    serper_key, gemini_key = resolve_api_keys(settings)
    if not serper_key:
        raise HTTPException(
            status_code=400,
            detail="Search API key is not configured. Contact your administrator.",
        )
    if not gemini_key:
        raise HTTPException(
            status_code=400,
            detail="AI verification key is not configured. Contact your administrator.",
        )

    existing_urls = {
        row[0]
        for row in db.query(Lead.post_url).filter(Lead.user_id == current_user.id).all()
    }

    clean_location = _clean_optional(payload.location, 160)

    # Step 1: Dual-Researcher parallel multi-platform search
    raw_items = run_dual_researchers(
        api_key=serper_key,
        skill_name=skill.name,
        custom_query=skill.custom_query,
        date_range=payload.date_range,
        platform=payload.platform,
        location=clean_location,
        batch_index=skill.used_today,
        existing_urls=existing_urls,
    )

    # Increment used_today immediately after a successful search batch
    skill.used_today += 1
    db.commit()
    db.refresh(skill)

    # Step 2A: Strict Gemini qualification (is_genuine_client == true and match_score >= 75)
    verified_items = verify_leads_with_gemini(
        api_key=gemini_key,
        skill_name=skill.name,
        raw_items=raw_items,
        location=clean_location,
    )

    raw_by_index = {item["index"]: item for item in raw_items}
    seen_urls: set[str] = set()
    duplicates_skipped = 0
    qualified_candidates: list[dict] = []

    with requests.Session() as redirect_session:
        for item in verified_items:
            if not item.is_genuine_client or item.match_score < 75:
                continue

            raw = raw_by_index.get(item.index)
            if not raw:
                continue

            post_url = resolve_google_redirect_url(raw["link"], session=redirect_session)
            raw["link"] = post_url

            if post_url in seen_urls or post_url in existing_urls:
                duplicates_skipped += 1
                continue

            seen_urls.add(post_url)
            platform_name = detect_platform(post_url)
            linkedin_default = post_url if platform_name == "LinkedIn" else None

            qualified_candidates.append(
                {
                    "index": item.index,
                    "raw": raw,
                    "verified": item,
                    "platform": platform_name,
                    "phone": _clean_optional(item.contact_phone, 80),
                    "email": _clean_optional(item.contact_email, 160),
                    "company": _clean_optional(item.company_name, 160),
                    "linkedin": _clean_url(item.linkedin_url) or linkedin_default,
                    "website": _clean_url(item.website_url),
                }
            )

    # Stage 1 Contact Enrichment: Open page scrape via https://scrape.serper.dev
    to_scrape = [
        c
        for c in qualified_candidates
        if (not c["phone"] or not c["email"]) and is_scrapeable_url(c["raw"]["link"])
    ]

    if to_scrape:
        with ThreadPoolExecutor(max_workers=4) as pool:
            scraped_texts = list(
                pool.map(
                    lambda c: scrape_page_content(serper_key, c["raw"]["link"]),
                    to_scrape,
                )
            )

        enrichment_inputs = [
            {
                "index": c["index"],
                "title": c["raw"]["title"],
                "post_url": c["raw"]["link"],
                "platform": c["platform"],
                "snippet": c["raw"]["snippet"],
                "scraped_text": page_text,
            }
            for c, page_text in zip(to_scrape, scraped_texts)
            if page_text
        ]

        if enrichment_inputs:
            try:
                enriched_list = enrich_qualified_leads_with_gemini(
                    api_key=gemini_key,
                    skill_name=skill.name,
                    candidates=enrichment_inputs,
                )
                enriched_by_idx = {e.index: e for e in enriched_list}
                for c in qualified_candidates:
                    enr = enriched_by_idx.get(c["index"])
                    if not enr:
                        continue
                    c["phone"] = _clean_optional(enr.contact_phone, 80) or c["phone"]
                    c["email"] = _clean_optional(enr.contact_email, 160) or c["email"]
                    c["company"] = _clean_optional(enr.company_name, 160) or c["company"]
                    c["linkedin"] = _clean_url(enr.linkedin_url) or c["linkedin"]
                    c["website"] = _clean_url(enr.website_url) or c["website"]
                    if _clean_optional(enr.client_name, 200):
                        c["client_name_override"] = _clean_optional(enr.client_name, 200)
                    if _clean_optional(enr.requirement_summary, 1000):
                        c["summary_override"] = _clean_optional(enr.requirement_summary, 1000)
                    if enr.match_score is not None:
                        c["score_override"] = max(0, min(100, int(enr.match_score)))
            except Exception:
                pass

    # Stage 2 Follow-up Contact Search: When both email & phone are missing and name/company/handle is known
    followup_targets = []
    for c in qualified_candidates:
        if c["phone"] or c["email"]:
            continue
        name_val = c.get("client_name_override") or _clean_optional(c["verified"].client_name, 200)
        comp_val = c["company"]
        identifiable_name = (
            name_val if name_val and name_val.lower() not in _GENERIC_NAMES else None
        )
        query_target = comp_val or identifiable_name
        if query_target:
            followup_targets.append((c, identifiable_name or comp_val, comp_val, query_target))

    if followup_targets:
        limited_targets = followup_targets[:3]

        def _run_stage2(entry):
            cand, target_name, comp_val, query_target = entry
            hits = search_followup_contact(serper_key, query_target)
            if not hits:
                return cand, None
            try:
                res = extract_followup_contact_with_gemini(
                    api_key=gemini_key,
                    target_name=target_name,
                    company_name=comp_val,
                    search_items=hits,
                )
                return cand, res
            except Exception:
                return cand, None

        with ThreadPoolExecutor(max_workers=3) as pool:
            for cand, res in pool.map(_run_stage2, limited_targets):
                if not res:
                    continue
                cand["phone"] = _clean_optional(res.contact_phone, 80) or cand["phone"]
                cand["email"] = _clean_optional(res.contact_email, 160) or cand["email"]
                cand["linkedin"] = _clean_url(res.linkedin_url) or cand["linkedin"]
                cand["website"] = _clean_url(res.website_url) or cand["website"]

    ready_leads: list[Lead] = []
    for c in qualified_candidates:
        v = c["verified"]
        final_score = c.get("score_override", max(0, min(100, int(v.match_score))))
        if final_score < 75:
            continue

        client_name = (
            c.get("client_name_override")
            or _clean_optional(v.client_name, 200)
            or "Project Owner"
        )
        summary = c.get("summary_override") or (v.requirement_summary or "").strip()
        phone = c["phone"]
        email = c["email"]
        company = c["company"]
        linkedin = c["linkedin"]
        website = c["website"]

        ready_leads.append(
            Lead(
                user_id=current_user.id,
                skill_id=skill.id,
                platform=c["platform"],
                client_name=client_name,
                company_name=company,
                contact_phone=phone,
                contact_email=email,
                linkedin_url=linkedin,
                website_url=website,
                requirement_summary=summary,
                contact_clues=_compose_contact_clues(
                    phone, email, company, linkedin, website, v.contact_clues
                ),
                match_score=final_score,
                post_url=c["raw"]["link"],
                post_date=c["raw"].get("date") or "Recent",
                location=clean_location,
                is_archived=False,
            )
        )

    archived_previous_count = 0
    if ready_leads:
        # Archive previous active leads ONLY for this user + skill
        archived_previous_count = (
            db.query(Lead)
            .filter(
                Lead.user_id == current_user.id,
                Lead.skill_id == skill.id,
                Lead.is_archived.is_(False),
            )
            .update({Lead.is_archived: True}, synchronize_session=False)
        )
        for lead in ready_leads:
            db.add(lead)
        db.commit()
        for lead in ready_leads:
            db.refresh(lead)

    return ScrapeResponseOut(
        skill=build_skill_out(skill),
        credits=build_credit_summary_for_user(db, current_user),
        raw_count=len(raw_items),
        verified_saved_count=len(ready_leads),
        duplicates_skipped=duplicates_skipped,
        archived_previous_count=archived_previous_count,
        new_leads=[_lead_to_out(lead) for lead in ready_leads],
    )
