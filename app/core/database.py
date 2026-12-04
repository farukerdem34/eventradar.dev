from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from .config import normalize_database_url, settings

# Create database engine (pool_pre_ping keeps PaaS/Supabase pooler connections healthy)
engine = create_engine(
    normalize_database_url(settings.database_url),
    echo=settings.debug,
    pool_pre_ping=True,
)

# Create SessionLocal class
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


# Dependency to get database session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
