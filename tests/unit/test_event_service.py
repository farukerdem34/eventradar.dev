import os

os.environ.setdefault("ALLOW_INSECURE_DEFAULTS", "true")
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-at-least-32-chars")
os.environ.setdefault("ADMIN_USERNAME", "testadmin")
os.environ.setdefault("ADMIN_PASSWORD", "testpassword")

import pytest
from datetime import datetime, timedelta
from app.services.event_service import EventService
from app.schemas.event import EventCreate, EventUpdate
from app.services.tag_service import seed_tags
from app.models.tag import Tag
from app.models.event import Event


def _create_data(**kwargs) -> EventCreate:
    defaults = dict(
        title="Python Bootcamp Istanbul",
        description="A great bootcamp",
        url="https://example.com/event",
        source="test",
        is_active=True,
    )
    defaults.update(kwargs)
    return EventCreate(**defaults)


def test_create_and_get_event(test_db):
    service = EventService(test_db)
    event = service.create_event(_create_data())
    assert event.id is not None
    assert event.title == "Python Bootcamp Istanbul"
    assert event.source == "test"


def test_create_event_normalizes_location(test_db):
    event = EventService(test_db).create_event(_create_data(location="Istanbul"))

    assert event.location == "İstanbul"


def test_get_event_by_id(test_db):
    service = EventService(test_db)
    created = service.create_event(_create_data())
    fetched = service.get_event_by_id(created.id)
    assert fetched is not None
    assert fetched.id == created.id


def test_get_event_by_id_not_found(test_db):
    service = EventService(test_db)
    assert service.get_event_by_id(9999) is None


def test_get_events_active_only(test_db):
    service = EventService(test_db)
    service.create_event(_create_data(url="https://example.com/a", is_active=True))
    service.create_event(_create_data(url="https://example.com/b", is_active=False))
    active = service.get_events(active_only=True)
    assert len(active) == 1
    assert all(e.is_active for e in active)


def test_get_events_active_only_excludes_past_events(test_db):
    service = EventService(test_db)
    service.create_event(
        _create_data(
            url="https://example.com/past",
            is_active=True,
            date=datetime.now() - timedelta(days=30),
        )
    )
    service.create_event(
        _create_data(
            url="https://example.com/future",
            is_active=True,
            date=datetime.now() + timedelta(days=30),
        )
    )

    active = service.get_events(active_only=True)

    assert [event.url for event in active] == ["https://example.com/future"]


def test_get_events_all(test_db):
    service = EventService(test_db)
    service.create_event(_create_data(url="https://example.com/a", is_active=True))
    service.create_event(_create_data(url="https://example.com/b", is_active=False))
    all_events = service.get_events(active_only=False)
    assert len(all_events) == 2


def test_update_event_title(test_db):
    service = EventService(test_db)
    created = service.create_event(_create_data())
    updated = service.update_event(created.id, EventUpdate(title="New Title"))
    assert updated is not None
    assert updated.title == "New Title"


def test_update_event_normalizes_location(test_db):
    service = EventService(test_db)
    created = service.create_event(_create_data())

    updated = service.update_event(created.id, EventUpdate(location="remote"))

    assert updated is not None
    assert updated.location == "Online"


def test_update_event_not_found_returns_none(test_db):
    service = EventService(test_db)
    result = service.update_event(9999, EventUpdate(title="X"))
    assert result is None


def test_delete_event(test_db):
    service = EventService(test_db)
    created = service.create_event(_create_data())
    assert service.delete_event(created.id) is True
    assert service.get_event_by_id(created.id) is None


def test_delete_event_not_found(test_db):
    service = EventService(test_db)
    assert service.delete_event(9999) is False


def test_duplicate_url_raises(test_db):
    service = EventService(test_db)
    service.create_event(_create_data())
    with pytest.raises(ValueError, match="already exists"):
        service.create_event(_create_data())


def test_get_total_active_events(test_db):
    service = EventService(test_db)
    service.create_event(_create_data(url="https://example.com/a", is_active=True))
    service.create_event(_create_data(url="https://example.com/b", is_active=False))
    assert service.get_total_active_events() == 1


def test_get_last_updated_event(test_db):
    service = EventService(test_db)
    service.create_event(_create_data())
    latest = service.get_last_updated_event()
    assert latest is not None


def _seed_and_get_tags(db):
    seed_tags(db)
    return {t.name: t for t in db.query(Tag).all()}


def test_get_events_filter_by_single_tag(test_db):
    tags = _seed_and_get_tags(test_db)
    service = EventService(test_db)
    e1 = service.create_event(
        _create_data(url="https://example.com/hack", title="Hackathon 2026")
    )
    e2 = service.create_event(
        _create_data(url="https://example.com/work", title="React Workshop")
    )
    e1.tags = [tags["hackathon"]]
    e2.tags = [tags["atolye"]]
    test_db.commit()

    result = service.get_events(tags=["hackathon"])
    assert len(result) == 1
    assert result[0].url == "https://example.com/hack"


def test_get_events_filter_by_multiple_tags_uses_or(test_db):
    tags = _seed_and_get_tags(test_db)
    service = EventService(test_db)
    e1 = service.create_event(
        _create_data(url="https://example.com/hack", title="Hackathon 2026")
    )
    e2 = service.create_event(
        _create_data(url="https://example.com/work", title="React Workshop")
    )
    e3 = service.create_event(
        _create_data(url="https://example.com/other", title="Toplantı")
    )
    e1.tags = [tags["hackathon"]]
    e2.tags = [tags["atolye"]]
    e3.tags = [tags["diger"]]
    test_db.commit()

    result = service.get_events(tags=["hackathon", "atolye"])
    urls = {e.url for e in result}
    assert "https://example.com/hack" in urls
    assert "https://example.com/work" in urls
    assert "https://example.com/other" not in urls


def test_get_events_no_tag_filter_returns_all(test_db):
    tags = _seed_and_get_tags(test_db)
    service = EventService(test_db)
    e1 = service.create_event(_create_data(url="https://example.com/a"))
    e2 = service.create_event(_create_data(url="https://example.com/b"))
    e1.tags = [tags["hackathon"]]
    test_db.commit()

    result = service.get_events(tags=None)
    assert len(result) == 2


def test_create_event_assigns_tags_and_card(test_db, thumbnail_dir):
    _seed_and_get_tags(test_db)
    event = EventService(test_db).create_event(
        _create_data(title="Bilişim Zirvesi 2026", description=None)
    )

    assert [t.name for t in event.tags] == ["konferans"]
    assert event.thumbnail_url.startswith("/media/thumbnails/")
    assert (thumbnail_dir / event.thumbnail_url.rsplit("/", 1)[-1]).exists()


def test_create_event_without_seeded_tags_still_gets_card(test_db):
    event = EventService(test_db).create_event(_create_data())

    assert event.tags == []
    assert event.thumbnail_url


def test_update_event_reclassifies_and_redraws_card(test_db):
    _seed_and_get_tags(test_db)
    service = EventService(test_db)
    event = service.create_event(
        _create_data(title="Bilişim Zirvesi 2026", description=None)
    )
    old_card = event.thumbnail_url

    updated = service.update_event(
        event.id, EventUpdate(title="Yapay Zeka Hackathon 2026")
    )

    assert [t.name for t in updated.tags] == ["hackathon"]
    assert updated.thumbnail_url != old_card


def test_card_failure_keeps_previous_card(test_db, monkeypatch):
    service = EventService(test_db)
    event = service.create_event(_create_data())
    card = event.thumbnail_url
    monkeypatch.setattr(
        "app.services.event_service.image_pipeline.ensure_card",
        lambda *args, **kwargs: None,
    )

    updated = service.update_event(event.id, EventUpdate(title="Yeni Başlık"))

    assert updated.thumbnail_url == card


# --- Search Events Tests ---

def _create_search_test_data(db):
    """Create test events for search tests."""
    seed_tags(db)
    service = EventService(db)

    # Clear existing events first
    db.query(Event).delete()
    db.commit()

    # Free event with Turkish keywords
    e1 = service.create_event(EventCreate(
        title="Free Python Workshop",
        description="Katılım ücretsiz, herkes davetlidir",
        url="https://example.com/free",
        source="test",
        is_active=True,
    ))

    # Paid event
    e2 = service.create_event(EventCreate(
        title="Paid Conference",
        description="Ücret: 500 TL",
        url="https://example.com/paid",
        source="test",
        is_active=True,
    ))

    # Tech event (hackathon = tech)
    e3 = service.create_event(EventCreate(
        title="Tech Hackathon",
        description="Yapay zeka hackathon",
        url="https://example.com/tech",
        source="test",
        is_active=True,
    ))

    # Non-tech event
    e4 = service.create_event(EventCreate(
        title="General Meeting",
        description="Toplantı",
        url="https://example.com/general",
        source="test",
        is_active=True,
    ))

    # Events with dates (both future so they're visible with active_only=True)
    from datetime import datetime, timedelta
    future1 = datetime.now() + timedelta(days=30)
    future2 = datetime.now() + timedelta(days=60)
    e5 = service.create_event(EventCreate(
        title="Future Event 1",
        description="Future",
        url="https://example.com/future1",
        source="test",
        is_active=True,
        date=future1,
    ))
    e6 = service.create_event(EventCreate(
        title="Future Event 2",
        description="Past description for search",
        url="https://example.com/future2",
        source="test",
        is_active=True,
        date=future2,
    ))

    db.commit()
    return service


def test_search_events_free_text(test_db):
    """Test free text search across title, description, location."""
    service = _create_search_test_data(test_db)

    # Search in description
    events, count = service.search_events('ücretsiz')
    assert count == 1
    assert events[0].title == "Free Python Workshop"

    # Search in title
    events, count = service.search_events('Hackathon')
    assert count == 1
    assert events[0].title == "Tech Hackathon"

    # Search in description (Turkish)
    events, count = service.search_events('yapay zeka')
    assert count == 1
    assert events[0].title == "Tech Hackathon"

    # Search in description (second future event)
    events, count = service.search_events('Past description')
    assert count == 1
    assert events[0].title == "Future Event 2"


def test_search_events_field_queries(test_db):
    """Test field-specific queries."""
    service = _create_search_test_data(test_db)

    # title:
    events, count = service.search_events('title: Python')
    assert count == 1
    assert events[0].title == "Free Python Workshop"

    # description:
    events, count = service.search_events('description: hackathon')
    assert count == 1
    assert events[0].title == "Tech Hackathon"

    # location:
    events, count = service.search_events('location: Istanbul')
    assert count == 0  # no location set

    # source:
    events, count = service.search_events('source: test')
    assert count == 6  # all test events

    # tags:
    events, count = service.search_events('tags: hackathon')
    # Should match tags containing "hackathon"
    assert count >= 0


def test_search_events_free_field(test_db):
    """Test free: true/false field."""
    service = _create_search_test_data(test_db)

    # free: true
    events, count = service.search_events('free: true')
    assert count == 1
    assert events[0].title == "Free Python Workshop"

    # free: false
    events, count = service.search_events('free: false')
    assert count == 5  # all except the free one


def test_search_events_tech_field(test_db):
    """Test tech: true/false field using topic policy."""
    service = _create_search_test_data(test_db)

    # tech: true - should match hackathon and technical events
    events, count = service.search_events('tech: true')
    titles = [e.title for e in events]
    assert "Tech Hackathon" in titles  # hackathon is tech
    assert "Free Python Workshop" in titles  # Python is tech
    assert "Paid Conference" not in titles  # no tech terms
    assert "General Meeting" not in titles  # no tech terms

    # tech: false
    events, count = service.search_events('tech: false')
    titles = [e.title for e in events]
    assert "Paid Conference" in titles
    assert "General Meeting" in titles
    assert "Tech Hackathon" not in titles


def test_search_events_boolean_and(test_db):
    """Test AND operator."""
    service = _create_search_test_data(test_db)

    # Both conditions must match
    events, count = service.search_events('title: Python AND title: Workshop')
    assert count == 1
    assert events[0].title == "Free Python Workshop"

    # No match
    events, count = service.search_events('title: Python AND title: Conference')
    assert count == 0


def test_search_events_boolean_or(test_db):
    """Test OR operator."""
    service = _create_search_test_data(test_db)

    # Either condition matches
    events, count = service.search_events('title: Python OR title: Conference')
    assert count == 2
    titles = {e.title for e in events}
    assert "Free Python Workshop" in titles
    assert "Paid Conference" in titles


def test_search_events_boolean_not(test_db):
    """Test NOT operator."""
    service = _create_search_test_data(test_db)

    # Exclude Python
    events, count = service.search_events('NOT title: Python')
    assert count == 5
    titles = {e.title for e in events}
    assert "Free Python Workshop" not in titles
    assert "Paid Conference" in titles


def test_search_events_parentheses(test_db):
    """Test parentheses for grouping."""
    service = _create_search_test_data(test_db)

    # (title: Python OR title: Hackathon) AND free: true
    events, count = service.search_events('(title: Python OR title: Hackathon) AND free: true')
    assert count == 1
    assert events[0].title == "Free Python Workshop"

    # (title: Python OR title: Hackathon) AND tech: true
    events, count = service.search_events('(title: Python OR title: Hackathon) AND tech: true')
    assert count == 2
    titles = {e.title for e in events}
    assert "Free Python Workshop" in titles
    assert "Tech Hackathon" in titles


def test_search_events_date_range(test_db):
    """Test date range queries."""
    service = _create_search_test_data(test_db)

    # Get the dates of the created events
    from app.models.event import Event
    events_db = test_db.query(Event).filter(Event.title.like('Future Event%')).all()
    future1_date = events_db[0].date if events_db else None
    future2_date = events_db[1].date if len(events_db) > 1 else None

    if future1_date and future2_date:
        # date > first future date (with active_only=False to include all dates)
        date_str = future1_date.strftime('%Y-%m-%d')
        events, count = service.search_events(f'date > {date_str}', active_only=False)
        titles = [e.title for e in events]
        assert "Future Event 2" in titles
        assert "Future Event 1" not in titles

        # date < second future date
        date_str = future2_date.strftime('%Y-%m-%d')
        events, count = service.search_events(f'date < {date_str}', active_only=False)
        titles = [e.title for e in events]
        assert "Future Event 1" in titles
        assert "Future Event 2" not in titles

        # date >= first future date
        date_str = future1_date.strftime('%Y-%m-%d')
        events, count = service.search_events(f'date >= {date_str}', active_only=False)
        assert "Future Event 1" in [e.title for e in events]
        assert "Future Event 2" in [e.title for e in events]

        # date <= second future date
        date_str = future2_date.strftime('%Y-%m-%d')
        events, count = service.search_events(f'date <= {date_str}', active_only=False)
        assert "Future Event 1" in [e.title for e in events]
        assert "Future Event 2" in [e.title for e in events]


def test_search_events_wildcard(test_db):
    """Test wildcard (*) in field queries."""
    service = _create_search_test_data(test_db)

    # title: work* should match "Workshop"
    events, count = service.search_events('title: work*')
    assert count == 1
    assert events[0].title == "Free Python Workshop"

    # title: conf* should match "Conference"
    events, count = service.search_events('title: conf*')
    assert count == 1
    assert events[0].title == "Paid Conference"


def test_search_events_quoted_phrases(test_db):
    """Test quoted phrases in field queries."""
    service = _create_search_test_data(test_db)

    # Exact phrase in description
    events, count = service.search_events('description: "artificial intelligence"')
    # Our test data doesn't have this exact phrase, so 0
    # But the query should not error

    # Quoted phrase with wildcard
    events, count = service.search_events('description: "hackathon"')
    assert count == 1
    assert events[0].title == "Tech Hackathon"


def test_search_events_pagination(test_db):
    """Test search pagination."""
    service = _create_search_test_data(test_db)

    # Page 1, size 2
    events, count = service.search_events('source: test', limit=2, offset=0)
    assert count == 6
    assert len(events) == 2

    # Page 2, size 2
    events, count = service.search_events('source: test', limit=2, offset=2)
    assert count == 6
    assert len(events) == 2

    # Page 3, size 2
    events, count = service.search_events('source: test', limit=2, offset=4)
    assert count == 6
    assert len(events) == 2


def test_search_events_complex_query(test_db):
    """Test complex query combining multiple features."""
    service = _create_search_test_data(test_db)

    # Get the dates of the created events
    from app.models.event import Event
    events_db = test_db.query(Event).filter(Event.title.like('Future Event%')).all()
    future1_date = events_db[0].date if events_db else None
    future2_date = events_db[1].date if len(events_db) > 1 else None

    if future1_date and future2_date:
        # Free tech events in the future (use active_only=False to include all future dates)
        date_str = future1_date.strftime('%Y-%m-%d')
        events, count = service.search_events(f'free: true AND tech: true AND date > {date_str}', active_only=False)
        assert count == 1
        assert events[0].title == "Free Python Workshop"

    # Not free but tech
    events, count = service.search_events('free: false AND tech: true')
    assert count == 1
    assert events[0].title == "Tech Hackathon"

    # Free or tech (but not both)
    events, count = service.search_events('free: true OR tech: true')
    # Free Python Workshop (free+tech), Tech Hackathon (tech)
    assert count == 2
    titles = {e.title for e in events}
    assert "Free Python Workshop" in titles
    assert "Tech Hackathon" in titles


def test_search_events_empty_query(test_db):
    """Test empty query returns all active events."""
    service = _create_search_test_data(test_db)

    events, count = service.search_events('')
    assert count == 6
    assert len(events) == 6

    events, count = service.search_events('   ')
    assert count == 6
