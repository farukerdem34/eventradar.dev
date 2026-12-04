from dataclasses import asdict, dataclass

from sqlalchemy import case, desc, func, or_
from sqlalchemy.orm import Session

from ..models.event import Event
from ..models.scraper_log import ScraperLog
from .source_catalog import get_enabled_sources


@dataclass(frozen=True)
class SourceQualityMetric:
    key: str
    source: str
    total_events: int
    active_events: int
    missing_date: int
    missing_location: int
    missing_description: int
    completeness_percent: float
    success_rate_percent: float | None
    consecutive_failures: int
    last_status: str | None
    last_error: str | None
    last_run_at: str | None


class SourceQuality:
    """Compute source health and event-data completeness behind one interface."""

    def __init__(self, db: Session):
        self._db = db

    def get_metrics(self, run_window: int = 20) -> list[dict]:
        sources = get_enabled_sources()
        source_names = [source.name for source in sources]
        if not source_names:
            return []

        # Aggregate event counts in a single SQL query instead of loading all Event rows.
        event_rows = (
            self._db.query(
                Event.source.label("source"),
                func.count(Event.id).label("total"),
                func.coalesce(
                    func.sum(case((Event.is_active.is_(True), 1), else_=0)), 0
                ).label("active"),
                func.coalesce(
                    func.sum(case((Event.date.is_(None), 1), else_=0)), 0
                ).label("missing_date"),
                func.coalesce(
                    func.sum(
                        case(
                            (or_(Event.location.is_(None), Event.location == ""), 1),
                            else_=0,
                        )
                    ),
                    0,
                ).label("missing_location"),
                func.coalesce(
                    func.sum(
                        case(
                            (
                                or_(
                                    Event.description.is_(None),
                                    Event.description == "",
                                ),
                                1,
                            ),
                            else_=0,
                        )
                    ),
                    0,
                ).label("missing_description"),
            )
            .filter(Event.source.in_(source_names))
            .group_by(Event.source)
            .all()
        )
        event_stats = {row.source: row for row in event_rows}

        # Fetch up to run_window recent logs per source in one window-function query.
        ranked_logs = (
            self._db.query(
                ScraperLog.id.label("log_id"),
                func.row_number()
                .over(
                    partition_by=ScraperLog.source,
                    order_by=(desc(ScraperLog.created_at), desc(ScraperLog.id)),
                )
                .label("rn"),
            )
            .filter(ScraperLog.source.in_(source_names))
            .subquery()
        )
        recent_logs = (
            self._db.query(ScraperLog)
            .join(ranked_logs, ScraperLog.id == ranked_logs.c.log_id)
            .filter(ranked_logs.c.rn <= run_window)
            .order_by(ScraperLog.source, desc(ScraperLog.created_at), desc(ScraperLog.id))
            .all()
        )
        logs_by_source: dict[str, list[ScraperLog]] = {}
        for log in recent_logs:
            logs_by_source.setdefault(str(log.source), []).append(log)

        return [
            asdict(
                self._build_metric(
                    source.key,
                    source.name,
                    event_stats.get(source.name),
                    logs_by_source.get(source.name, []),
                )
            )
            for source in sources
        ]

    @staticmethod
    def _build_metric(
        key: str,
        source_name: str,
        event_row,
        logs: list[ScraperLog],
    ) -> SourceQualityMetric:
        total = int(event_row.total) if event_row else 0
        active = int(event_row.active) if event_row else 0
        missing_date = int(event_row.missing_date) if event_row else 0
        missing_location = int(event_row.missing_location) if event_row else 0
        missing_description = int(event_row.missing_description) if event_row else 0

        field_total = total * 3
        completeness = (
            round(
                100
                * (field_total - missing_date - missing_location - missing_description)
                / field_total,
                1,
            )
            if field_total
            else 100.0
        )
        success_rate = (
            round(100 * sum(log.status == "success" for log in logs) / len(logs), 1)
            if logs
            else None
        )
        consecutive_failures = 0
        for log in logs:
            if log.status != "failed":
                break
            consecutive_failures += 1

        latest = logs[0] if logs else None
        return SourceQualityMetric(
            key=key,
            source=source_name,
            total_events=total,
            active_events=active,
            missing_date=missing_date,
            missing_location=missing_location,
            missing_description=missing_description,
            completeness_percent=completeness,
            success_rate_percent=success_rate,
            consecutive_failures=consecutive_failures,
            last_status=str(latest.status) if latest else None,
            last_error=(
                str(latest.error_message) if latest and latest.error_message else None
            ),
            last_run_at=(
                latest.created_at.isoformat() if latest and latest.created_at else None
            ),
        )
