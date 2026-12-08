"""Record suspicious and security-relevant requests for the admin Security tab.

Writes happen on a worker thread so logging never slows down or breaks a
request. Only metadata is stored: never bodies, passwords or tokens.
"""
import asyncio
import logging
import random
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional
from urllib.parse import unquote

from fastapi import Request
from sqlalchemy import text

from app.database import engine

log = logging.getLogger(__name__)

RETENTION_DAYS = 90

# kind -> severity
KINDS: dict[str, str] = {
    "probe": "high",            # path traversal, .env, /etc/passwd, scanner paths
    "origin_blocked": "high",   # cross-site write attempt
    "admin_denied": "high",     # non-admin hit an admin endpoint
    "account_locked": "high",   # too many failed logins for one email
    "takeover_blocked": "high", # OAuth sign-in removed a squatter's password
    "login_failed": "warn",
    "rate_limited": "warn",
    "body_too_large": "warn",
    "unknown_route": "warn",    # 404 on an API path that doesn't exist
    "login_unverified": "info",
    "signup": "info",
    "email_verified": "info",
    "admin_action": "info",
    "account_deleted": "info",
}

# Things no legitimate client of this app ever requests.
_PROBE_RE = re.compile(
    r"(\.\./|\.\.\\|/\.env|\.git/|/etc/passwd|/proc/self|phpinfo|wp-admin|wp-login|xmlrpc\.php"
    r"|\.php\b|/cgi-bin/|/actuator|/server-status|/\.aws|/\.ssh|169\.254\.169\.254"
    r"|<script|union\s+select|sleep\(|pg_sleep|/v1/models|/credentials|/console\b)",
    re.IGNORECASE,
)

_INSERT = text("""
    INSERT INTO security_events (kind, severity, ip, user_id, email, method, path, status, user_agent, detail)
    VALUES (:kind, :severity, :ip, :user_id, :email, :method, :path, :status, :user_agent, :detail)
""")
_PRUNE = text("DELETE FROM security_events WHERE created_at < :cutoff")


def client_ip(request: Request) -> str:
    # nginx overwrites X-Real-IP with the real peer; the backend listens on loopback only.
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")


def is_probe(path: str, query: str = "") -> bool:
    raw = f"{path}?{query}" if query else path
    # Decode twice to catch %252e-style double encoding.
    return bool(_PROBE_RE.search(raw) or _PROBE_RE.search(unquote(raw)) or _PROBE_RE.search(unquote(unquote(raw))))


def _write(row: dict) -> None:
    try:
        with engine.begin() as conn:
            conn.execute(_INSERT, row)
            if random.random() < 0.01:
                conn.execute(_PRUNE, {"cutoff": datetime.now(timezone.utc) - timedelta(days=RETENTION_DAYS)})
    except Exception:  # monitoring must never break the app
        log.exception("security event logging failed")


def record(
    request: Request,
    kind: str,
    *,
    status: Optional[int] = None,
    email: Optional[str] = None,
    user_id: Optional[uuid.UUID] = None,
    detail: Optional[str] = None,
) -> None:
    """Fire-and-forget: queue one security event."""
    path = request.url.path
    if request.url.query:
        path = f"{path}?{request.url.query}"
    row = {
        "kind": kind,
        "severity": KINDS.get(kind, "warn"),
        "ip": client_ip(request)[:64],
        "user_id": user_id,
        "email": (email or "").strip().lower()[:255] or None,
        "method": request.method[:8],
        "path": path[:300],
        "status": status,
        "user_agent": (request.headers.get("user-agent") or "")[:300] or None,
        "detail": (detail or "")[:300] or None,
    }
    try:
        asyncio.get_running_loop().run_in_executor(None, _write, row)
    except RuntimeError:  # no running loop (sync context)
        _write(row)


def recent_failed_logins(email: str, minutes: int = 15) -> int:
    """Failed logins for this email across all IPs, for per-account lockout."""
    try:
        with engine.connect() as conn:
            return conn.execute(text("""
                SELECT count(*) FROM security_events
                WHERE kind = 'login_failed' AND email = :email AND created_at > now() - make_interval(mins => :m)
            """), {"email": email, "m": minutes}).scalar_one()
    except Exception:
        log.exception("failed-login lookup failed")
        return 0
