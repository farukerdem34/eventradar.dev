"""Turn an Instagram post (caption + poster image) into a canonical event dict.

Turkish only: non-Turkish posts are dropped, OCR uses Turkish, prompt is Turkish.
"""

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Callable

from ..core.config import settings
from . import llm_client
from .date_extractor import extract_date_from_text, parse_event_date

SOURCE_NAME = "Instagram Kulüpleri"

EVENT_KEYWORDS = re.compile(
    r"hackathon|hackaton|datathon|bootcamp|\bctf\b|yarışma|kayıt|başvuru|etkinlik|"
    r"workshop|atölye|zirve|huntathon|game ?jam",
    re.IGNORECASE,
)
# Frequent Turkish function words / letters; cheap language heuristic.
_TR_WORDS = {
    "ve", "bir", "bu", "için", "ile", "da", "de", "çok", "tarih", "kayıt",
    "başvuru", "etkinlik", "katılım", "ücretsiz", "saat", "yer", "kulübü",
    "topluluğu", "üniversitesi", "herkes", "bekliyoruz", "son", "gün",
}
_TR_CHARS = set("çğıöşüÇĞİÖŞÜ")
_WORD = re.compile(r"[a-zA-ZçğıöşüÇĞİÖŞÜ]+")

SYSTEM_PROMPT = (
    "Sen Türkiye'deki üniversite kulüplerinin Instagram gönderilerinden etkinlik "
    "bilgisi çıkaran bir asistansın. Yalnızca JSON döndür. Bilmediğin alanları null yap, "
    "asla tahmin etme. Alanlar: is_event (bool; hackathon, datathon, bootcamp, CTF, "
    "yarışma, workshop ise true), title, type (hackathon|datathon|bootcamp|ctf|workshop|"
    "other), date_start (YYYY-MM-DD HH:MM veya YYYY-MM-DD), date_end, location, "
    "registration_url, deadline."
)


@dataclass(frozen=True)
class Extraction:
    event: dict | None  # canonical scraper dict when is_event
    confidence: float
    raw: dict[str, Any]


def is_turkish(text: str) -> bool:
    if not text or not text.strip():
        return False
    words = [w.lower() for w in _WORD.findall(text)]
    if not words:
        return False
    hits = sum(1 for w in words if w in _TR_WORDS)
    has_chars = any(c in _TR_CHARS for c in text)
    return hits >= 2 or (hits >= 1 and has_chars)


def looks_like_event(text: str) -> bool:
    return bool(EVENT_KEYWORDS.search(text or ""))


def _valid_future_date(value: Any, now: datetime) -> datetime | None:
    if not isinstance(value, str):
        return None
    parsed = parse_event_date(value)
    if parsed is None or parsed.date() < now.date():
        return None
    return parsed


def score(data: dict[str, Any], text: str, now: datetime) -> float:
    """Heuristic 0..1 confidence from required fields and caption/OCR agreement."""
    value = 0.0
    title = data.get("title")
    if isinstance(title, str) and title.strip():
        value += 0.25
    date = _valid_future_date(data.get("date_start"), now)
    if date:
        value += 0.35
        # The extracted date must be confirmed by a rule-based parse of the text.
        rule = extract_date_from_text(text)
        if rule and (rule.day, rule.month) == (date.day, date.month):
            value += 0.2
    if data.get("type") in {"hackathon", "datathon", "bootcamp", "ctf", "workshop"}:
        value += 0.1
    if data.get("location"):
        value += 0.05
    if data.get("registration_url"):
        value += 0.05
    return min(value, 1.0)


def extract_event(
    *,
    post_url: str,
    caption: str,
    ocr_text: str = "",
    image_url: str | None = None,
    now: datetime | None = None,
    complete: Callable[..., dict] | None = None,
) -> Extraction | None:
    """Return None when the post is skipped before/without an LLM verdict."""
    now = now or datetime.now()
    complete_fn = complete or llm_client.complete_json
    text = "\n".join(part for part in (caption, ocr_text) if part).strip()
    if not is_turkish(text) or not looks_like_event(text):
        return None

    user = f"Gönderi metni:\n{text}\n\nBugünün tarihi: {now:%Y-%m-%d}."
    data = complete_fn(
        SYSTEM_PROMPT, user, [image_url] if image_url else None
    )
    if not data.get("is_event"):
        return Extraction(None, 0.0, data)

    confidence = score(data, text, now)
    date = _valid_future_date(data.get("date_start"), now)
    title = (data.get("title") or "").strip()
    if not title:
        return Extraction(None, confidence, data)
    event = {
        "title": title,
        "description": caption.strip()[:1000] or None,
        "date": date,
        "application_deadline": parse_event_date(data["deadline"])
        if isinstance(data.get("deadline"), str)
        else None,
        "location": data.get("location") or None,
        "url": post_url,
        "image_url": image_url,
        "source": SOURCE_NAME,
        "is_active": True,
        "confidence": confidence,
        "is_verified": False,
    }
    return Extraction(event, confidence, data)


def ocr_image(image_bytes: bytes) -> str:
    """Poster text via markitdown (optional) / Tesseract Turkish (optional)."""
    try:
        import io

        from markitdown import MarkItDown  # type: ignore

        result = MarkItDown().convert_stream(io.BytesIO(image_bytes), file_extension=".jpg")
        text = (result.text_content or "").strip()
        if text:
            return text
    except Exception:
        pass
    try:
        import io

        import pytesseract  # type: ignore
        from PIL import Image  # type: ignore

        return pytesseract.image_to_string(Image.open(io.BytesIO(image_bytes)), lang="tur").strip()
    except Exception:
        return ""


def should_auto_publish(confidence: float) -> bool:
    return confidence >= settings.instagram_min_confidence
