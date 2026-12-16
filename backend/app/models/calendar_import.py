import uuid
from typing import Optional
from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import BaseModel


class CalendarImport(BaseModel):
    """One import from a calendar file. The file itself never reaches the server."""
    __tablename__ = "calendar_imports"

    user_id: Mapped[uuid.UUID] = mapped_column(index=True)


class CalendarImportItem(BaseModel):
    """Remembers which calendar event became which task, so the same file never adds it twice.

    `event_key` is a SHA-256 of the event's UID (and, for a repeating event, the date of the repeat);
    UIDs can hold e-mail addresses, so they are not kept. `import_id` is empty once its import was
    undone but the (completed) task stayed.
    """
    __tablename__ = "calendar_import_items"
    __table_args__ = (UniqueConstraint("user_id", "event_key", name="uq_calendar_import_items_user_event"),)

    user_id: Mapped[uuid.UUID] = mapped_column()
    import_id: Mapped[Optional[uuid.UUID]] = mapped_column(ForeignKey("calendar_imports.id"), nullable=True, index=True)
    task_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("daily_tasks.id"))
    event_key: Mapped[str] = mapped_column(String(64))
