from datetime import datetime
from types import SimpleNamespace

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.database import Base
from app.models.event import Event
from app.models.instagram import InstagramAccount, InstagramCandidate
from app.scrapers.instagram_scraper import (
    InstagramRateLimitError,
    extract_mentions,
    fetch_profile_posts,
    scrape_instagram_events,
)
from app.services.event_ingestion import EventIngestion, ScrapedEvent
from app.services.instagram_discovery import (
    extract_handles_from_text,
    is_turkish_club_bio,
    run_discovery,
)
from app.services.instagram_extraction import extract_event, is_turkish


def _make_session_factory():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine)


def test_turkish_filter_drops_english_posts():
    assert is_turkish("İTÜ Bilgisayar Kulübü Hackathon başlıyor! Kayıt ve başvuru için bio.")
    assert not is_turkish("Join our global AI Hackathon this weekend in London!")


def test_extract_event_scores_high_when_rule_date_matches():
    now = datetime(2026, 4, 1, 10, 0)

    def fake_complete(system, user, images=None):
        return {
            "is_event": True,
            "title": "İTÜ AI Hackathon",
            "type": "hackathon",
            "date_start": "2026-04-12 10:00",
            "date_end": "2026-04-13 18:00",
            "location": "İstanbul",
            "registration_url": "https://example.com/basvur",
            "deadline": "2026-04-10",
        }

    res = extract_event(
        post_url="https://www.instagram.com/p/ABC123/",
        caption="İTÜ AI Hackathon 12 Nisan 2026 tarihinde İstanbul'da! Kayıt için link.",
        now=now,
        complete=fake_complete,
    )
    assert res is not None
    assert res.event is not None
    assert res.confidence >= 0.85
    assert res.event["is_verified"] is False


def test_scraper_stops_early_on_rate_limit_and_queues_low_confidence(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "http://localhost:11434/v1")
    monkeypatch.setattr(settings, "llm_model", "qwen2.5:7b")
    monkeypatch.setattr(settings, "instagram_min_confidence", 0.75)
    monkeypatch.setattr(settings, "instagram_request_delay", 0.0)

    SessionLocal = _make_session_factory()
    db = SessionLocal()
    db.add_all(
        [
            InstagramAccount(handle="kulup_a", status="active"),
            InstagramAccount(handle="kulup_b", status="active"),
        ]
    )
    db.commit()
    db.close()

    def fake_fetcher(handle):
        if handle == "kulup_b":
            raise InstagramRateLimitError("HTTP 429")
        return [
            {
                "shortcode": "SC1",
                "post_url": "https://www.instagram.com/p/SC1/",
                "caption": "Yıldız Datathon etkinliği için @yildiz_ai ile birlikteyiz! Başvuru yakında.",
                "image_url": None,
                "taken_at": datetime(2026, 4, 5),
            }
        ]

    monkeypatch.setattr(
        "app.services.llm_client.complete_json",
        lambda sys, usr, imgs=None: {
            "is_event": True,
            "title": "Yıldız Datathon",
            "type": "datathon",
            "date_start": None,
        },
    )

    events = scrape_instagram_events(
        session_factory=SessionLocal,
        post_fetcher=fake_fetcher,
        image_fetcher=lambda _: b"",
        sleep_fn=lambda _: None,
        now=datetime(2026, 4, 6),
    )
    assert events == []

    db = SessionLocal()
    assert db.query(InstagramCandidate).count() == 1
    mentioned = db.query(InstagramAccount).filter_by(handle="yildiz_ai").first()
    assert mentioned is not None and mentioned.status == "candidate"
    blocked = db.query(InstagramAccount).filter_by(handle="kulup_b").first()
    assert blocked is not None and blocked.fail_count == 1
    db.close()


def test_fetch_profile_posts_detects_login_wall():
    def fake_get(url, headers, timeout, allow_redirects):
        return SimpleNamespace(
            status_code=302,
            headers={"Location": "https://www.instagram.com/accounts/login/"},
            text="",
        )

    with pytest.raises(InstagramRateLimitError):
        fetch_profile_posts("odtu_cclub", getter=fake_get)


def test_discovery_extracts_handles_and_filters_turkish_bios():
    SessionLocal = _make_session_factory()
    db = SessionLocal()
    db.add(
        Event(
            title="Komünite Hackathon",
            url="https://komunite.com.tr/e/1",
            source="Komünite",
            description="Organizatör: https://instagram.com/itu_ieee_cs/ ve instagram.com/p/XYZ/",
        )
    )
    db.commit()

    added = run_discovery(
        db,
        queries=("q1",),
        search_fn=lambda q: ["bogazici_cs"],
    )
    assert added == 2
    assert extract_handles_from_text("https://instagram.com/p/123/ instagram.com/odtu_ai/") == ["odtu_ai"]
    assert is_turkish_club_bio("İTÜ Bilgisayar Kulübü resmi hesabı. Hackathon ve eğitimler için takip et!")
    assert not is_turkish_club_bio("Official computer science club at MIT.")
    db.close()


def test_fuzzy_dedupe_keeps_platform_primary_and_promotes_instagram():
    SessionLocal = _make_session_factory()
    ingestion = EventIngestion(SessionLocal)

    # Case 1: Instagram arrives first, then Komünite arrives -> promoted to Komünite
    ingestion.ingest(
        [
            ScrapedEvent(
                title="Boğaziçi Yapay Zeka Hackathonu",
                url="https://www.instagram.com/p/IG1/",
                source="Instagram Kulüpleri",
                date=datetime(2026, 5, 20, 10, 0),
                location=None,
                is_verified=False,
                confidence=0.85,
            )
        ]
    )
    ingestion.ingest(
        [
            ScrapedEvent(
                title="Boğaziçi Yapay Zeka Hackathonu 2026",
                url="https://komunite.com.tr/etkinlik/boun-ai",
                source="Komünite",
                date=datetime(2026, 5, 20, 9, 0),
                location="İstanbul",
                is_verified=True,
            )
        ]
    )

    db = SessionLocal()
    events = db.query(Event).all()
    assert len(events) == 1
    ev = events[0]
    assert ev.source == "Komünite"
    assert ev.url == "https://komunite.com.tr/etkinlik/boun-ai"
    assert ev.is_verified is True
    assert set(ev.sources) == {"Instagram Kulüpleri", "Komünite"}
    db.close()


def test_extract_mentions():
    assert extract_mentions("Ortaklık: @itu_cs ve @odtu.ai.") == ["itu_cs", "odtu.ai"]


def test_extract_event_normalizes_instruct_string_quirks():
    now = datetime(2026, 4, 1, 10, 0)

    res = extract_event(
        post_url="https://www.instagram.com/p/QUIRK1/",
        caption="ODTÜ Siber Güvenlik CTF etkinliği 20 Nisan 2026 tarihinde başlıyor! Kayıt için link.",
        now=now,
        complete=lambda s, u, i=None: {
            "is_event": "true",
            "title": "ODTÜ CTF",
            "type": "CTF",
            "date_start": "2026-04-20",
            "location": "belirtilmemiş",
            "registration_url": "null",
            "deadline": "None",
        },
    )
    assert res is not None
    assert res.event is not None
    assert res.event["location"] is None
    assert res.event["application_deadline"] is None
    assert res.raw["type"] == "ctf"
