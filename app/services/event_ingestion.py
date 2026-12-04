from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, cast

from sqlalchemy.orm import Session, noload

from ..models.event import Event
from ..models.tag import Tag
from .date_extractor import parse_event_date
from .tag_service import classify_event
from .location_normalizer import normalize_location
from ..utils.event_dates import day_start, local_datetime, local_now
from ..utils.location import search_key

SessionFactory = Callable[[], Session]
NotificationAdapter = Callable[[list[dict[str, Any]]], None]
Clock = Callable[[], datetime]


class IngestionError(RuntimeError):
    """Raised when an ingestion transaction cannot be completed."""


@dataclass(frozen=True)
class ScrapedEvent:
    title: str | None
    url: str | None
    source: str
    description: str | None = None
    date: datetime | str | None = None
    application_deadline: datetime | str | None = None
    location: str | None = None
    image_url: str | None = None
    confidence: float | None = None
    is_verified: bool = True

    @classmethod
    def from_mapping(
        cls, payload: Mapping[str, Any], default_source: str
    ) -> "ScrapedEvent":
        return cls(
            title=payload.get("title"),
            url=payload.get("url"),
            source=payload.get("source") or default_source,
            description=payload.get("description"),
            date=payload.get("date"),
            application_deadline=payload.get("application_deadline"),
            location=normalize_location(payload.get("location")),
            image_url=payload.get("image_url"),
            confidence=payload.get("confidence"),
            is_verified=bool(payload.get("is_verified", True)),
        )

    def notification_payload(self) -> dict[str, Any]:
        return {
            "title": self.title,
            "url": self.url,
            "source": self.source,
            "description": self.description,
            "date": self.date,
            "application_deadline": self.application_deadline,
            "location": self.location,
            "image_url": self.image_url,
        }


@dataclass
class IngestionResult:
    new: int = 0
    updated: int = 0
    failed_urls: list[str] = field(default_factory=list)
    notification_error: str | None = None

    @property
    def failed(self) -> int:
        return len(self.failed_urls)

    def summary(self) -> str:
        value = f"New: {self.new}, Updated: {self.updated}"
        if self.failed:
            value += f", Failed: {self.failed}"
        return value


def normalize_date(value: datetime | str | None) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return local_datetime(value)
    if value.strip().casefold() in {"tarih belirtilmemiş", "belirtilmemiş", "-", ""}:
        return None
    parsed = parse_event_date(value)
    return local_datetime(parsed) if parsed else None


def _make_fingerprint(title: str | None, date: datetime | None, location: str | None) -> str:
    """Create a fingerprint for cross-source event matching.

    Normalized title + date (YYYY-MM-DD) + normalized city.
    """
    title_key = search_key(title or "")
    date_key = date.strftime("%Y-%m-%d") if date else "no-date"
    city_key = search_key(location or "") if location else "no-city"
    return f"{title_key}|{date_key}|{city_key}"


def _make_fingerprint_from_event(event: Event) -> str:
    """Create a fingerprint from an Event model instance."""
    # Event attributes are actual values when loaded from DB, not Column objects
    return _make_fingerprint(
        str(event.title) if event.title else None,
        event.date,  # type: ignore[arg-type]
        event.location,  # type: ignore[arg-type]
    )


_FUZZY_STOPWORDS = {"ve", "ile", "icin", "2025", "2026", "2027", "etkinligi", "etkinlik"}


def _title_tokens(title: str | None) -> set[str]:
    if not title:
        return set()
    return {
        tok
        for tok in search_key(title).split()
        if len(tok) > 1 and tok not in _FUZZY_STOPWORDS
    }


def _token_similarity(a: str | None, b: str | None) -> float:
    ta, tb = _title_tokens(a), _title_tokens(b)
    if not ta or not tb:
        return 0.0
    if ta <= tb or tb <= ta:
        return min(len(ta), len(tb)) / max(len(ta), len(tb)) if len(ta) != len(tb) else 1.0
    return len(ta & tb) / len(ta | tb)


def _find_fuzzy_match(
    candidates: Iterable[Event],
    title: str | None,
    date_value: datetime | None,
    location: str | None,
    url: str,
) -> Event | None:
    if date_value is None or not title:
        return None
    target_day = date_value.date()
    target_city = search_key(location) if location else ""
    best: Event | None = None
    best_score = 0.0
    for ev in candidates:
        if ev.url == url or ev.date is None:
            continue
        if ev.date.date() != target_day:
            continue
        ev_city = search_key(ev.location or "") if ev.location else ""
        if target_city and ev_city and target_city != ev_city:
            continue
        sim = _token_similarity(title, cast(str | None, ev.title))
        if sim >= 0.8 and sim > best_score:
            best = ev
            best_score = sim
    return best


class EventIngestion:
    """Persist canonical scraped events and enforce their lifecycle policy."""

    def __init__(
        self,
        session_factory: SessionFactory,
        notification_adapter: NotificationAdapter | None = None,
        clock: Clock = local_now,
        topic_filter: (
            Callable[[str | None, str | None, str | None], bool] | None
        ) = None,
    ):
        self._session_factory = session_factory
        self._notification_adapter = notification_adapter
        self._clock = clock
        self._topic_filter = topic_filter

    def ingest(self, events: Iterable[ScrapedEvent]) -> IngestionResult:
        items = list(events)
        result = IngestionResult()
        db = self._session_factory()
        new_events: list[ScrapedEvent] = []

        try:
            urls = [item.url for item in items if item.url]
            existing_map: dict[str, Event] = {
                cast(str, event.url): event
                for event in db.query(Event).filter(Event.url.in_(urls)).all()
            }
            all_tags: dict[str, Tag] = {
                str(tag.name): tag for tag in db.query(Tag).all()
            }
            fingerprint_map: dict[str, Event] | None = None
            all_events_for_fuzzy: list[Event] = []
            if not self._topic_filter and any(
                isinstance(item.url, str) and item.url and item.url not in existing_map
                for item in items
            ):
                fingerprint_map = {}
                all_events_for_fuzzy = (
                    db.query(Event).options(noload(Event.tags)).all()
                )
                for ev in all_events_for_fuzzy:
                    fingerprint_map.setdefault(_make_fingerprint_from_event(ev), ev)
            now = self._clock()
            seen_urls: set[str] = set()

            for index, item in enumerate(items):
                if (
                    not isinstance(item.url, str)
                    or not item.url.strip()
                    or not isinstance(item.title, str)
                    or not item.title.strip()
                ):
                    result.failed_urls.append(
                        item.url
                        if isinstance(item.url, str) and item.url
                        else f"<invalid-row:{index}>"
                    )
                    continue
                if item.url in seen_urls:
                    continue
                seen_urls.add(item.url)

                try:
                    is_new = False
                    with db.begin_nested():
                        date_value = normalize_date(item.date)
                        deadline_value = normalize_date(item.application_deadline)
                        existing = existing_map.get(item.url)
                        effective_description = item.description or (
                            cast(str | None, existing.description) if existing else None
                        )
                        topic_allowed = (
                            self._topic_filter(
                                item.title, effective_description, item.source
                            )
                            if self._topic_filter
                            else True
                        )
                        if existing:
                            self._update_event(
                                existing,
                                item,
                                date_value,
                                deadline_value,
                                now,
                                all_tags,
                                topic_allowed,
                            )
                        else:
                            # Cross-source deduplication: check for similar event from different source
                            # Skip if topic_filter is active (topic decision depends on source)
                            similar_event = None
                            fingerprint = None
                            if fingerprint_map is not None:
                                fingerprint = _make_fingerprint(item.title, date_value, item.location)
                                candidate = fingerprint_map.get(fingerprint)
                                if candidate is not None and candidate.url != item.url:
                                    similar_event = candidate
                                else:
                                    similar_event = _find_fuzzy_match(
                                        all_events_for_fuzzy,
                                        item.title,
                                        date_value,
                                        item.location,
                                        item.url,
                                    )

                            if similar_event:
                                if (
                                    similar_event.source == "Instagram Kulüpleri"
                                    and item.source != "Instagram Kulüpleri"
                                ):
                                    self._promote_to_platform(
                                        similar_event,
                                        item,
                                        date_value,
                                        deadline_value,
                                        now,
                                        all_tags,
                                        topic_allowed,
                                    )
                                else:
                                    # Merge source into existing similar event
                                    self._merge_source(similar_event, item.source, now)
                            else:
                                created_event = self._create_event(
                                    db,
                                    item,
                                    date_value,
                                    deadline_value,
                                    now,
                                    all_tags,
                                    topic_allowed,
                                )
                                is_new = True
                                if fingerprint_map is not None and fingerprint is not None:
                                    fingerprint_map.setdefault(fingerprint, created_event)
                                    all_events_for_fuzzy.append(created_event)

                    if is_new:
                        result.new += 1
                        if topic_allowed:
                            new_events.append(item)
                    else:
                        result.updated += 1
                except Exception:
                    result.failed_urls.append(item.url)

            db.commit()
        except Exception as exc:
            db.rollback()
            raise IngestionError(str(exc)) from exc
        finally:
            db.close()

        if new_events and self._notification_adapter:
            try:
                self._notification_adapter(
                    [event.notification_payload() for event in new_events]
                )
            except Exception as exc:
                result.notification_error = str(exc)

        return result

    def deactivate_past(self) -> int:
        db = self._session_factory()
        try:
            past_events = (
                db.query(Event)
                .filter(Event.is_active == True, Event.date < day_start(self._clock()))
                .all()
            )
            for event in past_events:
                event.is_active = False  # type: ignore[assignment]
                event.deactivation_reason = "past"  # type: ignore[assignment]
            db.commit()
            return len(past_events)
        except Exception as exc:
            db.rollback()
            raise IngestionError(str(exc)) from exc
        finally:
            db.close()

    def reconcile_source(
        self, source: str, grace_period: timedelta = timedelta(days=3)
    ) -> int:
        """Deactivate source events not observed within the grace period."""
        db = self._session_factory()
        cutoff = self._clock() - grace_period
        try:
            stale_events = (
                db.query(Event)
                .filter(
                    Event.source == source,
                    Event.is_active == True,
                    Event.last_seen_at < cutoff,
                )
                .all()
            )
            for event in stale_events:
                event.is_active = False  # type: ignore[assignment]
                event.deactivation_reason = "missing"  # type: ignore[assignment]
            db.commit()
            return len(stale_events)
        except Exception as exc:
            db.rollback()
            raise IngestionError(str(exc)) from exc
        finally:
            db.close()

    @staticmethod
    def _update_event(
        event: Event,
        item: ScrapedEvent,
        date_value: datetime | None,
        deadline_value: datetime | None,
        now: datetime,
        all_tags: dict[str, Tag],
        topic_allowed: bool = True,
    ) -> None:
        event.title = item.title or cast(str, event.title)  # type: ignore[assignment]
        event.description = item.description or cast(  # type: ignore[assignment]
            str | None, event.description
        )
        if date_value is not None:
            event.date = date_value  # type: ignore[assignment]
        effective_date = date_value or cast(datetime | None, event.date)
        if event.deactivation_reason in ("past", "missing", "topic") or event.is_active:
            # Only known automatic lifecycle decisions may be reversed by a scrape.
            event.is_active = topic_allowed and (effective_date is None or effective_date >= day_start(now))  # type: ignore[assignment]
            event.deactivation_reason = (None if event.is_active else "past") if topic_allowed else "topic"  # type: ignore[assignment]
        if deadline_value is not None:
            event.application_deadline = deadline_value  # type: ignore[assignment]
        event.location = item.location or cast(  # type: ignore[assignment]
            str | None, event.location
        )
        event.image_url = item.image_url or cast(  # type: ignore[assignment]
            str | None, event.image_url
        )
        event.scraped_at = now  # type: ignore[assignment]
        event.last_seen_at = now  # type: ignore[assignment]
        tag_names = classify_event(
            item.title or cast(str, event.title), item.description
        )
        event.tags = [all_tags[name] for name in tag_names if name in all_tags]

    @staticmethod
    def _merge_source(event: Event, new_source: str, now: datetime) -> None:
        """Add a new source to an existing event's sources array."""
        sources = list(event.sources or [])  # type: ignore[assignment]
        if new_source not in sources:
            sources.append(new_source)
            event.sources = sources  # type: ignore[assignment]
        event.last_seen_at = now  # type: ignore[assignment]

    @classmethod
    def _promote_to_platform(
        cls,
        event: Event,
        item: ScrapedEvent,
        date_value: datetime | None,
        deadline_value: datetime | None,
        now: datetime,
        all_tags: dict[str, Tag],
        topic_allowed: bool,
    ) -> None:
        """Upgrade an Instagram-sourced event when a canonical platform record appears."""
        cls._merge_source(event, item.source, now)
        event.source = item.source  # type: ignore[assignment]
        event.url = item.url  # type: ignore[assignment]
        event.is_verified = True  # type: ignore[assignment]
        event.confidence = None  # type: ignore[assignment]
        cls._update_event(
            event,
            item,
            date_value,
            deadline_value,
            now,
            all_tags,
            topic_allowed,
        )

    @staticmethod
    def _create_event(
        db: Session,
        item: ScrapedEvent,
        date_value: datetime | None,
        deadline_value: datetime | None,
        now: datetime,
        all_tags: dict[str, Tag],
        topic_allowed: bool = True,
    ) -> Event:
        event = Event(
            title=item.title,
            description=item.description,
            date=date_value,
            application_deadline=deadline_value,
            location=item.location,
            url=item.url,
            image_url=item.image_url,
            source=item.source,
            sources=[item.source],
            is_verified=item.is_verified,
            confidence=item.confidence,
            is_active=topic_allowed
            and (date_value is None or date_value >= day_start(now)),
            deactivation_reason=(
                "topic"
                if not topic_allowed
                else (
                    "past"
                    if date_value is not None and date_value < day_start(now)
                    else None
                )
            ),
            scraped_at=now,
            last_seen_at=now,
        )
        db.add(event)
        db.flush()
        tag_names = classify_event(item.title or "", item.description)
        event.tags = [all_tags[name] for name in tag_names if name in all_tags]
        return event


def build_event_ingestion() -> EventIngestion:
    from ..core.database import SessionLocal
    from .telegram_service import notify_new_events as notify_telegram
    from . import push_service
    from ..utils.topic_policy import announceable

    def notify_all(events: list[dict]) -> None:
        # Everything is listed on the site; only tech-relevant events are announced.
        events = announceable(events)
        if not events:
            return
        notify_telegram(events)
        db = SessionLocal()
        try:
            push_service.notify_new_events(db, events)
        finally:
            db.close()

    return EventIngestion(SessionLocal, notify_all)
