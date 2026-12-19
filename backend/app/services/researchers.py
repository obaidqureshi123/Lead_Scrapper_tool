from concurrent.futures import ThreadPoolExecutor
from typing import Any

from .platforms import (
    JOB_FREELANCE_BATCHES,
    PLATFORM_BY_NAME,
    SOCIAL_BATCHES,
)
from .serper import execute_serper_search


def _build_location_term(location: str | None) -> str:
    cleaned = (location or "").strip()
    if not cleaned:
        return ""
    parts = [p.strip() for p in cleaned.split(",") if p.strip()]
    primary = parts[0] if parts else cleaned
    return f' "{primary}"'


def build_researcher_a_query(
    skill_name: str,
    custom_query: str | None,
    site_clause: str,
    location: str | None = None,
) -> str:
    """Researcher A: Job Boards & Freelance Marketplaces."""
    loc_term = _build_location_term(location)
    if custom_query and custom_query.strip():
        return f"({site_clause}) ({custom_query.strip()}){loc_term}"
    return (
        f"({site_clause}) "
        '("freelance" OR "contract" OR "hiring" OR "project" OR "budget") '
        f'"{skill_name}"{loc_term} -"I will" -"hire me" -resume -CV'
    )


def build_researcher_b_query(
    skill_name: str,
    custom_query: str | None,
    site_clause: str,
    location: str | None = None,
) -> str:
    """Researcher B: Social & Community Buyer Intent."""
    loc_term = _build_location_term(location)
    if custom_query and custom_query.strip():
        return f"({site_clause}) ({custom_query.strip()}){loc_term}"
    return (
        f"({site_clause}) "
        '("looking for" OR "need a" OR "need an" OR "hiring" OR "recommendations for" OR "business inquiries") '
        f'"{skill_name}"{loc_term} -"[For Hire]" -"offering my services" -"I will" -resume -CV'
    )


def run_researcher_a(
    api_key: str,
    skill_name: str,
    custom_query: str | None,
    date_range: str,
    batch_index: int = 0,
    specific_platform: str | None = None,
    location: str | None = None,
) -> list[dict[str, Any]]:
    if specific_platform and specific_platform in PLATFORM_BY_NAME:
        site_clause = PLATFORM_BY_NAME[specific_platform].site_clause
    else:
        batch = JOB_FREELANCE_BATCHES[batch_index % len(JOB_FREELANCE_BATCHES)]
        site_clause = " OR ".join(PLATFORM_BY_NAME[name].site_clause for name in batch)

    query = build_researcher_a_query(skill_name, custom_query, site_clause, location)
    return execute_serper_search(api_key=api_key, query=query, date_range=date_range, num=10)


def run_researcher_b(
    api_key: str,
    skill_name: str,
    custom_query: str | None,
    date_range: str,
    batch_index: int = 0,
    specific_platform: str | None = None,
    location: str | None = None,
) -> list[dict[str, Any]]:
    if specific_platform and specific_platform in PLATFORM_BY_NAME:
        site_clause = PLATFORM_BY_NAME[specific_platform].site_clause
    else:
        batch = SOCIAL_BATCHES[batch_index % len(SOCIAL_BATCHES)]
        site_clause = " OR ".join(PLATFORM_BY_NAME[name].site_clause for name in batch)

    query = build_researcher_b_query(skill_name, custom_query, site_clause, location)
    return execute_serper_search(api_key=api_key, query=query, date_range=date_range, num=10)


def run_dual_researchers(
    api_key: str,
    skill_name: str,
    custom_query: str | None,
    date_range: str = "7d",
    platform: str = "All",
    location: str | None = None,
    batch_index: int = 0,
    existing_urls: set[str] | None = None,
) -> list[dict[str, Any]]:
    """
    Run Researcher A (Job/Freelance) and Researcher B (Social/Community).
    - When 'All' is selected: run both in parallel (num=10 each) and deduplicate.
    - When a specific platform is selected: route only to that exact site domain.
    """
    selected = (platform or "All").strip()
    is_all = selected in ("", "All", "All Platforms")
    known_urls = set(existing_urls or set())

    raw_combined: list[dict[str, Any]] = []

    if not is_all and selected in PLATFORM_BY_NAME:
        spec = PLATFORM_BY_NAME[selected]
        if spec.researcher_group == "job_freelance":
            raw_combined = run_researcher_a(
                api_key, skill_name, custom_query, date_range, batch_index, selected, location
            )
        else:
            raw_combined = run_researcher_b(
                api_key, skill_name, custom_query, date_range, batch_index, selected, location
            )
    elif not is_all and selected == "Upwork":
        query = build_researcher_a_query(
            skill_name, custom_query, "site:upwork.com/freelance-jobs", location
        )
        raw_combined = execute_serper_search(api_key=api_key, query=query, date_range=date_range, num=10)
    else:
        with ThreadPoolExecutor(max_workers=2) as pool:
            fut_a = pool.submit(
                run_researcher_a,
                api_key,
                skill_name,
                custom_query,
                date_range,
                batch_index,
                None,
                location,
            )
            fut_b = pool.submit(
                run_researcher_b,
                api_key,
                skill_name,
                custom_query,
                date_range,
                batch_index,
                None,
                location,
            )
            items_a = fut_a.result()
            items_b = fut_b.result()

        max_len = max(len(items_a), len(items_b))
        for i in range(max_len):
            if i < len(items_b):
                raw_combined.append(items_b[i])
            if i < len(items_a):
                raw_combined.append(items_a[i])

    deduped: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in raw_combined:
        url = (item.get("link") or "").strip()
        if not url or url in seen or url in known_urls:
            continue
        seen.add(url)
        deduped.append(
            {
                "index": len(deduped),
                "title": item["title"],
                "link": url,
                "snippet": item["snippet"],
                "date": item["date"],
            }
        )

    return deduped


def search_followup_contact(api_key: str, target_query: str) -> list[dict[str, Any]]:
    """Stage 2 follow-up search for public contact info of an identified client/company."""
    cleaned = (target_query or "").strip()
    if not cleaned:
        return []
    query = f'"{cleaned}" (email OR contact OR phone OR whatsapp OR linkedin OR website)'
    try:
        return execute_serper_search(api_key=api_key, query=query, date_range="all", num=5)
    except Exception:
        return []
