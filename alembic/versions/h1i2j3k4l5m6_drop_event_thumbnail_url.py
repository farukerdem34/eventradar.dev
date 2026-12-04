"""drop thumbnail_url from events

Revision ID: h1i2j3k4l5m6
Revises: g1h2i3j4k5l6, d6e7f8a9b0c1
Create Date: 2026-12-04 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "h1i2j3k4l5m6"
down_revision = ("g1h2i3j4k5l6", "d6e7f8a9b0c1")
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_column("events", "thumbnail_url")


def downgrade() -> None:
    op.add_column(
        "events", sa.Column("thumbnail_url", sa.String(length=500), nullable=True)
    )
