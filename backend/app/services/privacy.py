"""Privacy notice, health consent, account removal and retention (KVKK).

The texts themselves live in frontend/src/lib/legal; the versions below must match
frontend/src/lib/legal/meta.ts (tests/test_privacy.py checks it).
"""
import logging
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.models.activity import UserActivity
from app.models.calendar_import import CalendarImport, CalendarImportItem
from app.models.chat import ChatMessage, Conversation
from app.models.habits import Habit, HabitEntry
from app.models.planning import DailyTask, LifeArea, MonthlyFocus, PlanningNote, WeeklyPriority, YearlyGoal
from app.models.privacy import PrivacyRecord
from app.models.security import SecurityEvent
from app.models.tracking import BookEntry, HealthEntry, MoodEntry, WeeklyAIReview
from app.models.user import User
from app.services.security_log import RETENTION_DAYS

log = logging.getLogger(__name__)

NOTICE_VERSION = "1.0"
CONSENT_VERSION = "1.0"

TRASH_DAYS = 30       # deleted items stay this long, then go for good
UNVERIFIED_DAYS = 30  # accounts whose e-mail was never confirmed

# Until this day the weekly AI review used the week's average mood and energy.
REVIEWS_WITH_MOOD_UNTIL = date(2026, 12, 18)

AVATAR_DIR = Path(__file__).resolve().parent.parent.parent / "uploads" / "avatars"

# Children before parents, so foreign keys never block a delete.
USER_TABLES = [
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
    ("privacy_records", PrivacyRecord),
]


# ── Notice and consent ────────────────────────────────────────────────────────

def add_record(db: Session, user_id: uuid.UUID, kind: str, action: str, version: str, language: str) -> None:
    db.add(PrivacyRecord(user_id=user_id, kind=kind, action=action, version=version, language=language))


def notice_seen(db: Session, user_id: uuid.UUID) -> bool:
    return db.query(PrivacyRecord.id).filter(
        PrivacyRecord.user_id == user_id, PrivacyRecord.kind == "notice_ack", PrivacyRecord.version == NOTICE_VERSION,
    ).first() is not None


def has_health_consent(db: Session, user_id: uuid.UUID) -> bool:
    """The latest word counts, and only for the current consent text."""
    last = db.query(PrivacyRecord).filter(
        PrivacyRecord.user_id == user_id, PrivacyRecord.kind == "health_consent",
    ).order_by(PrivacyRecord.created_at.desc()).first()
    return bool(last and last.action == "given" and last.version == CONSENT_VERSION)


def has_health_data(db: Session, user_id: uuid.UUID) -> bool:
    return any(db.query(m.id).filter(m.user_id == user_id).first() for m in (MoodEntry, HealthEntry))


def delete_health_data(db: Session, user_id: uuid.UUID) -> None:
    for model in (MoodEntry, HealthEntry):
        db.execute(delete(model).where(model.user_id == user_id))
    db.execute(delete(UserActivity).where(UserActivity.user_id == user_id, UserActivity.feature.in_(("mood", "health"))))
    db.execute(delete(WeeklyAIReview).where(
        WeeklyAIReview.user_id == user_id,
        WeeklyAIReview.created_at < datetime.combine(REVIEWS_WITH_MOOD_UNTIL, datetime.min.time(), timezone.utc),
    ))


# ── Account removal ───────────────────────────────────────────────────────────

def purge_account(db: Session, user: User) -> None:
    """Delete the account with everything in it. Security records stay for their 90 days, without the person."""
    uid, email = user.id, (user.email or "").lower()
    for _, model in USER_TABLES:
        db.execute(delete(model).where(model.user_id == uid))
    db.execute(delete(UserActivity).where(UserActivity.user_id == uid))
    db.execute(
        update(SecurityEvent)
        .where(or_(SecurityEvent.user_id == uid, func.lower(SecurityEvent.email) == email))
        .values(user_id=None, email=None, detail=None)
        .execution_options(synchronize_session=False)
    )
    db.execute(delete(User).where(User.id == uid))
    db.commit()
    for f in AVATAR_DIR.glob(f"{uid}-*"):
        f.unlink(missing_ok=True)


# ── Daily clean-up ────────────────────────────────────────────────────────────

def _empty_trash(db: Session, cutoff: datetime) -> int:
    def old(model):
        return select(model.id).where(model.is_deleted == True, model.updated_at < cutoff)  # noqa: E712

    def unlink(child, column, parent):
        # Keeps updated_at: this is not an edit by the user.
        db.execute(update(child).where(getattr(child, column).in_(old(parent)))
                   .values({column: None, "updated_at": child.updated_at})
                   .execution_options(synchronize_session=False))

    db.execute(delete(ChatMessage).where(ChatMessage.conversation_id.in_(old(Conversation))))
    db.execute(delete(HabitEntry).where(HabitEntry.habit_id.in_(old(Habit))))
    db.execute(delete(CalendarImportItem).where(CalendarImportItem.task_id.in_(old(DailyTask))))
    unlink(DailyTask, "weekly_priority_id", WeeklyPriority)
    unlink(WeeklyPriority, "monthly_focus_id", MonthlyFocus)
    unlink(MonthlyFocus, "yearly_goal_id", YearlyGoal)
    unlink(YearlyGoal, "life_area_id", LifeArea)
    n = 0
    for _, model in USER_TABLES:
        if model not in (CalendarImport, CalendarImportItem, PrivacyRecord):
            n += db.execute(delete(model).where(model.is_deleted == True, model.updated_at < cutoff)  # noqa: E712
                            .execution_options(synchronize_session=False)).rowcount
    return n


def daily_cleanup(db: Session) -> dict[str, int]:
    """Everything the privacy notice promises to remove after a while."""
    now = datetime.now(timezone.utc)
    done = {"security_events": db.execute(
        delete(SecurityEvent).where(SecurityEvent.created_at < now - timedelta(days=RETENTION_DAYS))).rowcount}
    done["deleted_items"] = _empty_trash(db, now - timedelta(days=TRASH_DAYS))
    db.commit()
    # An unconfirmed account with tasks in it may belong to somebody: it is left alone.
    stale = db.query(User).filter(
        User.email_verified == False, User.created_at < now - timedelta(days=UNVERIFIED_DAYS),  # noqa: E712
        ~select(DailyTask.id).where(DailyTask.user_id == User.id).exists(),
    ).all()
    for user in stale:
        purge_account(db, user)
    done["unverified_accounts"] = len(stale)
    return done
