import importlib.util
import threading
from typing import List

import requests
from fastapi import HTTPException
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from ..core.config import settings
from ..models.scraper_log import ScraperLog
from ..schemas.scraper_log import ScraperLogCreate
from .source_catalog import get_source


class ScraperService:
    # Tracks source keys (lowercased) with a scrape currently in flight, shared
    # across all instances/threads in this process, guarded by _lock.
    _running_sources: set = set()
    _lock = threading.Lock()

    def __init__(self, db: Session):
        self.db = db

    def create_log(self, log_data: ScraperLogCreate) -> ScraperLog:
        db_log = ScraperLog(**log_data.model_dump())
        self.db.add(db_log)
        self.db.commit()
        self.db.refresh(db_log)
        return db_log

    def get_logs(self, limit: int = 50) -> List[ScraperLog]:
        return (
            self.db.query(ScraperLog)
            .order_by(desc(ScraperLog.created_at))
            .limit(limit)
            .all()
        )

    def get_latest_status(self) -> List[ScraperLog]:
        ranked = (
            self.db.query(
                ScraperLog.id.label("log_id"),
                func.row_number()
                .over(
                    partition_by=ScraperLog.source,
                    order_by=(desc(ScraperLog.created_at), desc(ScraperLog.id)),
                )
                .label("rn"),
            )
            .subquery()
        )
        return (
            self.db.query(ScraperLog)
            .join(ranked, ScraperLog.id == ranked.c.log_id)
            .filter(ranked.c.rn == 1)
            .all()
        )

    def trigger_scraper(self, source: str):
        """Triggers a scraper run via GitHub Actions (remote) or local thread.

        In Chrome-free web containers (such as Render), local scraping is
        unavailable; when GITHUB_ACTIONS_TOKEN is configured, this dispatches
        the GitHub Actions workflow instead of spawning a thread that would fail
        with ModuleNotFoundError.
        """
        definition = None if source.casefold() == "all" else get_source(source)
        key = definition.key if definition else source.casefold()
        target = definition.key if definition else source

        mode = settings.scraper_execution_mode.lower()
        if mode == "disabled":
            raise HTTPException(
                status_code=503,
                detail="Scraper execution is disabled on this service.",
            )

        use_github = mode == "github_actions" or (
            mode == "auto" and bool(settings.github_actions_token)
        )
        if use_github:
            return self._trigger_github_actions(target)

        has_local_selenium = importlib.util.find_spec("selenium") is not None
        if mode == "local" or (mode == "auto" and has_local_selenium):
            return self._trigger_local_thread(source, key, target)

        raise HTTPException(
            status_code=503,
            detail=(
                "Scraper runs outside the web container. "
                "Set GITHUB_ACTIONS_TOKEN to dispatch the GitHub Actions scraper."
            ),
        )

    def _trigger_github_actions(self, target: str) -> dict:
        if not settings.github_actions_token:
            raise HTTPException(
                status_code=503,
                detail="GITHUB_ACTIONS_TOKEN is not configured.",
            )
        url = (
            f"https://api.github.com/repos/{settings.github_repo}"
            f"/actions/workflows/{settings.github_scrape_workflow}/dispatches"
        )
        try:
            resp = requests.post(
                url,
                headers={
                    "Authorization": f"Bearer {settings.github_actions_token}",
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
                json={
                    "ref": settings.github_scrape_ref,
                    "inputs": {"source": target},
                },
                timeout=10,
            )
        except requests.RequestException as exc:
            raise HTTPException(
                status_code=502,
                detail=f"GitHub Actions dispatch failed: {exc}",
            ) from exc

        if resp.status_code not in (200, 201, 204):
            raise HTTPException(
                status_code=502,
                detail=f"GitHub Actions returned {resp.status_code}: {resp.text[:200]}",
            )
        return {
            "message": f"Scraper {target} triggered via GitHub Actions",
            "already_running": False,
            "mode": "github_actions",
        }

    def _trigger_local_thread(self, source: str, key: str, target: str) -> dict:
        with ScraperService._lock:
            if key in ScraperService._running_sources or (
                "all" in ScraperService._running_sources
            ):
                return {
                    "message": f"{source} için bir tarama zaten çalışıyor, lütfen bekleyin.",
                    "already_running": True,
                }
            if key == "all" and ScraperService._running_sources:
                return {
                    "message": "Başka bir tarama zaten çalışıyor, lütfen bekleyin.",
                    "already_running": True,
                }
            ScraperService._running_sources.add(key)

        thread = threading.Thread(target=self._run_scraper_task, args=(target,))
        thread.start()
        return {
            "message": f"Scraper {source} triggered locally",
            "already_running": False,
        }

    def _run_scraper_task(self, source: str):
        definition = None if source.casefold() == "all" else get_source(source)
        key = definition.key if definition else source.casefold()
        try:
            from .scrape_run import build_scrape_run_coordinator

            coordinator = build_scrape_run_coordinator()
            if key == "all":
                coordinator.run_all()
            elif definition and definition.enabled:
                coordinator.run(definition)
        finally:
            with ScraperService._lock:
                ScraperService._running_sources.discard(key)
