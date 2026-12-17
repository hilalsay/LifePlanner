"""KVKK rules: consent before health data, nothing to the AI unless switched on, nothing left after deletion."""
import re
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest
from sqlalchemy import select, update

from app.config import settings
from app.database import engine
from app.models import (
    BookEntry, CalendarImportItem, ChatMessage, Conversation, DailyTask, Habit, HabitEntry, HealthEntry, LifeArea,
    MonthlyFocus, MoodEntry, PlanningNote, PrivacyRecord, SecurityEvent, User, UserActivity, WeeklyAIReview,
    WeeklyPriority, YearlyGoal,
)
from app.routers import images
from app.routers.auth import google_user
from app.services import ai_service, privacy, security_log

API = "/api/v1"
TODAY = date.today().isoformat()
MOOD = {"entry_date": TODAY, "mood_score": 8, "energy_score": 6}
HEALTH = {"entry_date": TODAY, "sleep_hours": 7}
AGREE = {"agreed": True, "version": privacy.CONSENT_VERSION, "language": "tr"}
postgres_only = pytest.mark.skipif(engine.dialect.name != "postgresql", reason="needs PostgreSQL")


@pytest.fixture
def ollama(monkeypatch):
    """A configured model, with every outgoing request recorded instead of sent."""
    monkeypatch.setattr(settings, "ai_provider", "ollama")
    monkeypatch.setattr(settings, "ollama_base_url", "http://model.test")
    calls = []

    async def send(self, request, **kw):
        calls.append(request)
        return httpx.Response(200, json={"message": {"content": '{"message": "ok", "suggestions": []}'}}, request=request)

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    return calls


def add_event(db, **kw):
    n = db.query(SecurityEvent).count() + 1
    db.add(SecurityEvent(id=n, **{"kind": "probe", "severity": "high", "ip": "1.1.1.1", "method": "GET", "path": "/", **kw}))
    db.commit()


# ── Versions ──────────────────────────────────────────────────────────────────

def test_versions_match_the_texts():
    meta = (Path(__file__).parents[2] / "frontend/src/lib/legal/meta.ts").read_text()
    found = dict(re.findall(r'export const (\w+_VERSION) = "([^"]+)"', meta))
    assert found == {"NOTICE_VERSION": privacy.NOTICE_VERSION, "CONSENT_VERSION": privacy.CONSENT_VERSION}


# ── Notice ────────────────────────────────────────────────────────────────────

def test_notice_is_recorded_once(make_client, db):
    c = make_client()
    assert c.get(f"{API}/auth/me").json()["notice_seen"] is False
    assert c.post(f"{API}/privacy/notice", json={"version": "0.1", "language": "tr"}).status_code == 409
    for _ in range(2):
        r = c.post(f"{API}/privacy/notice", json={"version": privacy.NOTICE_VERSION, "language": "tr"})
        assert r.json()["notice_seen"] is True
    rows = db.query(PrivacyRecord).all()
    assert [(r.user_id, r.kind, r.action, r.version, r.language) for r in rows] == [
        (c.user_id, "notice_ack", "given", privacy.NOTICE_VERSION, "tr")]


# ── Health consent ────────────────────────────────────────────────────────────

def test_mood_and_health_are_closed_without_consent(make_client, db):
    c = make_client()
    db.add_all([MoodEntry(id=uuid.uuid4(), user_id=c.user_id, entry_date=date.today(), mood_score=3, energy_score=3),
                HealthEntry(id=uuid.uuid4(), user_id=c.user_id, entry_date=date.today(), weight_kg=60)])
    db.commit()
    some = uuid.uuid4()
    for r in (c.get(f"{API}/tracking/mood"), c.post(f"{API}/tracking/mood", json=MOOD), c.patch(f"{API}/tracking/mood/{some}", json={}),
              c.get(f"{API}/tracking/health"), c.post(f"{API}/tracking/health", json=HEALTH), c.patch(f"{API}/tracking/health/{some}", json={})):
        assert (r.status_code, r.json()["detail"]) == (403, "health_consent_required")
    # The notice is not a consent, and the rest of the app works without it.
    c.post(f"{API}/privacy/notice", json={"version": privacy.NOTICE_VERSION, "language": "en"})
    assert c.post(f"{API}/tracking/mood", json=MOOD).status_code == 403
    assert c.post(f"{API}/planning/daily-tasks", json={"title": "x", "task_date": TODAY}).status_code == 201
    # Old records are hidden, not deleted, and can be downloaded.
    me = c.get(f"{API}/auth/me").json()
    assert (me["health_consent"], me["has_health_data"]) == (False, True)
    assert len(c.get(f"{API}/account/export").json()["mood_entries"]) == 1


def test_consent_must_be_explicit_and_current(make_client):
    c = make_client()
    for bad, code in (({**AGREE, "agreed": False}, 422), ({"version": AGREE["version"], "language": "tr"}, 422), ({**AGREE, "version": "0.9"}, 409)):
        assert c.post(f"{API}/privacy/health-consent", json=bad).status_code == code
    assert c.get(f"{API}/tracking/mood").status_code == 403
    assert c.post(f"{API}/privacy/health-consent", json=AGREE).json()["health_consent"] is True
    assert c.post(f"{API}/tracking/mood", json=MOOD).status_code == 201
    assert c.post(f"{API}/tracking/health", json=HEALTH).status_code == 201


def test_withdrawing_stops_and_deletes_only_own_records(make_client, db):
    a, b = make_client("a@example.com"), make_client("b@example.com")
    for c in (a, b):
        c.post(f"{API}/privacy/health-consent", json=AGREE)
        c.post(f"{API}/tracking/mood", json=MOOD)
        c.post(f"{API}/tracking/health", json=HEALTH)
        for day in (datetime(2026, 12, 10, tzinfo=timezone.utc), datetime(2027, 1, 5, tzinfo=timezone.utc)):
            db.add(WeeklyAIReview(id=uuid.uuid4(), user_id=c.user_id, year=2026, week_number=50, content="x", created_at=day))
    db.commit()
    r = a.post(f"{API}/privacy/health-consent/withdraw", json={"language": "tr"}).json()
    assert (r["health_consent"], r["has_health_data"]) == (False, False)
    assert a.post(f"{API}/tracking/mood", json=MOOD).status_code == 403
    for m in (MoodEntry, HealthEntry):
        assert [x.user_id for x in db.query(m).all()] == [b.user_id]
    assert db.query(WeeklyAIReview).filter_by(user_id=a.user_id).count() == 1  # only the one that used mood is gone
    assert db.query(WeeklyAIReview).filter_by(user_id=b.user_id).count() == 2
    log = db.query(PrivacyRecord).filter_by(user_id=a.user_id).order_by(PrivacyRecord.created_at).all()
    assert [x.action for x in log] == ["given", "withdrawn"]  # added, never changed
    assert b.get(f"{API}/tracking/mood").status_code == 200
    a.post(f"{API}/privacy/health-consent", json=AGREE)
    assert a.get(f"{API}/tracking/mood").json() == []


# ── AI ────────────────────────────────────────────────────────────────────────

def test_nothing_goes_out_while_ai_is_off(make_client, ollama):
    c = make_client()
    for r in (c.post(f"{API}/ai/chat", json={"content": "hi"}), c.post(f"{API}/ai/weekly-review", json={}),
              c.post(f"{API}/ai/weekly-review/stream", json={}), c.post(f"{API}/ai/parse-task", json={"text": "x"})):
        assert (r.status_code, r.json()["detail"]) == (403, "ai_disabled")
    assert c.get(f"{API}/ai/motivational").json()["source"] == "local"
    assert c.get(f"{API}/ai/conversations").status_code == 200
    assert ollama == []


def test_ai_uses_only_the_model_and_never_mood(make_client, ollama, db, monkeypatch):
    for k, v in (("base_url", "http://external.test"), ("api_key", "k"), ("model", "m")):
        monkeypatch.setattr(settings, f"external_ai_{k}", v)
    c = make_client()
    db.query(User).update({User.is_admin: True}); db.commit()
    c.post(f"{API}/privacy/health-consent", json=AGREE)
    c.post(f"{API}/tracking/mood", json=MOOD)
    assert c.put(f"{API}/privacy/ai", json={"enabled": True}).json()["ai_enabled"] is True
    assert c.post(f"{API}/ai/chat", json={"content": "hi"}).status_code == 200
    assert c.post(f"{API}/ai/weekly-review/stream", json={}).status_code == 200
    assert c.post(f"{API}/ai/parse-task", json={"text": "Süt al"}).json()["title"] == "Süt al"
    assert c.get(f"{API}/ai/motivational").json()["source"] == "ai"
    assert len(ollama) == 4 and {r.url.host for r in ollama} == {"model.test"}  # admins too: the external API is off
    for r in ollama:
        assert b"mood" not in r.content.lower() and b"energy" not in r.content.lower()
        assert c.email.encode() not in r.content
    c.put(f"{API}/privacy/ai", json={"enabled": False})
    assert c.post(f"{API}/ai/chat", json={"content": "hi"}).status_code == 403
    assert len(ollama) == 4


@pytest.mark.parametrize("provider", ["off", "gemini"])
def test_other_providers_mean_no_ai(make_client, ollama, monkeypatch, provider):
    monkeypatch.setattr(settings, "ai_provider", provider)
    c = make_client()
    assert c.put(f"{API}/privacy/ai", json={"enabled": True}).json()["ai_available"] is False
    assert c.post(f"{API}/ai/chat", json={"content": "hi"}).status_code == 503
    assert ollama == [] and not ai_service.available()


# ── Export and deletion ───────────────────────────────────────────────────────

def fill(db, uid, email):
    """One row in every table that holds something about a user."""
    area, year, month, week, task, habit, convo = (uuid.uuid4() for _ in range(7))
    who = {"user_id": uid}
    rows = [
        LifeArea(id=area, name="n", **who), YearlyGoal(id=year, year=2026, title="t", life_area_id=area, **who),
        MonthlyFocus(id=month, year=2026, month=12, title="t", yearly_goal_id=year, **who),
        WeeklyPriority(id=week, year=2026, week_number=50, title="t", monthly_focus_id=month, **who),
        DailyTask(id=task, title="secret task", task_date=date.today(), weekly_priority_id=week, **who),
        Habit(id=habit, name="h", **who), Conversation(id=convo, title="c", **who),
    ]
    for r in rows:
        db.add(r); db.flush()
    db.add_all([
        CalendarImportItem(id=uuid.uuid4(), task_id=task, event_key=uuid.uuid4().hex, **who),
        HabitEntry(id=uuid.uuid4(), habit_id=habit, entry_date=date.today(), **who),
        ChatMessage(id=uuid.uuid4(), conversation_id=convo, role="user", content="c", **who),
        PlanningNote(id=uuid.uuid4(), **{k: v for k, v in {"content": "n", "year": 2026, "month": 12, "week_number": 50,
                     "scope": "day", "period": "2026", "note_date": date.today(), "title": "t"}.items() if hasattr(PlanningNote, k)}, **who),
        MoodEntry(id=uuid.uuid4(), entry_date=date.today(), mood_score=1, energy_score=1, **who),
        HealthEntry(id=uuid.uuid4(), entry_date=date.today(), **who),
        BookEntry(id=uuid.uuid4(), title="b", **who),
        WeeklyAIReview(id=uuid.uuid4(), year=2026, week_number=50, content="r", **who),
        PrivacyRecord(kind="notice_ack", action="given", version="1.0", language="tr", **who),
        UserActivity(day=date.today(), feature="tasks", views=1, actions=0, **who),
    ])
    db.commit()
    add_event(db, user_id=uid, email=email, kind="signup", detail="name=Somebody")
    add_event(db, user_id=None, email=email, kind="login_failed")


def test_export_is_complete_and_only_own(make_client, db, monkeypatch, tmp_path):
    monkeypatch.setattr(privacy, "AVATAR_DIR", tmp_path)
    a, b = make_client("a@example.com"), make_client("b@example.com")
    fill(db, a.user_id, a.email); fill(db, b.user_id, b.email)
    (tmp_path / f"{a.user_id}-1.png").write_bytes(b"me")
    add_event(db, user_id=a.user_id, kind="admin_action", email=b.email, detail=f"disabled {b.email}")
    r = a.get(f"{API}/account/export")
    d = r.json()
    for name, _ in privacy.USER_TABLES:
        if name != "calendar_imports":
            assert len(d[name]) == 1, name
    assert len(d["usage_counters"]) == 1 and len(d["security_records"]) == 2
    assert d["profile"]["photo"]["base64"] == "bWU="
    assert b.email not in r.text and str(b.user_id) not in r.text and "password" not in r.text


def test_nothing_is_left_after_deleting_the_account(make_client, db, monkeypatch, tmp_path):
    monkeypatch.setattr(privacy, "AVATAR_DIR", tmp_path)
    a, b = make_client("a@example.com"), make_client("b@example.com")
    fill(db, a.user_id, a.email); fill(db, b.user_id, b.email)
    photo = tmp_path / f"{a.user_id}-1.png"; photo.write_bytes(b"me")
    token = a.cookies.get("access_token")
    assert a.post(f"{API}/account/delete", json={"confirm_email": "b@example.com"}).status_code == 400
    assert a.post(f"{API}/account/delete", json={"confirm_email": a.email}).status_code == 200
    db.expire_all()
    for name, m in [*privacy.USER_TABLES, ("activity", UserActivity)]:
        if name != "calendar_imports":
            assert {x.user_id for x in db.query(m).all()} == {b.user_id}, name
    assert [u.id for u in db.query(User).all()] == [b.user_id] and not photo.exists()
    left = [e for e in db.query(SecurityEvent).all() if e.user_id != b.user_id and e.email != b.email]
    assert len(left) >= 2 and all((e.user_id, e.email, e.detail) == (None, None, None) for e in left)
    a.cookies.set("access_token", token)  # still valid for a few minutes, but there is no account
    assert a.get(f"{API}/planning/daily-tasks", params={"task_date": TODAY}).status_code == 401
    assert a.post(f"{API}/planning/daily-tasks", json={"title": "x", "task_date": TODAY}).status_code == 401


def test_accounts_do_not_see_each_other(make_client, db):
    a, b = make_client("a@example.com"), make_client("b@example.com")
    for c in (a, b):
        c.post(f"{API}/privacy/health-consent", json=AGREE)
    mood = a.post(f"{API}/tracking/mood", json=MOOD).json()["id"]
    task = a.post(f"{API}/planning/daily-tasks", json={"title": "x", "task_date": TODAY}).json()["id"]
    assert b.get(f"{API}/tracking/mood").json() == []
    assert b.patch(f"{API}/tracking/mood/{mood}", json={"mood_score": 1}).status_code == 404
    assert b.patch(f"{API}/planning/daily-tasks/{task}", json={"title": "y"}).status_code == 404
    assert b.delete(f"{API}/planning/daily-tasks/{task}").status_code == 404


# ── Daily clean-up ────────────────────────────────────────────────────────────

def test_daily_cleanup(make_client, db):
    c = make_client()
    fill(db, c.user_id, c.email)
    old = datetime.now(timezone.utc) - timedelta(days=31)
    for m in (WeeklyPriority, Habit, Conversation):
        db.execute(update(m).values(is_deleted=True, updated_at=old))
    db.add(DailyTask(id=uuid.uuid4(), user_id=c.user_id, title="recent", task_date=date.today(), is_deleted=True))
    add_event(db, created_at=datetime.now(timezone.utc) - timedelta(days=91), email="old@example.com")
    stale, busy, new = (User(id=uuid.uuid4(), email=f"{n}@x.com", created_at=t) for n, t in
                        (("stale", old), ("busy", old), ("new", datetime.now(timezone.utc))))
    db.add_all([stale, busy, new])
    db.add(DailyTask(id=uuid.uuid4(), user_id=busy.id, title="t", task_date=date.today()))
    db.commit()
    done = privacy.daily_cleanup(db)
    assert done == {"security_events": 1, "deleted_items": 3, "unverified_accounts": 1}
    db.expire_all()
    assert {u.email for u in db.query(User).all()} == {c.email, "busy@x.com", "new@x.com"}
    for m in (WeeklyPriority, Habit, HabitEntry, Conversation, ChatMessage):
        assert db.query(m).count() == 0
    tasks = {t.title: t for t in db.query(DailyTask).filter_by(user_id=c.user_id)}
    assert set(tasks) == {"secret task", "recent"} and tasks["secret task"].weekly_priority_id is None
    assert db.query(CalendarImportItem).count() == 1 and db.query(MonthlyFocus).count() == 1
    assert privacy.daily_cleanup(db) == {"security_events": 0, "deleted_items": 0, "unverified_accounts": 0}


# ── Sign-in ───────────────────────────────────────────────────────────────────

def test_email_sign_in_is_gone(make_client):
    c = make_client()
    for path in ("login", "register", "verify-email", "resend-verification"):
        assert c.post(f"{API}/auth/{path}", json={"email": "a@example.com", "password": "12345678"}).status_code in (404, 405)
    assert c.get(f"{API}/auth/github").status_code == 404


def test_google_finds_the_former_email_account(db):
    old = User(id=uuid.uuid4(), email="Me@Example.com", provider="email", password_hash="x", email_verified=True)
    db.add(old); db.commit()
    u = google_user(db, None, "g1", "me@example.com", "Name", "https://lh3.googleusercontent.com/a")
    assert u.id == old.id and (u.provider, u.provider_id, u.password_hash, u.display_name) == ("google", "g1", None, None)
    assert google_user(db, None, "g1", "changed@example.com", None, None).id == old.id
    assert google_user(db, None, "g2", "other@example.com", None, None).id != old.id


def test_disabled_account_is_shut_at_once(make_client, db):
    c = make_client()
    db.query(User).update({User.is_active: False}); db.commit()
    assert c.get(f"{API}/auth/me").status_code == 401
    assert c.get(f"{API}/account/export").status_code == 401


# ── Images ────────────────────────────────────────────────────────────────────

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20 + b"IEND\xaeB`\x82"


def test_only_google_images_are_fetched(make_client, monkeypatch):
    seen = []

    async def send(self, request, **kw):
        seen.append(request.url.host)
        if request.url.path == "/away":
            return httpx.Response(302, headers={"location": "http://169.254.169.254/x"}, request=request)
        if request.url.path == "/page":
            return httpx.Response(200, content=b"<html>", request=request)
        return httpx.Response(200, content=PNG, request=request)

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    c = make_client()
    get = lambda u: c.get(f"{API}/images", params={"url": u})  # noqa: E731
    for bad in ("http://books.google.com/x", "https://evil.test/x", "https://books.google.com@evil.test/x", "https://books.google.com:8000/x",
                "https://books.google.com.evil.test/x", "file:///etc/passwd", "https://127.0.0.1/"):
        assert get(bad).status_code == 400, bad
    assert seen == []
    r = get("https://books.google.com/books?id=1")
    assert (r.status_code, r.headers["content-type"], r.content) == (200, "image/png", PNG)
    assert get("https://books.google.com/away").status_code == 400 and get("https://books.google.com/page").status_code == 400
    assert set(seen) == {"books.google.com"} and not images.allowed("https://[bad")
    c.cookies.clear()
    assert get("https://books.google.com/books?id=1").status_code == 401


# ── What the admin sees, and counters (PostgreSQL only) ───────────────────────

@postgres_only
def test_admin_does_not_see_health_use(make_client, db):
    c = make_client()
    fill(db, c.user_id, c.email)
    db.add(UserActivity(user_id=c.user_id, day=date.today(), feature="mood", views=9, actions=9))
    db.query(User).update({User.is_admin: True}); db.commit()
    for path in ("overview", "users", f"users/{c.user_id}"):
        r = c.get(f"{API}/admin/{path}")
        assert r.status_code == 200 and "mood" not in r.text and '"health"' not in r.text, path
    assert c.get(f"{API}/admin/security").status_code == 200


@postgres_only
def test_counters_need_an_account_and_skip_health(make_client, db):
    from app.services import activity_service as act
    c = make_client()
    act._record(uuid.uuid4(), "tasks", False)
    act._record(c.user_id, "tasks", False)
    assert [r.user_id for r in db.scalars(select(UserActivity))] == [c.user_id]
    for p in ("tracking/mood", "tracking/health", "account/delete", "privacy/ai", "images"):
        assert act.feature_for("POST", f"{API}/{p}") is None
    assert act.feature_for("GET", f"{API}/tracking/books") == "reading"


def test_search_words_stay_out_of_the_security_log(monkeypatch):
    from starlette.requests import Request
    rows = []
    monkeypatch.setattr(security_log, "_write", rows.append)
    for q in (b"q=depression", b"f=/etc/passwd"):
        security_log.record(Request({"type": "http", "method": "GET", "path": "/x", "query_string": q, "headers": [],
                                     "client": ("1.1.1.1", 1), "server": ("t", 80), "scheme": "http"}),
                            "rate_limited" if q[0:1] == b"q" else "probe")
    assert [r["path"] for r in rows] == ["/x", "/x?f=/etc/passwd"]
