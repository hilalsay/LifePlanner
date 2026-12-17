"""Admin-only usage analytics. Exposes counts and timestamps, never user content."""
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user_id
from app.models.user import User
from app.services import security_log

router = APIRouter(prefix="/admin", tags=["admin"])

# (key, table, extra WHERE) — what each user has created, by feature.
# Mood and health are left out on purpose: who keeps such records is nobody else's business.
CONTENT: list[tuple[str, str, str]] = [
    ("tasks", "daily_tasks", ""),
    ("weekly", "weekly_priorities", ""),
    ("monthly", "monthly_focuses", ""),
    ("yearly_goals", "yearly_goals", ""),
    ("life_areas", "life_areas", ""),
    ("notes", "planning_notes", ""),
    ("habits", "habits", ""),
    ("habit_checkins", "habit_entries", "AND completed"),
    ("reading", "book_entries", ""),
    ("ai_conversations", "conversations", ""),
    ("ai_messages", "chat_messages", "AND role = 'user'"),
    ("ai_reviews", "weekly_ai_reviews", ""),
]


def require_admin(
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> User:
    user = db.get(User, user_id)
    if not user or not user.is_active or not user.is_admin:
        raise HTTPException(403, "Admin only")
    return user


def _window(days: int) -> date:
    return datetime.now(timezone.utc).date() - timedelta(days=days - 1)


def _content_by_user(db: Session, since: date, user_id: Optional[uuid.UUID] = None) -> dict:
    """{user_id: {key: {"count", "recent", "last_at"}}}"""
    out: dict = {}
    for key, table, extra in CONTENT:
        where = "WHERE TRUE " + extra + (" AND user_id = :uid" if user_id else "")
        rows = db.execute(text(f"""
            SELECT user_id, count(*), count(*) FILTER (WHERE created_at >= :since), max(updated_at)
            FROM {table} {where} GROUP BY user_id
        """), {"since": since, "uid": user_id}).all()
        for uid, n, recent, last_at in rows:
            out.setdefault(uid, {})[key] = {"count": n, "recent": recent, "last_at": last_at}
    return out


def _last_active(user: User, content: dict) -> Optional[datetime]:
    stamps = [c["last_at"] for c in content.values() if c["last_at"]]
    if user.last_seen_at:
        stamps.append(user.last_seen_at)
    return max(stamps) if stamps else None


@router.get("/overview")
def overview(days: int = Query(30, ge=1, le=365), _: User = Depends(require_admin), db: Session = Depends(get_db)):
    since = _window(days)
    now = datetime.now(timezone.utc)
    users = db.query(User).all()
    content = _content_by_user(db, since)
    last_active = {u.id: _last_active(u, content.get(u.id, {})) for u in users}

    def active_within(d: int) -> int:
        cutoff = now - timedelta(days=d)
        return sum(1 for t in last_active.values() if t and t >= cutoff)

    signups: dict[date, int] = {}
    for u in users:
        d = u.created_at.date()
        if d >= since:
            signups[d] = signups.get(d, 0) + 1

    daily = db.execute(text("""
        SELECT day, count(DISTINCT user_id), sum(views), sum(actions)
        FROM user_activity WHERE day >= :since GROUP BY day ORDER BY day
    """), {"since": since}).all()
    features = db.execute(text("""
        SELECT feature, count(DISTINCT user_id), sum(views), sum(actions)
        FROM user_activity WHERE day >= :since AND feature NOT IN ('mood', 'health') GROUP BY feature
        ORDER BY count(DISTINCT user_id) DESC, sum(actions) DESC
    """), {"since": since}).all()
    tracking_since = db.execute(text("SELECT min(day) FROM user_activity")).scalar()

    adoption = []
    for key, _t, _e in CONTENT:
        per_user = [c[key] for c in content.values() if key in c]
        adoption.append({
            "key": key,
            "users": len(per_user),
            "users_recent": sum(1 for c in per_user if c["recent"]),
            "items": sum(c["count"] for c in per_user),
            "items_recent": sum(c["recent"] for c in per_user),
        })

    days_list = [since + timedelta(days=i) for i in range(days)]
    daily_map = {r[0]: r for r in daily}
    return {
        "days": days,
        "tracking_since": tracking_since,
        "totals": {
            "users": len(users),
            "new_users": sum(signups.values()),
            "active_1d": active_within(1),
            "active_7d": active_within(7),
            "active_30d": active_within(30),
            "never_used": sum(1 for u in users if not content.get(u.id)),
        },
        "series": [
            {
                "day": d,
                "signups": signups.get(d, 0),
                "active_users": daily_map[d][1] if d in daily_map else 0,
                "actions": int(daily_map[d][3]) if d in daily_map else 0,
            }
            for d in days_list
        ],
        "features": [{"feature": f, "users": u, "views": int(v), "actions": int(a)} for f, u, v, a in features],
        "adoption": sorted(adoption, key=lambda a: -a["users"]),
    }


@router.get("/users")
def list_users(days: int = Query(30, ge=1, le=365), _: User = Depends(require_admin), db: Session = Depends(get_db)):
    since = _window(days)
    content = _content_by_user(db, since)
    stats = {
        uid: (active_days, views, actions)
        for uid, active_days, views, actions in db.execute(text("""
            SELECT user_id, count(DISTINCT day), sum(views), sum(actions)
            FROM user_activity WHERE day >= :since GROUP BY user_id
        """), {"since": since}).all()
    }
    top = {
        uid: feature
        for uid, feature in db.execute(text("""
            SELECT DISTINCT ON (user_id) user_id, feature FROM user_activity
            WHERE day >= :since AND feature NOT IN ('app_open', 'mood', 'health')
            GROUP BY user_id, feature ORDER BY user_id, sum(actions + views) DESC
        """), {"since": since}).all()
    }
    out = []
    for u in db.query(User).all():
        c = content.get(u.id, {})
        active_days, views, actions = stats.get(u.id, (0, 0, 0))
        out.append({
            "id": u.id,
            "email": u.email,
            "display_name": u.display_name,
            "provider": u.provider,
            "is_admin": u.is_admin,
            "is_active": u.is_active,
            "email_verified": u.email_verified,
            "created_at": u.created_at,
            "last_seen_at": u.last_seen_at,
            "last_active_at": _last_active(u, c),
            "active_days": active_days,
            "views": int(views or 0),
            "actions": int(actions or 0),
            "top_feature": top.get(u.id),
            "content": {k: v["count"] for k, v in c.items()},
            "total_items": sum(v["count"] for v in c.values()),
        })
    out.sort(key=lambda r: r["last_active_at"] or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    return out


@router.get("/users/{user_id}")
def user_detail(user_id: uuid.UUID, days: int = Query(30, ge=1, le=365), _: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    since = _window(days)
    content = _content_by_user(db, since, user_id).get(user_id, {})
    features = db.execute(text("""
        SELECT feature, count(DISTINCT day), sum(views), sum(actions), max(day)
        FROM user_activity WHERE user_id = :uid AND day >= :since AND feature NOT IN ('mood', 'health')
        GROUP BY feature ORDER BY sum(actions + views) DESC
    """), {"uid": user_id, "since": since}).all()
    daily = {
        d: (int(v), int(a))
        for d, v, a in db.execute(text("""
            SELECT day, sum(views), sum(actions) FROM user_activity
            WHERE user_id = :uid AND day >= :since GROUP BY day
        """), {"uid": user_id, "since": since}).all()
    }
    return {
        "user": {
            "id": user.id, "email": user.email, "display_name": user.display_name,
            "provider": user.provider, "is_admin": user.is_admin, "created_at": user.created_at,
            "is_active": user.is_active, "email_verified": user.email_verified,
            "last_seen_at": user.last_seen_at, "last_active_at": _last_active(user, content),
        },
        "content": [
            {"key": k, "count": content[k]["count"], "recent": content[k]["recent"], "last_at": content[k]["last_at"]}
            for k, _t, _e in CONTENT if k in content
        ],
        "features": [
            {"feature": f, "active_days": d, "views": int(v), "actions": int(a), "last_day": last}
            for f, d, v, a, last in features
        ],
        "series": [
            {"day": since + timedelta(days=i),
             "views": daily.get(since + timedelta(days=i), (0, 0))[0],
             "actions": daily.get(since + timedelta(days=i), (0, 0))[1]}
            for i in range(days)
        ],
    }


class ActiveUpdate(BaseModel):
    is_active: bool


@router.post("/users/{user_id}/active")
def set_user_active(
    user_id: uuid.UUID,
    body: ActiveUpdate,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Disable or re-enable an account. Disabled accounts can't sign in or refresh."""
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == admin.id:
        raise HTTPException(400, "You can't disable your own account")
    user.is_active = body.is_active
    db.commit()
    security_log.record(request, "admin_action", user_id=admin.id, email=user.email,
                        detail=f"{'enabled' if body.is_active else 'disabled'} {user.email}")
    return {"id": user.id, "is_active": user.is_active}


# ── Security monitoring ───────────────────────────────────────────────────────

SUSPICIOUS = ("warn", "high")


@router.get("/security")
def security_overview(
    hours: int = Query(24, ge=1, le=24 * 90),
    kind: Optional[str] = Query(None, max_length=32),
    ip: Optional[str] = Query(None, max_length=64),
    severity: Optional[str] = Query(None, pattern="^(info|warn|high)$"),
    limit: int = Query(200, ge=1, le=1000),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Suspicious-request summary and recent events for the admin Security tab."""
    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    p = {"since": since}

    totals = {k: n for k, n in db.execute(text(
        "SELECT kind, count(*) FROM security_events WHERE created_at >= :since GROUP BY kind"), p).all()}
    by_sev = {s: n for s, n in db.execute(text(
        "SELECT severity, count(*) FROM security_events WHERE created_at >= :since GROUP BY severity"), p).all()}
    unique_ips = db.execute(text(
        "SELECT count(DISTINCT ip) FROM security_events WHERE created_at >= :since AND severity IN ('warn','high')"), p).scalar_one()

    # Hourly buckets up to 3 days, daily beyond that.
    bucket = "hour" if hours <= 72 else "day"
    step = timedelta(hours=1) if bucket == "hour" else timedelta(days=1)
    counts = {
        b: (int(w), int(h))
        for b, w, h in db.execute(text(f"""
            SELECT date_trunc('{bucket}', created_at) b,
                   count(*) FILTER (WHERE severity = 'warn'), count(*) FILTER (WHERE severity = 'high')
            FROM security_events WHERE created_at >= :since GROUP BY b
        """), p).all()
    }
    start = since.replace(minute=0, second=0, microsecond=0)
    if bucket == "day":
        start = start.replace(hour=0)
    series, t = [], start
    now = datetime.now(timezone.utc)
    while t <= now:
        w, h = counts.get(t, (0, 0))
        series.append({"t": t, "warn": w, "high": h})
        t += step

    top_ips = [
        {"ip": r[0], "events": r[1], "high": r[2], "kinds": r[3], "emails": [e for e in (r[4] or []) if e][:10],
         "user_agent": r[5], "first_seen": r[6], "last_seen": r[7]}
        for r in db.execute(text("""
            SELECT ip, count(*), count(*) FILTER (WHERE severity = 'high'),
                   array_agg(DISTINCT kind), array_agg(DISTINCT email),
                   mode() WITHIN GROUP (ORDER BY user_agent), min(created_at), max(created_at)
            FROM security_events
            WHERE created_at >= :since AND severity IN ('warn','high')
            GROUP BY ip ORDER BY count(*) FILTER (WHERE severity = 'high') DESC, count(*) DESC LIMIT 25
        """), p).all()
    ]

    # Many sign-ups from one IP is how the Nov 11 probe started.
    signup_bursts = [
        {"ip": r[0], "signups": r[1], "emails": [e for e in r[2] if e][:20], "first": r[3], "last": r[4]}
        for r in db.execute(text("""
            SELECT ip, count(*), array_agg(email ORDER BY created_at), min(created_at), max(created_at)
            FROM security_events WHERE kind = 'signup' AND created_at >= :since
            GROUP BY ip HAVING count(*) >= 3 ORDER BY count(*) DESC LIMIT 10
        """), p).all()
    ]

    where, q = ["created_at >= :since"], dict(p)
    if kind:
        where.append("kind = :kind"); q["kind"] = kind
    if ip:
        where.append("ip = :ip"); q["ip"] = ip
    if severity:
        where.append("severity = :sev"); q["sev"] = severity
    q["limit"] = limit
    events = [
        dict(r._mapping)
        for r in db.execute(text(f"""
            SELECT id, created_at, kind, severity, ip, user_id, email, method, path, status, user_agent, detail
            FROM security_events WHERE {' AND '.join(where)} ORDER BY created_at DESC, id DESC LIMIT :limit
        """), q).all()
    ]

    return {
        "hours": hours,
        "bucket": bucket,
        "kinds": security_log.KINDS,
        "totals": totals,
        "by_severity": {s: by_sev.get(s, 0) for s in ("info", "warn", "high")},
        "unique_ips": unique_ips,
        "series": series,
        "top_ips": top_ips,
        "signup_bursts": signup_bursts,
        "events": events,
    }
