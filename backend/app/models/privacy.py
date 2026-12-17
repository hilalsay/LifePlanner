import uuid
from datetime import datetime, timezone
from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import Base


class PrivacyRecord(Base):
    """What a user was told and agreed to. Rows are only added, never changed; they go with the account."""
    __tablename__ = "privacy_records"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(index=True)
    kind: Mapped[str] = mapped_column(String(20))      # notice_ack | health_consent
    action: Mapped[str] = mapped_column(String(12))    # given | withdrawn
    version: Mapped[str] = mapped_column(String(16))   # of the text that was shown
    language: Mapped[str] = mapped_column(String(2))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
