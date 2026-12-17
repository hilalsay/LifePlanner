import uuid
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, Field

from app.config import settings
from app.database import get_db, SessionLocal
from app.dependencies import get_current_user, get_current_user_id, require_ai
from app.models.planning import DailyTask, WeeklyPriority, MonthlyFocus, PlanningNote
from app.models.habits import Habit, HabitEntry
from app.models.tracking import WeeklyAIReview
from app.models.chat import Conversation, ChatMessage
from app.models.user import User
from app.schemas.tracking import WeeklyAIReviewOut
from app.schemas.chat import (
    ConversationOut,
    ConversationDetailOut,
    ChatRequest,
    ChatResponse,
)
from app.services.ai_service import (
    available,
    generate_motivational_message,
    generate_weekly_review,
    stream_weekly_review,
    clean_review_text,
    parse_natural_language_task,
    chat_with_assistant,
)
from app.services.motivational import get_local_message

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/motivational")
async def motivational_message(
    ai: bool = True,
    lang: str = "en",
    user: User = Depends(get_current_user),
):
    if ai and user.ai_enabled and available():
        message = await generate_motivational_message(lang)
        if message:
            return {"message": message, "source": "ai"}
    return {"message": get_local_message(lang), "source": "local"}


class ParseTaskRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)


@router.post("/parse-task")
async def parse_task(
    body: ParseTaskRequest,
    _user_id: uuid.UUID = Depends(require_ai),
):
    result = await parse_natural_language_task(body.text)
    return result


# ── Conversations ──────────────────────────────────────────────────────────

@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    return db.query(Conversation).filter(
        Conversation.user_id == user_id,
        Conversation.is_deleted == False,
    ).order_by(Conversation.updated_at.desc()).all()


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailOut)
def get_conversation(
    conversation_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    convo = db.query(Conversation).filter(
        Conversation.id == conversation_id,
        Conversation.user_id == user_id,
        Conversation.is_deleted == False,
    ).first()
    if not convo:
        raise HTTPException(404, "Conversation not found")
    return convo


@router.delete("/conversations/{conversation_id}", status_code=204)
def delete_conversation(
    conversation_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    convo = db.query(Conversation).filter(
        Conversation.id == conversation_id,
        Conversation.user_id == user_id,
        Conversation.is_deleted == False,
    ).first()
    if not convo:
        raise HTTPException(404, "Conversation not found")
    convo.is_deleted = True
    db.commit()


def _plan_context(db: Session, user_id: uuid.UUID) -> dict:
    today = date.today()
    iso = today.isocalendar()
    year, week = iso.year, iso.week

    monthly = db.query(MonthlyFocus).filter(
        MonthlyFocus.user_id == user_id,
        MonthlyFocus.year == today.year,
        MonthlyFocus.month == today.month,
        MonthlyFocus.is_deleted == False,
    ).all()
    weekly = db.query(WeeklyPriority).filter(
        WeeklyPriority.user_id == user_id,
        WeeklyPriority.year == year,
        WeeklyPriority.week_number == week,
        WeeklyPriority.is_deleted == False,
    ).all()
    habits = db.query(Habit).filter(
        Habit.user_id == user_id,
        Habit.is_active == True,
        Habit.is_deleted == False,
    ).all()
    tasks = db.query(DailyTask).filter(
        DailyTask.user_id == user_id,
        DailyTask.task_date == today,
        DailyTask.is_deleted == False,
    ).all()

    return {
        "monthly": ", ".join(m.title for m in monthly),
        "weekly": ", ".join(p.title for p in weekly),
        "habits": ", ".join(h.name for h in habits),
        "tasks": ", ".join(t.title for t in tasks),
    }


_ATTACH_LABEL = {
    "task": "task",
    "weekly": "weekly priority",
    "monthly": "monthly focus",
    "yearly": "yearly goal",
    "habit": "habit",
}


def _format_attachments(attachments: list[dict]) -> str:
    """Render attached plan items as context text for the model."""
    lines = []
    for a in attachments or []:
        label = _ATTACH_LABEL.get(a.get("kind", ""), "item")
        meta = []
        if a.get("priority"):
            meta.append(f"{a['priority']} priority")
        if a.get("deadline"):
            meta.append(f"due {a['deadline']}")
        if a.get("completed"):
            meta.append("completed")
        if a.get("description"):
            meta.append(str(a["description"]))
        suffix = f" ({', '.join(meta)})" if meta else ""
        lines.append(f'- {label}: "{a.get("title", "")}"{suffix}')
    if not lines:
        return ""
    return "Attached items from my plan:\n" + "\n".join(lines)


def _compose_ai_content(content: str, attachments: list[dict]) -> str:
    att = _format_attachments(attachments)
    if att and content:
        return f"{att}\n\n{content}"
    return att or content


@router.post("/chat", response_model=ChatResponse)
async def chat(
    req: ChatRequest,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(require_ai),
):
    content = (req.content or "").strip()
    attachments = [a.model_dump() for a in req.attachments]
    if not content and not attachments:
        raise HTTPException(400, "content or attachments required")

    # Resolve (or create) the conversation.
    title_seed = content or (attachments[0]["title"] if attachments else "New chat")
    if req.conversation_id:
        convo = db.query(Conversation).filter(
            Conversation.id == req.conversation_id,
            Conversation.user_id == user_id,
            Conversation.is_deleted == False,
        ).first()
        if not convo:
            raise HTTPException(404, "Conversation not found")
    else:
        convo = Conversation(user_id=user_id, title=title_seed[:60])
        db.add(convo)
        db.flush()  # assign id

    # Build history from stored messages (the DB is the source of truth),
    # folding each user turn's attachments back into its content for context.
    history = []
    for m in db.query(ChatMessage).filter(
        ChatMessage.conversation_id == convo.id,
        ChatMessage.is_deleted == False,
    ).order_by(ChatMessage.created_at).all():
        c = m.content
        if m.role == "user" and m.attachments:
            c = _compose_ai_content(m.content, m.attachments)
        history.append({"role": m.role, "content": c})
    history.append({"role": "user", "content": _compose_ai_content(content, attachments)})

    # Persist the user's message (content stays clean; attachments stored separately).
    db.add(ChatMessage(
        user_id=user_id,
        conversation_id=convo.id,
        role="user",
        content=content,
        attachments=attachments or None,
    ))

    # Call the model with the plan context.
    user = db.get(User, user_id)
    result = await chat_with_assistant(
        history, _plan_context(db, user_id), req.language,
        use_external=bool(user and user.is_admin),
    )

    if not _still_exists(db, user_id):
        db.rollback()
        raise HTTPException(401, "User not found")

    # Persist the assistant's reply (with its suggestions).
    db.add(ChatMessage(
        user_id=user_id,
        conversation_id=convo.id,
        role="assistant",
        content=result["message"],
        suggestions=result["suggestions"] or None,
    ))
    # Touch the conversation so it sorts to the top of the history list.
    convo.updated_at = func.now()
    db.commit()
    db.refresh(convo)

    return ChatResponse(
        conversation_id=convo.id,
        title=convo.title,
        message=result["message"],
        suggestions=result["suggestions"],
    )


def _week_data(db: Session, user_id: uuid.UUID) -> tuple[int, int, dict]:
    today = date.today()
    iso = today.isocalendar()
    year, week = iso.year, iso.week

    week_start = today - timedelta(days=today.weekday())
    # Only review days that have actually happened (Monday through today),
    # not the remainder of the week that's still in the future.
    review_end = today

    tasks = db.query(DailyTask).filter(
        DailyTask.user_id == user_id,
        DailyTask.task_date >= week_start,
        DailyTask.task_date <= review_end,
        DailyTask.is_deleted == False,
    ).all()

    priorities = db.query(WeeklyPriority).filter(
        WeeklyPriority.user_id == user_id,
        WeeklyPriority.year == year,
        WeeklyPriority.week_number == week,
        WeeklyPriority.is_deleted == False,
    ).all()

    habits = db.query(Habit).filter(
        Habit.user_id == user_id,
        Habit.is_active == True,
        Habit.is_deleted == False,
    ).all()

    habit_entries = db.query(HabitEntry).filter(
        HabitEntry.user_id == user_id,
        HabitEntry.entry_date >= week_start,
        HabitEntry.entry_date <= review_end,
        HabitEntry.completed == True,
        HabitEntry.is_deleted == False,
    ).all()

    return year, week, {
        "total_tasks": len(tasks),
        "completed_tasks": sum(1 for t in tasks if t.is_completed),
        "completed_task_titles": [t.title for t in tasks if t.is_completed],
        "pending_task_titles": [t.title for t in tasks if not t.is_completed],
        "priorities": [p.title for p in priorities],
        "active_habits": [h.name for h in habits],
        "habit_completions": len(habit_entries),
    }


def _first_name(db: Session, user_id: uuid.UUID) -> str | None:
    user = db.get(User, user_id)
    name = (user.display_name or "").strip() if user else ""
    return name.split()[0] if name else None


def _still_exists(db: Session, user_id: uuid.UUID) -> bool:
    """A model answer can take a minute; the account may have been deleted meanwhile."""
    return db.query(User.id).filter(User.id == user_id).first() is not None


def _save_review(db: Session, user_id: uuid.UUID, year: int, week: int, content: str) -> WeeklyAIReview:
    # One review per week: refresh the existing row in place instead of piling up duplicates.
    review = db.query(WeeklyAIReview).filter(
        WeeklyAIReview.user_id == user_id,
        WeeklyAIReview.year == year,
        WeeklyAIReview.week_number == week,
        WeeklyAIReview.is_deleted == False,
    ).order_by(WeeklyAIReview.created_at.desc()).first()

    if review:
        review.content = content
        review.model_used = settings.ollama_model
        review.created_at = func.now()  # reflect the latest generation time
    else:
        review = WeeklyAIReview(
            user_id=user_id,
            year=year,
            week_number=week,
            content=content,
            model_used=settings.ollama_model,
        )
        db.add(review)
    db.commit()
    db.refresh(review)
    return review


@router.post("/weekly-review", response_model=WeeklyAIReviewOut)
async def generate_review(
    body: dict = {},
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(require_ai),
):
    year, week, week_data = _week_data(db, user_id)
    language = (body.get("language") or "en") if isinstance(body, dict) else "en"
    content = await generate_weekly_review(week_data, language, _first_name(db, user_id))
    if not content:
        raise HTTPException(503, "ai_unavailable")
    if not _still_exists(db, user_id):
        raise HTTPException(401, "User not found")
    return _save_review(db, user_id, year, week, content)


@router.post("/weekly-review/stream")
async def stream_review(
    body: dict = {},
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(require_ai),
):
    """Same as /weekly-review, but streams plain text while the model writes.
    The cleaned text is saved when generation finishes; clients re-fetch it."""
    year, week, week_data = _week_data(db, user_id)
    first_name = _first_name(db, user_id)
    language = (body.get("language") or "en") if isinstance(body, dict) else "en"

    async def gen():
        parts: list[str] = []
        async for piece in stream_weekly_review(week_data, language, first_name):
            parts.append(piece)
            yield piece
        content = clean_review_text("".join(parts))
        if content:
            # The request's session may already be closed while streaming; use a fresh one.
            with SessionLocal() as s:
                if _still_exists(s, user_id):
                    _save_review(s, user_id, year, week, content)

    return StreamingResponse(
        gen(),
        media_type="text/plain; charset=utf-8",
        headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"},
    )


@router.get("/weekly-reviews", response_model=list[WeeklyAIReviewOut])
def list_reviews(
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    return db.query(WeeklyAIReview).filter(
        WeeklyAIReview.user_id == user_id,
        WeeklyAIReview.is_deleted == False,
    ).order_by(WeeklyAIReview.created_at.desc()).limit(20).all()
