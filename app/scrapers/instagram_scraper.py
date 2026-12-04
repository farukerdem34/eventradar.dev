"""Public-profile Instagram scraper for Turkish university club events.

Low-volume, unauthenticated scraping with early exit on 429 / login walls.
"""

from __future__ import annotations

import logging
import random
import re
import time
from datetime import datetime, timedelta
from typing import Any, Callable

import requests
from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.database import SessionLocal
from ..models.instagram import InstagramAccount, InstagramCandidate
from ..services import llm_client
from ..services.instagram_extraction import (
    extract_event,
    ocr_image,
    should_auto_publish,
)

logger = logging.getLogger(__name__)

PROFILE_API_URL = "https://www.instagram.com/api/v1/users/web_profile_info/?username={handle}"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "X-IG-App-ID": "936619743392459",
    "Accept": "application/json",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
}
_MENTION_RE = re.compile(r"@([a-zA-Z0-9._]{2,30})")


class InstagramRateLimitError(RuntimeError):
    """Raised when Instagram returns 429 or a login wall."""


def extract_mentions(text: str) -> list[str]:
    """Extract unique lowercase @handles from caption or OCR text."""
    seen: list[str] = []
    for match in _MENTION_RE.findall(text or ""):
        handle = match.strip(".").lower()
        if handle and handle not in seen:
            seen.append(handle)
    return seen


def parse_profile_payload(payload: dict[str, Any], handle: str) -> list[dict[str, Any]]:
    """Parse Instagram web_profile_info JSON into normalized post dicts."""
    user = (payload.get("data") or {}).get("user") or {}
    edges = ((user.get("edge_owner_to_timeline_media") or {}).get("edges")) or []
    posts: list[dict[str, Any]] = []
    for edge in edges:
        node = edge.get("node") or {}
        shortcode = node.get("shortcode")
        if not shortcode:
            continue
        caption_edges = (node.get("edge_media_to_caption") or {}).get("edges") or []
        caption = ""
        if caption_edges:
            caption = ((caption_edges[0].get("node") or {}).get("text")) or ""
        ts = node.get("taken_at_timestamp")
        taken_at = datetime.fromtimestamp(ts) if isinstance(ts, (int, float)) else None
        image_url = node.get("display_url") or node.get("thumbnail_src")
        posts.append(
            {
                "shortcode": shortcode,
                "post_url": f"https://www.instagram.com/p/{shortcode}/",
                "caption": caption,
                "image_url": image_url,
                "taken_at": taken_at,
                "handle": handle,
            }
        )
    return posts


def fetch_profile_posts(
    handle: str,
    *,
    getter: Callable[..., requests.Response] = requests.get,
    timeout: float = 15.0,
) -> list[dict[str, Any]]:
    url = PROFILE_API_URL.format(handle=handle)
    resp = getter(url, headers=HEADERS, timeout=timeout, allow_redirects=False)
    if resp.status_code in (401, 403, 429) or (
        300 <= resp.status_code < 400
        and "login" in (resp.headers.get("Location") or "").lower()
    ):
        raise InstagramRateLimitError(
            f"Instagram blocked/rate-limited @{handle} (HTTP {resp.status_code})"
        )
    resp.raise_for_status()
    content_type = (resp.headers.get("Content-Type") or "").lower()
    if "json" not in content_type and "accounts/login" in resp.text[:500].lower():
        raise InstagramRateLimitError(f"Instagram returned login wall for @{handle}")
    return parse_profile_payload(resp.json(), handle)


def _download_image(
    url: str | None, getter: Callable[..., requests.Response] = requests.get
) -> bytes:
    if not url:
        return b""
    try:
        resp = getter(url, timeout=15)
        resp.raise_for_status()
        return resp.content
    except Exception:
        return b""


def _record_candidate_mentions(db: Session, handles: list[str], via: str) -> None:
    if not handles:
        return
    existing = {
        row[0]
        for row in db.query(InstagramAccount.handle)
        .filter(InstagramAccount.handle.in_(handles))
        .all()
    }
    for handle in handles:
        if handle not in existing:
            db.add(
                InstagramAccount(
                    handle=handle,
                    status="candidate",
                    discovered_via=via,
                )
            )
            existing.add(handle)


def _queue_candidate(
    db: Session,
    account_id: int,
    post_url: str,
    caption: str,
    ocr_text: str,
    extracted_json: str,
    confidence: float,
) -> None:
    existing = (
        db.query(InstagramCandidate)
        .filter(InstagramCandidate.post_url == post_url)
        .first()
    )
    if existing:
        return
    db.add(
        InstagramCandidate(
            account_id=account_id,
            post_url=post_url,
            raw_caption=caption,
            ocr_text=ocr_text,
            extracted_json=extracted_json,
            confidence=confidence,
            status="pending",
        )
    )


def scrape_instagram_events(
    *,
    session_factory: Callable[[], Session] = SessionLocal,
    post_fetcher: Callable[[str], list[dict[str, Any]]] = fetch_profile_posts,
    image_fetcher: Callable[[str | None], bytes] = _download_image,
    sleep_fn: Callable[[float], None] = time.sleep,
    now: datetime | None = None,
) -> list[dict]:
    if not llm_client.is_configured():
        logger.warning(
            "Instagram scraper skipped: LLM_BASE_URL and LLM_MODEL are not configured."
        )
        return []

    now = now or datetime.now()
    cutoff = now - timedelta(days=30)
    db = session_factory()
    events: list[dict] = []

    try:
        accounts = (
            db.query(InstagramAccount)
            .filter(InstagramAccount.status == "active")
            .order_by(InstagramAccount.last_scraped_at.asc().nullsfirst())
            .limit(settings.instagram_max_accounts_per_run)
            .all()
        )
        for idx, account in enumerate(accounts):
            if idx > 0 and settings.instagram_request_delay > 0:
                sleep_fn(settings.instagram_request_delay + random.uniform(0.5, 2.0))
            try:
                posts = post_fetcher(account.handle)
            except InstagramRateLimitError as exc:
                logger.warning("Stopping Instagram run early: %s", exc)
                account.fail_count += 1
                db.commit()
                break
            except Exception as exc:
                logger.warning("Instagram fetch failed for @%s: %s", account.handle, exc)
                account.fail_count += 1
                db.commit()
                continue

            account.fail_count = 0
            account.last_scraped_at = now
            newest_shortcode: str | None = None

            for post in posts:
                shortcode = post["shortcode"]
                if newest_shortcode is None:
                    newest_shortcode = shortcode
                if account.last_post_shortcode and shortcode == account.last_post_shortcode:
                    break
                taken_at = post.get("taken_at")
                if taken_at and taken_at < cutoff:
                    continue

                caption = post.get("caption") or ""
                img_bytes = image_fetcher(post.get("image_url"))
                ocr_text = ocr_image(img_bytes) if img_bytes else ""

                mentions = extract_mentions(f"{caption}\n{ocr_text}")
                _record_candidate_mentions(
                    db,
                    [m for m in mentions if m != account.handle],
                    via=f"mention:@{account.handle}",
                )

                try:
                    extraction = extract_event(
                        post_url=post["post_url"],
                        caption=caption,
                        ocr_text=ocr_text,
                        image_url=post.get("image_url"),
                        now=now,
                    )
                except llm_client.LLMError as exc:
                    logger.warning("LLM extraction failed for %s: %s", post["post_url"], exc)
                    continue

                if extraction is None or extraction.event is None:
                    continue

                if should_auto_publish(extraction.confidence):
                    events.append(extraction.event)
                else:
                    import json

                    _queue_candidate(
                        db,
                        account_id=account.id,
                        post_url=post["post_url"],
                        caption=caption,
                        ocr_text=ocr_text,
                        extracted_json=json.dumps(extraction.raw, ensure_ascii=False),
                        confidence=extraction.confidence,
                    )

            if newest_shortcode:
                account.last_post_shortcode = newest_shortcode
            db.commit()
    finally:
        db.close()

    return events
