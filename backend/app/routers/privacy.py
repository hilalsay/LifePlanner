"""Privacy notice, explicit consent for health data, and the AI switch."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.routers.auth import user_out
from app.schemas.auth import UserOut
from app.services import privacy

router = APIRouter(prefix="/privacy", tags=["privacy"])


class Shown(BaseModel):
    """Which text the user had on screen."""
    version: str
    language: Literal["en", "tr"]


@router.post("/notice", response_model=UserOut)
def acknowledge_notice(body: Shown, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.version != privacy.NOTICE_VERSION:
        raise HTTPException(409, "outdated_text")
    if not privacy.notice_seen(db, user.id):
        privacy.add_record(db, user.id, "notice_ack", "given", body.version, body.language)
        db.commit()
    return user_out(db, user)


class HealthConsent(Shown):
    agreed: Literal[True]


@router.post("/health-consent", response_model=UserOut)
def give_health_consent(body: HealthConsent, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.version != privacy.CONSENT_VERSION:
        raise HTTPException(409, "outdated_text")
    if not privacy.has_health_consent(db, user.id):
        privacy.add_record(db, user.id, "health_consent", "given", body.version, body.language)
        db.commit()
    return user_out(db, user)


class Language(BaseModel):
    language: Literal["en", "tr"]


@router.post("/health-consent/withdraw", response_model=UserOut)
def withdraw_health_consent(body: Language, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Stops the processing and deletes the records. Also for somebody who never consented but has old records."""
    if privacy.has_health_consent(db, user.id):
        privacy.add_record(db, user.id, "health_consent", "withdrawn", privacy.CONSENT_VERSION, body.language)
    privacy.delete_health_data(db, user.id)
    db.commit()
    return user_out(db, user)


class AiSetting(BaseModel):
    enabled: bool


@router.put("/ai", response_model=UserOut)
def set_ai(body: AiSetting, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.ai_enabled = body.enabled
    db.commit()
    return user_out(db, user)
