"""add privacy_records and users.ai_enabled

Revision ID: a7d2f4c8e1b3
Revises: e6a1c9d4b2f7
"""
from typing import Sequence, Union
import sqlalchemy as sa
from alembic import op

revision: str = "a7d2f4c8e1b3"
down_revision: Union[str, None] = "e6a1c9d4b2f7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "privacy_records",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("action", sa.String(12), nullable=False),
        sa.Column("version", sa.String(16), nullable=False),
        sa.Column("language", sa.String(2), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_privacy_records_user_id", "privacy_records", ["user_id"])
    op.add_column("users", sa.Column("ai_enabled", sa.Boolean(), nullable=False, server_default="false"))
    # Sign-up records used to hold the display name; it was never needed there.
    op.execute("UPDATE security_events SET detail = NULL WHERE kind = 'signup'")


def downgrade() -> None:
    op.drop_column("users", "ai_enabled")
    op.drop_table("privacy_records")
