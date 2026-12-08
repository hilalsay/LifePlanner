import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import BigInteger, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import Base


class SecurityEvent(Base):
    """Suspicious or security-relevant requests, for the admin Security tab.

    Stores request metadata only (IP, path, status, user agent, the email typed
    into login/sign-up). Never request bodies or passwords. Kept for 90 days.
    """
    __tablename__ = "security_events"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    kind: Mapped[str] = mapped_column(String(32), index=True)
    severity: Mapped[str] = mapped_column(String(8))  # info | warn | high
    ip: Mapped[str] = mapped_column(String(64), index=True)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    method: Mapped[str] = mapped_column(String(8))
    path: Mapped[str] = mapped_column(String(300))
    status: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    user_agent: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    detail: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
