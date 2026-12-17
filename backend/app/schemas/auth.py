import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class UserUpdate(BaseModel):
    display_name: Optional[str] = Field(None, max_length=100)
    avatar_url: Optional[str] = Field(None, max_length=500)


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    display_name: Optional[str]
    avatar_url: Optional[str]
    provider: str
    is_admin: bool = False
    created_at: datetime
    # Privacy state, see services/privacy.py
    notice_seen: bool
    health_consent: bool
    has_health_data: bool
    ai_enabled: bool
    ai_available: bool
