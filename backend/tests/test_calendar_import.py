import hashlib
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import pytest

from app.database import engine
from app.models import CalendarImport, CalendarImportItem, DailyTask
from app.schemas.calendar_import import clean_title

URL = "/api/v1/planning/calendar-imports"
DAY = (date.today() + timedelta(days=3)).isoformat()


def key(x):
    return hashlib.sha256(str(x).encode()).hexdigest()


def ev(x, **kw):
    return {"key": key(x), "title": f"Event {x}", "date": DAY, "time": "14:30", "minutes": 45, **kw}


def tasks(c):
    return c.get("/api/v1/planning/daily-tasks", params={"task_date": DAY}).json()


def add(c, *events):
    return c.post(URL, json={"items": list(events)})


def test_needs_sign_in(make_client):
    c = make_client()
    c.cookies.clear()
    assert add(c, ev(1)).status_code == 401
    assert c.post(f"{URL}/check", json={"keys": []}).status_code == 401
    assert c.get(f"{URL}/last").status_code == 401


def test_timed_and_all_day_events_become_tasks(make_client):
    c = make_client()
    r = add(c, ev(1), ev(2, time=None, minutes=None))
    assert (r.status_code, r.json()) == (201, {"added": 2, "skipped": 0})
    timed, all_day = sorted(tasks(c), key=lambda t: t["title"])
    assert (timed["task_date"], timed["deadline_date"], timed["deadline_time"], timed["estimated_minutes"]) == (DAY, DAY, "14:30:00", 45)
    assert (all_day["task_date"], all_day["deadline_date"], all_day["deadline_time"]) == (DAY, None, None)


def test_same_file_again_adds_only_what_is_new(make_client):
    c = make_client()
    add(c, ev(1), ev(2))
    assert c.post(f"{URL}/check", json={"keys": [key(1), key(3)]}).json() == {"known": [key(1)]}
    assert add(c, ev(1), ev(2), ev(3), ev(3)).json() == {"added": 1, "skipped": 3}
    assert add(c, ev(1)).json() == {"added": 0, "skipped": 1}
    assert len(tasks(c)) == 3


def test_a_deleted_task_is_not_brought_back(make_client):
    c = make_client()
    add(c, ev(1))
    c.delete(f"/api/v1/planning/daily-tasks/{tasks(c)[0]['id']}")
    assert add(c, ev(1)).json()["added"] == 0


def test_undo_takes_back_the_latest_import_only(make_client):
    c = make_client()
    assert c.get(f"{URL}/last").json() is None
    add(c, ev(1))
    first = c.get(f"{URL}/last").json()
    add(c, ev(2), ev(3), ev(4))
    last = c.get(f"{URL}/last").json()
    assert last["count"] == 3
    done = next(t for t in tasks(c) if t["title"] == "Event 2")
    c.patch(f"/api/v1/planning/daily-tasks/{done['id']}", json={"is_completed": True})
    assert c.delete(f"{URL}/{first['id']}").status_code == 404  # not the latest
    assert c.delete(f"{URL}/{last['id']}").json() == {"removed": 2, "kept": 1}
    assert sorted(t["title"] for t in tasks(c)) == ["Event 1", "Event 2"]
    assert c.get(f"{URL}/last").json()["id"] == first["id"]
    # What was taken back can be imported again; the completed one is still there and stays single.
    assert add(c, ev(2), ev(3)).json() == {"added": 1, "skipped": 1}


def test_users_are_separate(make_client):
    a, b = make_client("a@example.com"), make_client("b@example.com")
    add(a, ev(1))
    last = a.get(f"{URL}/last").json()
    assert b.post(f"{URL}/check", json={"keys": [key(1)]}).json() == {"known": []}
    assert b.get(f"{URL}/last").json() is None
    assert b.delete(f"{URL}/{last['id']}").status_code == 404
    assert add(b, ev(1)).json()["added"] == 1
    assert len(tasks(a)) == len(tasks(b)) == 1


@pytest.mark.parametrize("bad", [
    {"key": "x"}, {"key": "uid@example.com"}, {"title": ""}, {"title": "a" * 301}, {"title": "https://zoom.us/j/1"},
    {"date": "2001-01-01"}, {"date": (date.today() + timedelta(days=200)).isoformat()}, {"time": "25:00"},
    {"time": "14:30:00+03:00"}, {"minutes": 0}, {"minutes": 5000}, {"description": "x"}, {"attendees": ["a@b.c"]},
])
def test_bad_events_are_refused(make_client, bad):
    c = make_client()
    assert add(c, ev(1, **bad)).status_code == 422
    assert tasks(c) == []


def test_limits(make_client):
    c = make_client()
    assert add(c).status_code == 422
    assert add(c, *[ev(i) for i in range(301)]).status_code == 422
    # A full import with long Turkish titles fits into the request size limit.
    assert add(c, *[ev(i, title="ğ" * 300) for i in range(300)]).json() == {"added": 300, "skipped": 0}


@pytest.mark.parametrize("raw,clean", [
    ("Toplantı https://meet.google.com/abc-defg-hij", "Toplantı"),
    ("Sync (zoom.us/j/123?pwd=x) - ali@example.com", "Sync"),
    ("Ekip - teams.microsoft.com/l/meetup", "Ekip"),
    ("1:1 Ayşe & Ali/Veli v1.2", "1:1 Ayşe & Ali/Veli v1.2"),
])
def test_links_and_addresses_leave_the_title(raw, clean):
    assert clean_title(raw) == clean


def test_account_export_and_delete_include_imports(make_client, db):
    c, other = make_client(), make_client("b@example.com")
    add(c, ev(1), ev(2))
    add(other, ev(1))
    out = c.get("/api/v1/account/export").json()
    assert (len(out["calendar_imports"]), len(out["calendar_import_items"])) == (1, 2)
    assert c.post("/api/v1/account/delete", json={"confirm_email": c.email}).status_code == 200
    for model in (CalendarImport, CalendarImportItem, DailyTask):
        assert [x.user_id for x in db.query(model)] == [other.user_id]


@pytest.mark.skipif(engine.dialect.name != "postgresql", reason="needs real concurrency")
def test_the_same_file_twice_at_once(make_client):
    c = make_client()
    events = [ev(i) for i in range(40)]
    with ThreadPoolExecutor(6) as pool:
        results = list(pool.map(lambda _: add(c, *events), range(6)))
    assert {r.status_code for r in results} <= {201, 409}
    assert sum(r.json()["added"] for r in results if r.status_code == 201) == 40
    assert len(tasks(c)) == 40
