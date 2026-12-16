"""add calendar_imports and calendar_import_items

Revision ID: e6a1c9d4b2f7
Revises: d5e9f3a1b7c2
"""
from typing import Sequence, Union
import sqlalchemy as sa
from alembic import op

revision: str = "e6a1c9d4b2f7"
down_revision: Union[str, None] = "d5e9f3a1b7c2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _base() -> list[sa.Column]:
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("is_deleted", sa.Boolean(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table("calendar_imports", *_base())
    op.create_index("ix_calendar_imports_user_id", "calendar_imports", ["user_id"])
    op.create_table(
        "calendar_import_items",
        *_base(),
        sa.Column("import_id", sa.Uuid(), sa.ForeignKey("calendar_imports.id"), nullable=True),
        sa.Column("task_id", sa.Uuid(), sa.ForeignKey("daily_tasks.id"), nullable=False),
        sa.Column("event_key", sa.String(64), nullable=False),
        sa.UniqueConstraint("user_id", "event_key", name="uq_calendar_import_items_user_event"),
    )
    op.create_index("ix_calendar_import_items_import_id", "calendar_import_items", ["import_id"])


def downgrade() -> None:
    op.drop_table("calendar_import_items")
    op.drop_table("calendar_imports")
