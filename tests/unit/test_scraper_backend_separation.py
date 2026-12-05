import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_backend_import_does_not_pull_scraper_modules():
    code = (
        "import os, sys; "
        "os.environ['ALLOW_INSECURE_DEFAULTS'] = 'true'; "
        "import app.main; "
        "forbidden = [m for m in sys.modules if m.startswith(('app.scrapers', 'bs4', 'dateparser', 'selenium', 'undetected_chromedriver', 'webdriver_manager')) or m in ('app.services.scrape_run', 'app.services.event_ingestion', 'app.services.date_extractor')]; "
        "assert not forbidden, f'Backend imported scraper modules: {forbidden}'"
    )
    proc = subprocess.run(
        [sys.executable, "-c", code],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr or proc.stdout


def test_scraper_import_does_not_pull_web_modules():
    code = (
        "import sys; "
        "import scripts.run_daily_scrape; "
        "forbidden = [m for m in sys.modules if m.startswith(('fastapi', 'uvicorn', 'gunicorn', 'jwt', 'passlib', 'markdown', 'alembic'))]; "
        "assert not forbidden, f'Scraper imported web modules: {forbidden}'"
    )
    proc = subprocess.run(
        [sys.executable, "-c", code],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr or proc.stdout


def test_dockerfile_scraper_has_no_backend_residue():
    content = (ROOT / "Dockerfile.scraper").read_text()
    assert "uvicorn" not in content
    assert "EXPOSE 8000" not in content
    assert "alembic" not in content
    assert "requirements-scraper.txt" in content
    assert 'CMD ["python", "scripts/run_daily_scrape.py"]' in content


def test_dockerfile_scraper_dockerignore_allows_scraper_files():
    ignore_lines = set((ROOT / "Dockerfile.scraper.dockerignore").read_text().splitlines())
    assert "scripts" not in ignore_lines
    assert "app/scrapers" not in ignore_lines
    assert "alembic" in ignore_lines


def _parse_req_names(path: Path) -> set[str]:
    names = set()
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        pkg = line.split(">=")[0].split("==")[0].split("<")[0].split("[")[0].strip()
        names.add(pkg)
    return names


def test_requirements_files_separated():
    web_reqs = _parse_req_names(ROOT / "requirements-web.txt")
    for pkg in ("beautifulsoup4", "dateparser", "selenium", "webdriver-manager", "undetected-chromedriver"):
        assert pkg not in web_reqs

    scraper_reqs = _parse_req_names(ROOT / "requirements-scraper.txt")
    for pkg in ("fastapi", "uvicorn", "gunicorn", "PyJWT", "passlib", "alembic", "Markdown"):
        assert pkg not in scraper_reqs
