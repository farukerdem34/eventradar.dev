"""Off-Instagram discovery of Turkish university tech club accounts.

Discovers candidate handles via web search results and existing platform events.
All discovered handles start as `candidate` and require admin approval.
"""

from __future__ import annotations

import re
from typing import Callable, Iterable
from urllib.parse import quote_plus

import requests
from sqlalchemy.orm import Session

from ..models.event import Event
from ..models.instagram import InstagramAccount
from .instagram_extraction import is_turkish

_IG_URL_RE = re.compile(
    r"(?:https?://)?(?:www\.)?instagram\.com/([a-zA-Z0-9._]{2,30})/?",
    re.IGNORECASE,
)
_RESERVED_PATHS = {
    "p", "reel", "reels", "explore", "accounts", "stories", "tv", "about",
    "legal", "privacy", "terms", "directory", "developer",
}
_CLUB_MARKERS = re.compile(
    r"üniversite|universite|kulüp|kulübü|kulubu|topluluk|topluluğu|toplulugu|"
    r"\büni\b|bilgisayar|yazılım|yazilim|siber|yapay zeka|ieee|gdg|\bacm\b",
    re.IGNORECASE,
)

DEFAULT_QUERIES = (
    'site:instagram.com "üniversitesi" (hackathon OR datathon OR bootcamp OR CTF) kulübü',
    'site:instagram.com "üniversitesi" ("bilgisayar kulübü" OR "siber güvenlik" OR "yapay zeka") topluluğu',
)


def extract_handles_from_text(text: str) -> list[str]:
    handles: list[str] = []
    for raw in _IG_URL_RE.findall(text or ""):
        handle = raw.strip(".").lower()
        if handle and handle not in _RESERVED_PATHS and handle not in handles:
            handles.append(handle)
    return handles


def is_turkish_club_bio(bio: str) -> bool:
    return is_turkish(bio) and bool(_CLUB_MARKERS.search(bio or ""))


def search_duckduckgo_html(
    query: str,
    *,
    getter: Callable[..., requests.Response] = requests.get,
    timeout: float = 15.0,
) -> list[str]:
    """Fetch HTML search results and return discovered Instagram handles."""
    url = f"https://html.duckduckgo.com/html/?q={quote_plus(query)}"
    resp = getter(
        url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; TechEventRadar/1.0)"},
        timeout=timeout,
    )
    resp.raise_for_status()
    return extract_handles_from_text(resp.text)


def discover_from_events(db: Session) -> list[str]:
    """Scan existing platform event descriptions for instagram.com/<handle> links."""
    rows = (
        db.query(Event.description)
        .filter(Event.description.isnot(None), Event.source != "Instagram Kulüpleri")
        .all()
    )
    handles: list[str] = []
    for (desc,) in rows:
        for h in extract_handles_from_text(desc or ""):
            if h not in handles:
                handles.append(h)
    return handles


def save_candidates(
    db: Session,
    handles: Iterable[str],
    *,
    discovered_via: str,
    university: str | None = None,
    city: str | None = None,
) -> int:
    normalized = [h.strip().lstrip("@").lower() for h in handles if h and h.strip()]
    if not normalized:
        return 0
    existing = {
        row[0]
        for row in db.query(InstagramAccount.handle)
        .filter(InstagramAccount.handle.in_(normalized))
        .all()
    }
    added = 0
    for handle in normalized:
        if handle in existing:
            continue
        db.add(
            InstagramAccount(
                handle=handle,
                university=university,
                city=city,
                status="candidate",
                discovered_via=discovered_via,
            )
        )
        existing.add(handle)
        added += 1
    if added:
        db.commit()
    return added


def run_discovery(
    db: Session,
    *,
    queries: Iterable[str] = DEFAULT_QUERIES,
    search_fn: Callable[[str], list[str]] = search_duckduckgo_html,
) -> int:
    total = 0
    total += save_candidates(db, discover_from_events(db), discovered_via="platform_events")
    for query in queries:
        try:
            handles = search_fn(query)
        except Exception:
            continue
        total += save_candidates(db, handles, discovered_via="web_search")
    return total
