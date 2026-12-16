"""Tasks from a calendar file (.ics). The browser reads the file and sends only title, date, time and length."""
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user_id
from app.models.calendar_import import CalendarImport, CalendarImportItem
from app.models.planning import DailyTask
from app.schemas.calendar_import import (
    CalendarCheck, CalendarCheckResult, CalendarImportCreate, CalendarImportOut, CalendarImportResult,
    CalendarUndoResult,
)

router = APIRouter(prefix="/planning/calendar-imports", tags=["calendar-import"])


def _known(db: Session, user_id: uuid.UUID, keys: list[str]) -> set[str]:
    rows = db.query(CalendarImportItem.event_key).filter(
        CalendarImportItem.user_id == user_id, CalendarImportItem.event_key.in_(keys))
    return {k for (k,) in rows}


def _last(db: Session, user_id: uuid.UUID) -> Optional[CalendarImport]:
    return (db.query(CalendarImport).filter(CalendarImport.user_id == user_id)
            .order_by(CalendarImport.created_at.desc(), CalendarImport.id).first())


@router.post("/check", response_model=CalendarCheckResult)
def check_events(
    data: CalendarCheck,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    """Which of these events were imported before."""
    return {"known": sorted(_known(db, user_id, data.keys))}


def _save(db: Session, user_id: uuid.UUID, data: CalendarImportCreate) -> int:
    events = {e.key: e for e in data.items}  # one per key, also within a request
    known = _known(db, user_id, list(events))
    new = [e for k, e in events.items() if k not in known]
    if not new:
        return 0
    batch = CalendarImport(id=uuid.uuid4(), user_id=user_id, created_at=datetime.now(timezone.utc))
    db.add(batch)
    db.flush()
    tasks = [DailyTask(
        id=uuid.uuid4(), user_id=user_id, title=e.title, task_date=e.date,
        deadline_date=e.date if e.time else None, deadline_time=e.clock(), estimated_minutes=e.minutes,
    ) for e in new]
    db.add_all(tasks)
    db.flush()
    db.add_all([CalendarImportItem(user_id=user_id, import_id=batch.id, task_id=t.id, event_key=e.key)
                for e, t in zip(new, tasks)])
    db.commit()
    return len(new)


@router.post("", response_model=CalendarImportResult, status_code=201)
def import_events(
    data: CalendarImportCreate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    try:
        added = _save(db, user_id, data)
    except IntegrityError:
        # The same file sent twice at once: the other request won, so look again and add only what is missing.
        db.rollback()
        try:
            added = _save(db, user_id, data)
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, "Another import is running. Please try again.")
    return {"added": added, "skipped": len(data.items) - added}


@router.get("/last", response_model=Optional[CalendarImportOut])
def last_import(db: Session = Depends(get_db), user_id: uuid.UUID = Depends(get_current_user_id)):
    batch = _last(db, user_id)
    if not batch:
        return None
    count = db.query(func.count(CalendarImportItem.id)).filter(CalendarImportItem.import_id == batch.id).scalar()
    return {"id": batch.id, "created_at": batch.created_at, "count": count}


@router.delete("/{import_id}", response_model=CalendarUndoResult)
def undo_import(
    import_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    """Takes back the latest import: its tasks go, except the ones already completed."""
    batch = _last(db, user_id)
    if not batch or batch.id != import_id:
        raise HTTPException(404, "Not found")
    rows = (db.query(CalendarImportItem, DailyTask).join(DailyTask, DailyTask.id == CalendarImportItem.task_id)
            .filter(CalendarImportItem.import_id == batch.id, CalendarImportItem.user_id == user_id).all())
    removed = kept = 0
    for item, task in rows:
        if task.is_completed and not task.is_deleted:
            item.import_id = None  # stays, and stays known: the file will not add it again
            kept += 1
            continue
        if not task.is_deleted:
            task.is_deleted = True
            removed += 1
        db.delete(item)
    db.flush()
    db.delete(batch)
    db.commit()
    return {"removed": removed, "kept": kept}
