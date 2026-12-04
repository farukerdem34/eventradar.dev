import os

os.environ.setdefault("ALLOW_INSECURE_DEFAULTS", "true")
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-at-least-32-chars")
os.environ.setdefault("ADMIN_USERNAME", "testadmin")
os.environ.setdefault("ADMIN_PASSWORD", "testpassword")

from unittest.mock import patch
import pytest
from app.services.scraper_service import ScraperService


@pytest.fixture(autouse=True)
def _clear_running_sources():
    ScraperService._running_sources.clear()
    yield
    ScraperService._running_sources.clear()


def test_trigger_scraper_refuses_when_source_already_running(test_db):
    service = ScraperService(test_db)
    ScraperService._running_sources.add("youthall")

    with patch.object(ScraperService, "_run_scraper_task") as mock_run:
        result = service.trigger_scraper("Youthall")

    mock_run.assert_not_called()
    assert result["already_running"] is True


def test_trigger_scraper_refuses_when_all_is_running(test_db):
    service = ScraperService(test_db)
    ScraperService._running_sources.add("all")

    with patch.object(ScraperService, "_run_scraper_task") as mock_run:
        result = service.trigger_scraper("Kodluyoruz")

    mock_run.assert_not_called()
    assert result["already_running"] is True


def test_trigger_scraper_starts_when_nothing_running(test_db):
    service = ScraperService(test_db)

    with patch("threading.Thread") as mock_thread_cls:
        mock_thread = mock_thread_cls.return_value
        result = service.trigger_scraper("Youthall")

    mock_thread.start.assert_called_once()
    assert result["already_running"] is False
    assert "youthall" in ScraperService._running_sources


def test_trigger_scraper_dispatches_github_actions_when_token_configured(test_db):
    from unittest.mock import MagicMock

    service = ScraperService(test_db)
    mock_resp = MagicMock(status_code=204)

    with (
        patch("app.services.scraper_service.settings") as mock_settings,
        patch("app.services.scraper_service.requests.post", return_value=mock_resp) as mock_post,
    ):
        mock_settings.scraper_execution_mode = "auto"
        mock_settings.github_actions_token = "ghp_testtoken"
        mock_settings.github_repo = "farukerdem34/eventradar.dev"
        mock_settings.github_scrape_workflow = "daily_scrape.yml"
        mock_settings.github_scrape_ref = "main"

        result = service.trigger_scraper("Youthall")

    mock_post.assert_called_once()
    assert result["mode"] == "github_actions"
    assert result["already_running"] is False


def test_trigger_scraper_returns_503_when_no_selenium_and_no_github_token(test_db):
    from fastapi import HTTPException

    service = ScraperService(test_db)

    with (
        patch("app.services.scraper_service.settings") as mock_settings,
        patch("app.services.scraper_service.importlib.util.find_spec", return_value=None),
    ):
        mock_settings.scraper_execution_mode = "auto"
        mock_settings.github_actions_token = ""

        with pytest.raises(HTTPException) as exc_info:
            service.trigger_scraper("Youthall")

    assert exc_info.value.status_code == 503
