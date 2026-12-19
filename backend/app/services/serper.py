from concurrent.futures import ThreadPoolExecutor
from typing import Any
from urllib.parse import parse_qs, urlparse

import requests
from fastapi import HTTPException

from .platforms import is_scrapeable_url

SERPER_SEARCH_ENDPOINT = "https://google.serper.dev/search"
SERPER_SCRAPE_ENDPOINT = "https://scrape.serper.dev"

TBS_MAP = {
    "12h": "qdr:h12",
    "24h": "qdr:d",
    "7d": "qdr:w",
    "30d": "qdr:m",
}


def resolve_google_redirect_url(
    url: str,
    session: requests.Session | None = None,
) -> str:
    """Resolve Google /goto or /url redirect wrappers via 302 Location check."""
    if not url:
        return url
    parsed = urlparse(url)
    host = parsed.netloc.lower()
    if "google." not in host:
        return url

    if parsed.path == "/url":
        qs = parse_qs(parsed.query)
        for key in ("q", "url"):
            candidate = (qs.get(key) or [None])[0]
            if candidate and candidate.startswith(("http://", "https://")):
                return candidate

    if parsed.path in ("/goto", "/url"):
        client = session or requests
        current = url
        for _ in range(3):
            resp = None
            for _ in range(2):
                try:
                    resp = client.get(
                        current,
                        allow_redirects=False,
                        timeout=15,
                    )
                    break
                except Exception:
                    resp = None
            if resp is None:
                return current
            location = (resp.headers.get("Location") or "").strip()
            if not location or not location.startswith(("http://", "https://")):
                return current
            if "google." not in urlparse(location).netloc.lower():
                return location
            current = location
        return current

    return url


def execute_serper_search(
    api_key: str,
    query: str,
    date_range: str = "7d",
    num: int = 20,
) -> list[dict[str, Any]]:
    payload: dict[str, Any] = {
        "q": query,
        "num": num,
    }
    if date_range in TBS_MAP:
        payload["tbs"] = TBS_MAP[date_range]

    try:
        response = requests.post(
            SERPER_SEARCH_ENDPOINT,
            headers={
                "X-API-KEY": api_key,
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=20,
        )
    except requests.RequestException as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Serper search request failed: {exc}",
        ) from exc

    if response.status_code in (401, 403):
        raise HTTPException(
            status_code=400,
            detail="Serper API key was rejected. Please verify SERPER_API_KEY in API Settings.",
        )
    if response.status_code >= 400:
        raise HTTPException(
            status_code=502,
            detail=f"Serper API error ({response.status_code}): {response.text[:300]}",
        )

    data = response.json()
    organic = data.get("organic", [])
    results: list[dict[str, Any]] = []
    for idx, item in enumerate(organic):
        link = (item.get("link") or "").strip()
        if not link:
            continue
        results.append(
            {
                "index": idx,
                "title": (item.get("title") or "").strip(),
                "link": link,
                "snippet": (item.get("snippet") or "").strip(),
                "date": (item.get("date") or "Recent").strip() or "Recent",
            }
        )
    return results


def scrape_page_content(api_key: str, url: str) -> str:
    """Best-effort Serper page scrape for genuine leads on public open URLs."""
    if not url or not is_scrapeable_url(url):
        return ""

    try:
        response = requests.post(
            SERPER_SCRAPE_ENDPOINT,
            headers={
                "X-API-KEY": api_key,
                "Content-Type": "application/json",
            },
            json={"url": url},
            timeout=8,
        )
        if response.status_code != 200:
            return ""
        data = response.json()
        text = (data.get("text") or data.get("markdown") or "").strip()
        return text[:6000]
    except Exception:
        return ""
