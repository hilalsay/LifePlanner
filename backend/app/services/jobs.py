"""The daily clean-up, run inside the (single) backend process: shortly after each start, then every 24 hours."""
import asyncio
import logging

from app.database import SessionLocal
from app.services.privacy import daily_cleanup

log = logging.getLogger("uvicorn.error")

FIRST_AFTER = 60
EVERY = 24 * 3600
RETRY_AFTER = 3600


def run_once() -> dict[str, int]:
    with SessionLocal() as db:
        return daily_cleanup(db)


async def cleanup_loop() -> None:
    wait = FIRST_AFTER
    while True:
        await asyncio.sleep(wait)
        try:
            log.info("daily clean-up: %s", await asyncio.to_thread(run_once))
            wait = EVERY
        except Exception:
            log.exception("daily clean-up failed, trying again in an hour")
            wait = RETRY_AFTER
