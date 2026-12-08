"""add email_verified to users

Existing accounts are marked verified, except the ones created during the
Nov 11, 2026 probe (scripted sign-ups, several squatting other people's
addresses). Those stay unverified and can no longer sign in or refresh.

Revision ID: c4d8e1f2a9b6
Revises: b7e2c9a4d1f8
"""
from typing import Sequence, Union
import sqlalchemy as sa
from alembic import op

revision: str = "c4d8e1f2a9b6"
down_revision: Union[str, None] = "b7e2c9a4d1f8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("email_verified", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.execute(
        "UPDATE users SET email_verified = true "
        "WHERE provider <> 'email' "
        "OR NOT (created_at >= '2026-11-11 00:00+00' AND created_at < '2026-11-12 00:00+00')"
    )


def downgrade() -> None:
    op.drop_column("users", "email_verified")
