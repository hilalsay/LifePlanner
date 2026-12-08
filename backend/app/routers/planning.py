import uuid
from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import and_

from app.database import get_db
from app.dependencies import get_current_user_id
from app.models.planning import LifeArea, YearlyGoal, MonthlyFocus, WeeklyPriority, DailyTask
from app.schemas.planning import (
    LifeAreaCreate, LifeAreaUpdate, LifeAreaOut,
    YearlyGoalCreate, YearlyGoalUpdate, YearlyGoalOut,
    MonthlyFocusCreate, MonthlyFocusUpdate, MonthlyFocusOut,
    WeeklyPriorityCreate, WeeklyPriorityUpdate, WeeklyPriorityOut,
    DailyTaskCreate, DailyTaskUpdate, DailyTaskOut,
)

router = APIRouter(prefix="/planning", tags=["planning"])


# ── Life Areas ──────────────────────────────────────────────────────────────

@router.get("/life-areas", response_model=list[LifeAreaOut])
def list_life_areas(
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    return db.query(LifeArea).filter(
        LifeArea.user_id == user_id, LifeArea.is_deleted == False
    ).order_by(LifeArea.order_index).all()


@router.post("/life-areas", response_model=LifeAreaOut, status_code=201)
def create_life_area(
    data: LifeAreaCreate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = LifeArea(**data.model_dump(), user_id=user_id)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.patch("/life-areas/{area_id}", response_model=LifeAreaOut)
def update_life_area(
    area_id: uuid.UUID,
    data: LifeAreaUpdate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(LifeArea).filter(LifeArea.id == area_id, LifeArea.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/life-areas/{area_id}", status_code=204)
def delete_life_area(
    area_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(LifeArea).filter(LifeArea.id == area_id, LifeArea.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    obj.is_deleted = True
    db.commit()


# ── Yearly Goals ─────────────────────────────────────────────────────────────

@router.get("/yearly-goals", response_model=list[YearlyGoalOut])
def list_yearly_goals(
    year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    q = db.query(YearlyGoal).filter(YearlyGoal.user_id == user_id, YearlyGoal.is_deleted == False)
    if year:
        q = q.filter(YearlyGoal.year == year)
    return q.all()


@router.post("/yearly-goals", response_model=YearlyGoalOut, status_code=201)
def create_yearly_goal(
    data: YearlyGoalCreate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = YearlyGoal(**data.model_dump(), user_id=user_id)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.patch("/yearly-goals/{goal_id}", response_model=YearlyGoalOut)
def update_yearly_goal(
    goal_id: uuid.UUID,
    data: YearlyGoalUpdate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(YearlyGoal).filter(YearlyGoal.id == goal_id, YearlyGoal.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/yearly-goals/{goal_id}", status_code=204)
def delete_yearly_goal(
    goal_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(YearlyGoal).filter(YearlyGoal.id == goal_id, YearlyGoal.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    obj.is_deleted = True
    db.commit()


# ── Monthly Focus ─────────────────────────────────────────────────────────────

@router.get("/monthly-focuses", response_model=list[MonthlyFocusOut])
def list_monthly_focuses(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    q = db.query(MonthlyFocus).filter(MonthlyFocus.user_id == user_id, MonthlyFocus.is_deleted == False)
    if year:
        q = q.filter(MonthlyFocus.year == year)
    if month:
        q = q.filter(MonthlyFocus.month == month)
    return q.all()


@router.post("/monthly-focuses", response_model=MonthlyFocusOut, status_code=201)
def create_monthly_focus(
    data: MonthlyFocusCreate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = MonthlyFocus(**data.model_dump(), user_id=user_id)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.patch("/monthly-focuses/{focus_id}", response_model=MonthlyFocusOut)
def update_monthly_focus(
    focus_id: uuid.UUID,
    data: MonthlyFocusUpdate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(MonthlyFocus).filter(MonthlyFocus.id == focus_id, MonthlyFocus.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/monthly-focuses/{focus_id}", status_code=204)
def delete_monthly_focus(
    focus_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(MonthlyFocus).filter(MonthlyFocus.id == focus_id, MonthlyFocus.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    obj.is_deleted = True
    db.commit()


# ── Weekly Priorities ─────────────────────────────────────────────────────────

@router.get("/weekly-priorities", response_model=list[WeeklyPriorityOut])
def list_weekly_priorities(
    year: Optional[int] = Query(None),
    week_number: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    q = db.query(WeeklyPriority).filter(WeeklyPriority.user_id == user_id, WeeklyPriority.is_deleted == False)
    if year:
        q = q.filter(WeeklyPriority.year == year)
    if week_number:
        q = q.filter(WeeklyPriority.week_number == week_number)
    return q.all()


@router.post("/weekly-priorities", response_model=WeeklyPriorityOut, status_code=201)
def create_weekly_priority(
    data: WeeklyPriorityCreate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = WeeklyPriority(**data.model_dump(), user_id=user_id)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.patch("/weekly-priorities/{priority_id}", response_model=WeeklyPriorityOut)
def update_weekly_priority(
    priority_id: uuid.UUID,
    data: WeeklyPriorityUpdate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(WeeklyPriority).filter(WeeklyPriority.id == priority_id, WeeklyPriority.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/weekly-priorities/{priority_id}", status_code=204)
def delete_weekly_priority(
    priority_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(WeeklyPriority).filter(WeeklyPriority.id == priority_id, WeeklyPriority.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    obj.is_deleted = True
    db.commit()


# ── Daily Tasks ───────────────────────────────────────────────────────────────

@router.get("/daily-tasks", response_model=list[DailyTaskOut])
def list_daily_tasks(
    task_date: Optional[date] = Query(None),
    overdue: bool = Query(False),
    unfinished_before: Optional[date] = Query(None),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    from datetime import date as date_type
    q = db.query(DailyTask).filter(DailyTask.user_id == user_id, DailyTask.is_deleted == False)
    if overdue:
        q = q.filter(
            DailyTask.deadline_date < date_type.today(),
            DailyTask.is_completed == False,
            DailyTask.deadline_date.isnot(None),
        )
    elif unfinished_before:
        # Open tasks left on earlier days (used for "move to today").
        q = q.filter(DailyTask.task_date < unfinished_before, DailyTask.is_completed == False)
    elif task_date:
        q = q.filter(DailyTask.task_date == task_date)
    elif date_from and date_to:
        if (date_to - date_from).days > 62:
            raise HTTPException(400, "Range too large")
        q = q.filter(DailyTask.task_date >= date_from, DailyTask.task_date <= date_to)
    return q.order_by(DailyTask.deadline_date.asc().nullslast(), DailyTask.deadline_time.asc().nullslast(), DailyTask.created_at).all()


@router.post("/daily-tasks", response_model=DailyTaskOut, status_code=201)
def create_daily_task(
    data: DailyTaskCreate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = DailyTask(**data.model_dump(), user_id=user_id)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.patch("/daily-tasks/{task_id}", response_model=DailyTaskOut)
def update_daily_task(
    task_id: uuid.UUID,
    data: DailyTaskUpdate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(DailyTask).filter(DailyTask.id == task_id, DailyTask.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/daily-tasks/{task_id}", status_code=204)
def delete_daily_task(
    task_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    obj = db.query(DailyTask).filter(DailyTask.id == task_id, DailyTask.user_id == user_id).first()
    if not obj:
        raise HTTPException(404, "Not found")
    obj.is_deleted = True
    db.commit()
