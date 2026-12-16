"""Account self-service: download all of your data, or delete the account (KVKK/GDPR)."""
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import inspect as sa_inspect
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user_id
from app.models.activity import UserActivity
from app.models.calendar_import import CalendarImport, CalendarImportItem
from app.models.chat import ChatMessage, Conversation
from app.models.habits import Habit, HabitEntry
from app.models.planning import DailyTask, LifeArea, MonthlyFocus, PlanningNote, WeeklyPriority, YearlyGoal
from app.models.security import SecurityEvent
from app.models.tracking import BookEntry, HealthEntry, MoodEntry, WeeklyAIReview
from app.models.user import User
from app.routers.auth import clear_auth_cookies
from app.services import security_log

router = APIRouter(prefix="/account", tags=["account"])

# Children before parents, so foreign keys never block a delete.
_USER_TABLES = [
    ("chat_messages", ChatMessage),
    ("conversations", Conversation),
    ("habit_entries", HabitEntry),
    ("habits", Habit),
    ("calendar_import_items", CalendarImportItem),
    ("calendar_imports", CalendarImport),
    ("daily_tasks", DailyTask),
    ("weekly_priorities", WeeklyPriority),
    ("monthly_focuses", MonthlyFocus),
    ("yearly_goals", YearlyGoal),
    ("life_areas", LifeArea),
    ("planning_notes", PlanningNote),
    ("mood_entries", MoodEntry),
    ("health_entries", HealthEntry),
    ("book_entries", BookEntry),
    ("weekly_ai_reviews", WeeklyAIReview),
]

_AVATAR_DIR = Path(__file__).resolve().parent.parent.parent / "uploads" / "avatars"


def _row(obj) -> dict:
    out = {}
    for col in sa_inspect(obj).mapper.column_attrs:
        if col.key in ("user_id", "is_deleted"):
            continue
        v = getattr(obj, col.key)
        out[col.key] = v.isoformat() if hasattr(v, "isoformat") else (str(v) if isinstance(v, uuid.UUID) else v)
    return out


@router.get("/export")
def export_data(db: Session = Depends(get_db), user_id: uuid.UUID = Depends(get_current_user_id)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(401, "User not found")
    data = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "profile": {
            "email": user.email,
            "display_name": user.display_name,
            "provider": user.provider,
            "created_at": user.created_at.isoformat() if user.created_at else None,
        },
    }
    for name, model in reversed(_USER_TABLES):
        q = db.query(model).filter(model.user_id == user_id)
        if hasattr(model, "is_deleted"):
            q = q.filter(model.is_deleted == False)  # noqa: E712
        data[name] = [_row(o) for o in q.all()]
    stamp = datetime.now().strftime("%Y-%m-%d")
    return JSONResponse(
        data,
        headers={"Content-Disposition": f'attachment; filename="lifeplanner-{stamp}.json"'},
    )


class DeleteAccountRequest(BaseModel):
    confirm_email: str


@router.post("/delete")
def delete_account(
    body: DeleteAccountRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(401, "User not found")
    if body.confirm_email.strip().lower() != (user.email or "").lower():
        raise HTTPException(400, "Email does not match")

    email = user.email
    for _, model in _USER_TABLES:
        db.query(model).filter(model.user_id == user_id).delete(synchronize_session=False)
    db.query(UserActivity).filter(UserActivity.user_id == user_id).delete(synchronize_session=False)
    # Keep the security audit trail, but detach it from the deleted account.
    db.query(SecurityEvent).filter(SecurityEvent.user_id == user_id).update({SecurityEvent.user_id: None}, synchronize_session=False)
    db.delete(user)
    db.commit()

    for f in _AVATAR_DIR.glob(f"{user_id}-*"):
        try:
            f.unlink()
        except OSError:
            pass
    security_log.record(request, "account_deleted", status=200, email=email)
    clear_auth_cookies(response)
    return {"message": "Account deleted"}
