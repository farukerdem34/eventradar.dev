"""add sources array to events

Revision ID: g1h2i3j4k5l6
Revises: f1a2b3c4d5e6
"""

from alembic import op
import sqlalchemy as sa

revision = "g1h2i3j4k5l6"
down_revision = "f1a2b3c4d5e6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Add sources column as JSON array with default empty array
    op.add_column(
        "events",
        sa.Column("sources", sa.JSON(), nullable=False, server_default="[]"),
    )
    # Backfill: set sources = [source] for existing rows
    op.execute("UPDATE events SET sources = jsonb_build_array(source)")


def downgrade() -> None:
    op.drop_column("events", "sources")