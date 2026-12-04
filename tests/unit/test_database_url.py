from app.core.config import Settings, normalize_database_url


def test_normalize_database_url_converts_postgres_scheme():
    raw = "postgres://user:pass@db.example.supabase.co:5432/postgres?sslmode=require"
    assert (
        normalize_database_url(raw)
        == "postgresql://user:pass@db.example.supabase.co:5432/postgres?sslmode=require"
    )


def test_normalize_database_url_preserves_postgresql_and_sqlite():
    pg = "  postgresql://postgres.ref:pw@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require  "
    assert (
        normalize_database_url(pg)
        == "postgresql://postgres.ref:pw@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require"
    )
    sqlite = "sqlite:///./instance/events.db"
    assert normalize_database_url(sqlite) == sqlite


def test_settings_normalizes_database_url():
    s = Settings(
        database_url="postgres://user:pass@host:5432/db?sslmode=require",
        allow_insecure_defaults=True,
    )
    assert s.database_url == "postgresql://user:pass@host:5432/db?sslmode=require"
