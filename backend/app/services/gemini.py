import json
import time
from typing import Any

from fastapi import HTTPException
from google import genai
from google.genai import types

from ..schemas import (
    EnrichedLeadItem,
    EnrichedLeadsResponse,
    FollowUpContactResult,
    GeminiLeadsResponse,
    VerifiedLeadItem,
)

GEMINI_MODEL = "gemini-3.5-flash-lite"
GEMINI_FALLBACK_MODEL = "gemini-3.5-flash"


def _call_structured_gemini(api_key: str, prompt: str, schema_cls):
    client = genai.Client(api_key=api_key)
    last_exc = None
    response = None

    for model_name in (GEMINI_MODEL, GEMINI_MODEL, GEMINI_FALLBACK_MODEL):
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=schema_cls,
                    temperature=0.1,
                ),
            )
            break
        except Exception as exc:
            last_exc = exc
            msg = str(exc).lower()
            if "503" in msg or "unavailable" in msg or "429" in msg:
                time.sleep(1.0)
                continue
            raise HTTPException(
                status_code=502,
                detail=f"Gemini verification failed: {exc}",
            ) from exc

    if response is None:
        raise HTTPException(
            status_code=502,
            detail=f"Gemini verification failed: {last_exc}",
        ) from last_exc

    parsed = getattr(response, "parsed", None)
    if isinstance(parsed, schema_cls):
        return parsed

    text = getattr(response, "text", None) or ""
    if not text.strip():
        return None

    try:
        return schema_cls.model_validate_json(text)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to parse Gemini structured output: {exc}",
        ) from exc


def verify_leads_with_gemini(
    api_key: str,
    skill_name: str,
    raw_items: list[dict[str, Any]],
    location: str | None = None,
) -> list[VerifiedLeadItem]:
    if not raw_items:
        return []

    serialized_items = json.dumps(
        [
            {
                "index": item["index"],
                "title": item["title"],
                "link": item["link"],
                "snippet": item["snippet"],
                "date": item["date"],
            }
            for item in raw_items
        ],
        ensure_ascii=False,
    )

    location_rule = (
        f'\n12. Target Location Filter: "{location.strip()}". Prioritize and verify relevance to "{location.strip()}". '
        f'Reject leads clearly tied to an unrelated/distant geography unless they explicitly state remote work for that region, '
        f'and give higher match scores to posts clearly mentioning or serving "{location.strip()}".'
        if location and location.strip()
        else ""
    )

    prompt = f"""You are a zero-tolerance B2B Lead Qualification Analyst.
Target Service / Skill: "{skill_name}"

Analyze the search results below and evaluate EVERY item by its `index`.
Strict Validity Rules:
1. `is_genuine_client` must be TRUE ONLY if a real buyer, founder, business owner, or hiring team is actively looking to hire a freelancer, contractor, or agency for a specific, actionable project in "{skill_name}".
2. Set `is_genuine_client` to FALSE for ANY of the following:
   - Freelancer or agency self-promotions ("[For Hire]", "I will build...", "hire me", "offering my services", "available for work", portfolio showcases)
   - Generic job-board search index or category pages (`/job-search/`, `/jobs/`, `/categories/`, `/freelancers/` listing multiple jobs instead of one client's post)
   - Full-time salaried employee W2/on-site HR listings without freelance/contract openness
   - Tutorials, YouTube reviews, courses, blogs, expired/vague posts, or unrelated chatter
3. `match_score` (0-100): Give >= 75 ONLY to unmistakable, high-intent genuine client leads with an actionable project requirement for "{skill_name}".
4. `client_name`: Poster's real name or handle if visible, else "Project Owner".
5. `company_name`: Company, brand, or channel name if explicitly mentioned, else null.
6. `contact_phone`: Phone or WhatsApp number ONLY if explicitly written; NEVER fabricate or guess. Return null if absent.
7. `contact_email`: Email address ONLY if explicitly written; NEVER fabricate or guess. Return null if absent.
8. `linkedin_url`: Direct LinkedIn profile/company URL if visible (or if the post itself is on LinkedIn and identifies the poster), else null.
9. `website_url`: Direct company/project website URL if visible (not the social/job board itself), else null.
10. `requirement_summary`: Concise 1-2 sentence summary of what the client needs.
11. `contact_clues`: Brief clue summary (or "Not listed in post" if absent).{location_rule}

Search Results JSON:
{serialized_items}
"""

    validated = _call_structured_gemini(api_key, prompt, GeminiLeadsResponse)
    return validated.leads if validated else []


def enrich_qualified_leads_with_gemini(
    api_key: str,
    skill_name: str,
    candidates: list[dict[str, Any]],
) -> list[EnrichedLeadItem]:
    """Deep-extract client name, company, phone, email, LinkedIn, website from scraped page text."""
    if not candidates:
        return []

    serialized = json.dumps(candidates, ensure_ascii=False)
    prompt = f"""You are a B2B Lead Contact Extraction Specialist.
Target Service / Skill: "{skill_name}"

Extract verified contact and project details from each qualified lead's snippet + scraped page text.
Strict Anti-Hallucination Rules:
- NEVER fabricate, infer, or guess a phone number, email address, LinkedIn URL, website URL, or company name.
- Set `contact_phone` to null if no phone/WhatsApp number is publicly visible.
- Set `contact_email` to null if no email address is publicly visible.
- Set `linkedin_url` to null if no LinkedIn URL is publicly visible.
- Set `website_url` to null if no external company/client website URL is publicly visible.
- Set `company_name` to null if no company/brand/channel name is clearly stated.
- Preserve `index`, `post_url`, and `platform` accurately.
- `requirement_summary`: Concise 1-2 sentence summary of what the client needs.
- `match_score` (0-100): Refined match score based on full page context.

Qualified Candidates JSON:
{serialized}
"""

    validated = _call_structured_gemini(api_key, prompt, EnrichedLeadsResponse)
    return validated.leads if validated else []


def extract_followup_contact_with_gemini(
    api_key: str,
    target_name: str,
    company_name: str | None,
    search_items: list[dict[str, Any]],
) -> FollowUpContactResult | None:
    """Stage 2 follow-up contact extractor from targeted Serper search results."""
    if not search_items:
        return None

    serialized = json.dumps(
        [
            {
                "title": item["title"],
                "link": item["link"],
                "snippet": item["snippet"],
            }
            for item in search_items
        ],
        ensure_ascii=False,
    )

    prompt = f"""You are a strict public contact verifier.
Target Person / Handle: "{target_name}"
Target Company (if any): "{company_name or 'N/A'}"

From the search results below, extract ONLY verified public contact details that clearly belong to this exact person, handle, or company:
- `contact_phone`: public phone or WhatsApp number (null if not clearly theirs)
- `contact_email`: public email address (null if not clearly theirs)
- `linkedin_url`: public LinkedIn profile/company URL (null if not clearly theirs)
- `website_url`: official company or personal website URL (null if not clearly theirs)

NEVER guess or fabricate any email, phone number, or URL.

Search Results JSON:
{serialized}
"""
    return _call_structured_gemini(api_key, prompt, FollowUpContactResult)
