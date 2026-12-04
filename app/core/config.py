from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List, Union


def normalize_database_url(url: str) -> str:
    """Normalize PaaS database URLs for SQLAlchemy 2.0 compatibility.

    Converts legacy ``postgres://`` schemes to ``postgresql://`` while
    preserving query parameters such as ``sslmode=require`` for Supabase.
    """
    cleaned = url.strip()
    if cleaned.startswith("postgres://"):
        return "postgresql://" + cleaned[len("postgres://") :]
    return cleaned


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database
    database_url: str = "sqlite:///./instance/events.db"

    # Security
    secret_key: str = ""
    admin_username: str = ""
    admin_password: str = ""

    # CORS - allow override via env CORS_ORIGINS, append production domain automatically if present
    cors_origins: Union[str, List[str]] = "http://localhost:3000,http://localhost:5173"

    # App
    app_name: str = "TechEventRadar API"
    debug: bool = False

    # Email (SMTP)
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_pass: str = ""
    smtp_from: str = "noreply@eventradar.dev"
    # Where public suggestion/complaint submissions are mailed (empty = no mail)
    feedback_notify_email: str = ""

    # Telegram
    telegram_bot_token: str = ""

    # Remote scraper dispatch (GitHub Actions workflow_dispatch)
    scraper_execution_mode: str = "auto"  # auto | github_actions | local | disabled
    github_actions_token: str = ""
    github_repo: str = "farukerdem34/eventradar.dev"
    github_scrape_workflow: str = "daily_scrape.yml"
    github_scrape_ref: str = "main"

    # Security bypass (dev/testing only)
    allow_insecure_defaults: bool = False

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.database_url = normalize_database_url(self.database_url)
        # Parse CORS origins if it's a string
        if isinstance(self.cors_origins, str):
            self.cors_origins = [
                origin.strip() for origin in self.cors_origins.split(",")
            ]
        # Auto-add eventradar.dev if running behind that domain
        if "eventradar.dev" not in "".join(self.cors_origins):
            self.cors_origins.extend(
                ["https://eventradar.dev", "https://www.eventradar.dev"]
            )

    def validate_web_security(self) -> None:
        """Enforce web/admin auth secrets only when the HTTP API starts."""
        if self.allow_insecure_defaults:
            return
        if not self.secret_key or len(self.secret_key) < 32:
            raise ValueError(
                "SECRET_KEY is required and must be at least 32 characters."
            )
        if not self.admin_username:
            raise ValueError("ADMIN_USERNAME is required.")
        if not self.admin_password:
            raise ValueError("ADMIN_PASSWORD is required.")


settings = Settings()
