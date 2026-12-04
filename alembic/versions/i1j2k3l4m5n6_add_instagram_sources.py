"""add instagram accounts, candidates, event verification fields

Revision ID: i1j2k3l4m5n6
Revises: h1i2j3k4l5m6
"""

import sqlalchemy as sa
from alembic import op

revision = "i1j2k3l4m5n6"
down_revision = "h1i2j3k4l5m6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "instagram_accounts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("handle", sa.String(64), nullable=False, unique=True),
        sa.Column("university", sa.String(200)),
        sa.Column("city", sa.String(64)),
        sa.Column("status", sa.String(16), nullable=False, server_default="candidate"),
        sa.Column("discovered_via", sa.String(64)),
        sa.Column("last_scraped_at", sa.DateTime()),
        sa.Column("last_post_shortcode", sa.String(32)),
        sa.Column("fail_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_instagram_accounts_handle", "instagram_accounts", ["handle"])
    op.create_index("ix_instagram_accounts_status", "instagram_accounts", ["status"])
    op.create_table(
        "instagram_candidates",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "account_id",
            sa.Integer(),
            sa.ForeignKey("instagram_accounts.id", ondelete="CASCADE"),
        ),
        sa.Column("post_url", sa.String(500), nullable=False, unique=True),
        sa.Column("raw_caption", sa.Text()),
        sa.Column("ocr_text", sa.Text()),
        sa.Column("extracted_json", sa.Text()),
        sa.Column("confidence", sa.Float()),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_instagram_candidates_status", "instagram_candidates", ["status"])
    with op.batch_alter_table("events") as batch:
        batch.add_column(
            sa.Column("is_verified", sa.Boolean(), nullable=False, server_default=sa.true())
        )
        batch.add_column(sa.Column("confidence", sa.Float(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("events") as batch:
        batch.drop_column("confidence")
        batch.drop_column("is_verified")
    op.drop_table("instagram_candidates")
    op.drop_table("instagram_accounts")
