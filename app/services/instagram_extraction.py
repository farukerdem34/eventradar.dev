"""Turn an Instagram post (caption + poster image) into a canonical event dict.

Turkish only, tuned for 7B-9B Instruct models: structured prompt with 1-shot example
and normalization of common small-model JSON quirks ("null", "true", etc.).
"""

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Callable

from ..core.config import settings
from . import llm_client
from .date_extractor import extract_date_from_text, parse_event_date

SOURCE_NAME = "Instagram Kulüpleri"
_MAX_INPUT_CHARS = 2500

EVENT_KEYWORDS = re.compile(
    r"hackathon|hackaton|datathon|bootcamp|\bctf\b|yarışma|kayıt|başvuru|etkinlik|"
    r"workshop|atölye|zirve|huntathon|game ?jam",
    re.IGNORECASE,
)
_TR_WORDS = {
    "ve", "bir", "bu", "için", "ile", "da", "de", "çok", "tarih", "kayıt",
    "başvuru", "etkinlik", "katılım", "ücretsiz", "saat", "yer", "kulübü",
    "topluluğu", "üniversitesi", "herkes", "bekliyoruz", "son", "gün",
}
_TR_CHARS = set("çğıöşüÇĞİÖŞÜ")
_WORD = re.compile(r"[a-zA-ZçğıöşüÇĞİÖŞÜ]+")
_NULL_STRINGS = {"null", "none", "nil", "n/a", "yok", "belirtilmemiş", "bilinmiyor", "-"}

SYSTEM_PROMPT = """Sen Türkiye'deki üniversite kulüplerinin Türkçe Instagram gönderilerinden teknoloji etkinliği bilgisi çıkaran bir veri ayrıştırıcısın.

KURALLAR:
1. Yalnızca TEK BİR geçerli JSON objesi döndür. Açıklama, giriş cümlesi veya ek metin yazma.
2. Metinde açıkça geçmeyen hiçbir alanı tahmin etme; emin değilsen null yaz.
3. Tarihleri "YYYY-MM-DD HH:MM" veya saat yoksa "YYYY-MM-DD" formatında yaz. Yıl yazmıyorsa verilen "Bugünün tarihi" bilgisini referans al.
4. Sadece hackathon, datathon, bootcamp, CTF, teknik yarışma veya teknik atölye/workshop ise is_event=true yap. Kulüp tanışma toplantısı, çekiliş, bayram kutlaması veya genel duyuru ise is_event=false yap.

JSON ŞEMASI:
{
  "is_event": true | false,
  "title": string | null,
  "type": "hackathon" | "datathon" | "bootcamp" | "ctf" | "workshop" | "other",
  "date_start": "YYYY-MM-DD HH:MM" | "YYYY-MM-DD" | null,
  "date_end": "YYYY-MM-DD HH:MM" | "YYYY-MM-DD" | null,
  "location": string | null,
  "registration_url": string | null,
  "deadline": "YYYY-MM-DD" | null
}

ÖRNEK GİRDİ:
Gönderi metni:
İTÜ IEEE CS olarak 18 Mayıs 2026 saat 10:00'da Ayazağa Kampüsü'nde Yapay Zeka Hackathonu düzenliyoruz! Son başvuru 10 Mayıs.
Bugünün tarihi: 2026-05-01.

ÖRNEK ÇIKTI:
{"is_event": true, "title": "İTÜ IEEE CS Yapay Zeka Hackathonu", "type": "hackathon", "date_start": "2026-05-18 10:00", "date_end": null, "location": "Ayazağa Kampüsü, İstanbul", "registration_url": null, "deadline": "2026-05-10"}"""


@dataclass(frozen=True)
class Extraction:
    event: dict | None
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


def _clean_str(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.casefold() in _NULL_STRINGS:
        return None
    return cleaned


def _as_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.strip().casefold() in {"true", "1", "yes", "evet"}
    return False


def _normalize_raw(data: dict[str, Any]) -> dict[str, Any]:
    event_type = _clean_str(data.get("type"))
    if event_type:
        event_type = event_type.lower()
    return {
        "is_event": _as_bool(data.get("is_event")),
        "title": _clean_str(data.get("title")),
        "type": event_type,
        "date_start": _clean_str(data.get("date_start")),
        "date_end": _clean_str(data.get("date_end")),
        "location": _clean_str(data.get("location")),
        "registration_url": _clean_str(data.get("registration_url")),
        "deadline": _clean_str(data.get("deadline")),
    }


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
    if data.get("title"):
        value += 0.25
    date = _valid_future_date(data.get("date_start"), now)
    if date:
        value += 0.35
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

    trimmed = text[:_MAX_INPUT_CHARS]
    user = (
        f"Gönderi metni:\n{trimmed}\n\n"
        f"Bugünün tarihi: {now:%Y-%m-%d}.\n"
        "JSON:"
    )
    raw = complete_fn(SYSTEM_PROMPT, user, [image_url] if image_url else None)
    data = _normalize_raw(raw)
    if not data["is_event"]:
        return Extraction(None, 0.0, data)

    confidence = score(data, text, now)
    date = _valid_future_date(data["date_start"], now)
    title = data["title"]
    if not title:
        return Extraction(None, confidence, data)
    deadline_raw = data["deadline"]
    event = {
        "title": title,
        "description": caption.strip()[:1000] or None,
        "date": date,
        "application_deadline": parse_event_date(deadline_raw) if deadline_raw else None,
        "location": data["location"],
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
