from urllib.parse import quote, unquote

from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List, Union


def normalize_database_url(url: str) -> str:
    """Normalize PaaS database URLs for SQLAlchemy 2.0 compatibility.

    - Strips surrounding whitespace and accidental quotes.
    - Converts legacy ``postgres://`` schemes to ``postgresql://``.
    - Percent-encodes special characters in the password (e.g. ``@``, ``#``, ``/``)
      idempotently so SQLAlchemy ``make_url`` never misparses the host/port.
    """
    cleaned = url.strip().strip("\"'")
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql://" + cleaned[len("postgres://") :]

    if "://" in cleaned and not cleaned.startswith("sqlite:"):
        scheme, rest = cleaned.split("://", 1)
        if "@" in rest:
            auth, host_part = rest.rsplit("@", 1)
            if ":" in auth:
                user, password = auth.split(":", 1)
                if any(c in password for c in "@#/?:[] "):
                    encoded_pw = quote(unquote(password), safe="")
                    cleaned = f"{scheme}://{user}:{encoded_pw}@{host_part}"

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

    # OpenAI-compatible Instruct LLM (Instagram event extraction). Any compatible endpoint works.
    llm_base_url: str = ""  # e.g. http://localhost:11434/v1 or https://openrouter.ai/api/v1
    llm_api_key: str = ""  # may be empty for local servers
    llm_model: str = ""  # e.g. qwen2.5:7b-instruct
    llm_timeout: float = 60.0
    llm_max_retries: int = 1
    llm_max_tokens: int = 512
    llm_supports_json_mode: bool = False  # safe default for open-weight instruct servers
    llm_supports_vision: bool = False

    # Instagram source
    instagram_min_confidence: float = 0.75  # >= auto-publish (unverified), < admin queue
    instagram_request_delay: float = 4.0  # seconds between profile requests (+jitter)
    instagram_max_accounts_per_run: int = 150

    # Security bypass (dev/testing only)
    allow_insecure_defaults: bool = False

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.database_url = normalize_database_url(self.database_url)
        if not self.database_url:
            raise ValueError(
                "DATABASE_URL is empty. Check your environment variables or GitHub Repository Secrets."
            )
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
