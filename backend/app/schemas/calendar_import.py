import datetime as dt
import re
import uuid
from typing import Annotated, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

MAX_ITEMS = 300
MAX_DAYS_AHEAD = 92  # the app offers up to 90 days; a little room for time zones

EventKey = Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]

# The browser cleans titles already; repeated here so that links and addresses are never stored.
_PRIVATE = re.compile(
    r"(?:https?://|www\.|mailto:)[^\s<>()\[\]]+"
    r"|\b(?:[\w-]+\.)+[a-z]{2,}/[^\s<>()\[\]]+"
    r"|\b(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com)\b[^\s<>()\[\]]*"
    r"|[\w.%+-]+@[\w-]+(?:\.[\w-]+)+",
    re.IGNORECASE,
)


def clean_title(raw: str) -> str:
    text = re.sub(r"[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069]", " ", raw)
    text = _PRIVATE.sub(" ", text)
    text = re.sub(r"\(\s*\)|\[\s*\]|<\s*>", " ", text)
    return re.sub(r"\s+", " ", text).strip(" -–—|:;,·")


class CalendarEventIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: EventKey
    title: str = Field(min_length=1, max_length=300)
    date: dt.date
    time: Optional[str] = Field(None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")  # empty: all day
    minutes: Optional[int] = Field(None, ge=1, le=1440)

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        v = clean_title(v)
        if not v:
            raise ValueError("title is empty")
        return v

    @field_validator("date")
    @classmethod
    def _date(cls, v: dt.date) -> dt.date:
        today = dt.datetime.now().date()
        if not today - dt.timedelta(days=2) <= v <= today + dt.timedelta(days=MAX_DAYS_AHEAD):
            raise ValueError("date is outside the range that can be imported")
        return v

    def clock(self) -> Optional[dt.time]:
        return dt.time.fromisoformat(self.time) if self.time else None


class CalendarImportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[CalendarEventIn] = Field(min_length=1, max_length=MAX_ITEMS)


class CalendarImportResult(BaseModel):
    added: int
    skipped: int


class CalendarCheck(BaseModel):
    model_config = ConfigDict(extra="forbid")
    keys: list[EventKey] = Field(max_length=MAX_ITEMS)


class CalendarCheckResult(BaseModel):
    known: list[str]


class CalendarImportOut(BaseModel):
    id: uuid.UUID
    created_at: dt.datetime
    count: int


class CalendarUndoResult(BaseModel):
    removed: int
    kept: int
