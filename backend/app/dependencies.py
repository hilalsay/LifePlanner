import uuid
from typing import Optional
from fastapi import Cookie, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User
from app.services import ai_service, privacy
from app.services.auth_service import decode_access_token


def get_current_user(
    access_token: Optional[str] = Cookie(None),
    db: Session = Depends(get_db),
) -> User:
    if not access_token:
        raise HTTPException(401, "Not authenticated")
    user_id = decode_access_token(access_token)
    if not user_id:
        raise HTTPException(401, "Invalid or expired token")
    # A token outlives its account by up to 15 minutes, so look the account up.
    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "User not found")
    return user


def get_current_user_id(user: User = Depends(get_current_user)) -> uuid.UUID:
    return user.id


def require_health_consent(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> uuid.UUID:
    """Mood and health records are only touched with the user's explicit consent."""
    if not privacy.has_health_consent(db, user.id):
        raise HTTPException(403, "health_consent_required")
    return user.id


def require_ai(user: User = Depends(get_current_user)) -> uuid.UUID:
    """Nothing goes to an AI model unless the user switched the AI features on."""
    if not user.ai_enabled:
        raise HTTPException(403, "ai_disabled")
    if not ai_service.available():
        raise HTTPException(503, "ai_unavailable")
    return user.id
