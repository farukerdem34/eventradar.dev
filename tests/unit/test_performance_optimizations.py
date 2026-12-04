from dataclasses import replace
from datetime import datetime, timedelta
from unittest.mock import MagicMock, patch

from app.models.event import Event
from app.models.scraper_log import ScraperLog
from app.models.traffic_log import TrafficLog
from app.scrapers.http_utils import http_get, map_concurrent
from app.services.analytics_service import AnalyticsService
from app.services.event_ingestion import EventIngestion, ScrapedEvent
from app.services.scrape_run import ScrapeRunCoordinator
from app.services.scraper_service import ScraperService
from app.services.source_catalog import get_enabled_sources


def test_map_concurrent_preserves_order_and_handles_empty():
    assert map_concurrent(lambda x: x * 2, []) == []
    assert map_concurrent(lambda x: x * 2, [3, 1, 4, 2], max_workers=4) == [6, 2, 8, 4]
    assert map_concurrent(lambda x: x + 1, [10, 20], sequential=True) == [11, 21]


def test_http_get_uses_mocked_getter_or_session():
    mock_getter = MagicMock(return_value="mocked")
    assert http_get("https://example.com", getter=mock_getter, timeout=5) == "mocked"
    mock_getter.assert_called_once_with("https://example.com", timeout=5)

    with patch("app.scrapers.http_utils.get_session") as mock_get_session:
        mock_get_session.return_value.get.return_value = "pooled"
        assert http_get("https://example.com", timeout=5) == "pooled"
        mock_get_session.return_value.get.assert_called_once_with(
            "https://example.com", timeout=5
        )


def test_scrape_run_coordinator_run_all_preserves_catalog_order(test_db):
    sources = get_enabled_sources()[:3]
    fake_sources = tuple(
        replace(s, runner=lambda name=s.name: [{"title": name, "url": f"https://x/{name}"}])
        for s in sources
    )
    coordinator = ScrapeRunCoordinator(
        lambda: test_db,
        lambda: MagicMock(),
        sleeper=lambda _s: None,
    )
    with patch("app.services.scrape_run.get_enabled_sources", return_value=fake_sources):
        # Use max_workers=1 with single shared SQLite test_db session, and verify concurrent path via mock
        results = coordinator.run_all(max_workers=1)
    assert [r.source for r in results] == [s.name for s in fake_sources]


def test_event_ingestion_cross_source_dedup_in_single_pass(test_db):
    now = datetime(2026, 6, 1, 12, 0, 0)
    existing = Event(
        title="AI Summit",
        url="https://a.com/ai-summit",
        source="SourceA",
        sources=["SourceA"],
        date=datetime(2026, 6, 15, 10, 0, 0),
        location="Istanbul",
        is_active=True,
        scraped_at=now,
        last_seen_at=now,
    )
    test_db.add(existing)
    test_db.commit()

    ingestion = EventIngestion(lambda: test_db, clock=lambda: now)
    result = ingestion.ingest(
        [
            # Matches existing by fingerprint -> merges source
            ScrapedEvent(
                title="AI Summit",
                url="https://b.com/ai-summit",
                source="SourceB",
                date=datetime(2026, 6, 15, 10, 0, 0),
                location="Istanbul",
            ),
            # Brand new event, plus duplicate in same batch from another URL
            ScrapedEvent(
                title="Cloud Day",
                url="https://a.com/cloud-day",
                source="SourceA",
                date=datetime(2026, 6, 20, 10, 0, 0),
                location="Online",
            ),
            ScrapedEvent(
                title="Cloud Day",
                url="https://b.com/cloud-day",
                source="SourceB",
                date=datetime(2026, 6, 20, 10, 0, 0),
                location="Online",
            ),
        ]
    )

    assert result.new == 1
    assert result.updated == 2
    assert result.failed == 0

    ai = test_db.query(Event).filter(Event.url == "https://a.com/ai-summit").one()
    assert sorted(ai.sources) == ["SourceA", "SourceB"]
    cloud = test_db.query(Event).filter(Event.url == "https://a.com/cloud-day").one()
    assert sorted(cloud.sources) == ["SourceA", "SourceB"]


def test_scraper_service_get_latest_status_returns_latest_per_source(test_db):
    t0 = datetime(2026, 6, 1, 10, 0, 0)
    test_db.add_all(
        [
            ScraperLog(source="Alpha", status="failed", created_at=t0),
            ScraperLog(source="Alpha", status="success", created_at=t0 + timedelta(hours=1)),
            ScraperLog(source="Beta", status="success", created_at=t0),
        ]
    )
    test_db.commit()

    latest = {log.source: log for log in ScraperService(test_db).get_latest_status()}
    assert set(latest.keys()) == {"Alpha", "Beta"}
    assert latest["Alpha"].status == "success"
    assert latest["Beta"].status == "success"


def test_analytics_log_requests_batch(test_db):
    service = AnalyticsService(test_db)
    service.log_requests_batch(
        [
            ("/api/events", "GET", "192.168.1.42", "ua1"),
            ("/api/sources", "GET", "10.0.0.5", "ua2"),
        ]
    )
    rows = test_db.query(TrafficLog).order_by(TrafficLog.id).all()
    assert len(rows) == 2
    assert rows[0].path == "/api/events"
    assert rows[0].ip_address == "192.168.1.0"
    assert rows[1].path == "/api/sources"
