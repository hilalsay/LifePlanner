"""Tests never touch the real database: an own SQLite file, or TEST_DATABASE_URL (its name must contain "test")."""
import os
import tempfile
import uuid

_url = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{tempfile.mkdtemp()}/test.db"
assert "test" in _url.rsplit("/", 1)[-1], "refusing to run the tests on a database that is not a test database"
os.environ["DATABASE_URL"] = _url
os.environ["ENVIRONMENT"] = "development"
os.environ["COOKIE_SECURE"] = "false"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import event  # noqa: E402

from app import security  # noqa: E402
from app.database import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base, User  # noqa: E402
from app.services.auth_service import create_access_token  # noqa: E402

assert str(engine.url.database).rsplit("/", 1)[-1] == _url.rsplit("/", 1)[-1]

if engine.dialect.name == "sqlite":
    @event.listens_for(engine, "connect")
    def _foreign_keys(conn, _):
        conn.execute("PRAGMA foreign_keys=ON")


@pytest.fixture(autouse=True)
def _fresh():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    security._hits.clear()
    yield


@pytest.fixture
def db():
    s = SessionLocal()
    yield s
    s.close()


@pytest.fixture
def make_client(db):
    def make(email="a@example.com"):
        user = User(id=uuid.uuid4(), email=email, provider="google", provider_id=f"g-{email}", email_verified=True)
        db.add(user)
        db.commit()
        c = TestClient(app)
        c.cookies.set("access_token", create_access_token(user.id))
        c.user_id, c.email = user.id, email
        return c
    return make
