from sqlalchemy import Column, Float, ForeignKey, Integer, String, Text, DateTime
from sqlalchemy.sql import func

from ..core.database import Base

ACCOUNT_STATUSES = ("candidate", "active", "blocked")
CANDIDATE_STATUSES = ("pending", "approved", "rejected")


class InstagramAccount(Base):
    __tablename__ = "instagram_accounts"

    id = Column(Integer, primary_key=True, index=True)
    handle = Column(String(64), unique=True, nullable=False, index=True)
    university = Column(String(200))
    city = Column(String(64))
    status = Column(String(16), nullable=False, default="candidate", index=True)
    discovered_via = Column(String(64))
    last_scraped_at = Column(DateTime)
    last_post_shortcode = Column(String(32))
    fail_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, default=func.now(), nullable=False)


class InstagramCandidate(Base):
    """Low-confidence extraction waiting for admin review."""

    __tablename__ = "instagram_candidates"

    id = Column(Integer, primary_key=True, index=True)
    account_id = Column(Integer, ForeignKey("instagram_accounts.id", ondelete="CASCADE"))
    post_url = Column(String(500), unique=True, nullable=False)
    raw_caption = Column(Text)
    ocr_text = Column(Text)
    extracted_json = Column(Text)
    confidence = Column(Float)
    status = Column(String(16), nullable=False, default="pending", index=True)
    created_at = Column(DateTime, default=func.now(), nullable=False)
