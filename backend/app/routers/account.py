"""Account self-service: download all of your data, or delete the account (KVKK/GDPR)."""
import base64
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import inspect as sa_inspect
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.activity import UserActivity
from app.models.security import SecurityEvent
from app.models.user import User
from app.routers.auth import clear_auth_cookies
from app.services import privacy, security_log

router = APIRouter(prefix="/account", tags=["account"])


def _row(obj, *hide: str) -> dict:
    out = {}
    for col in sa_inspect(obj).mapper.column_attrs:
        if col.key in ("user_id", "is_deleted", *hide):
            continue
        v = getattr(obj, col.key)
        out[col.key] = v.isoformat() if hasattr(v, "isoformat") else (str(v) if isinstance(v, uuid.UUID) else v)
    return out


def _photo(user: User) -> dict | None:
    """The uploaded profile photo itself; a Google picture is only known by its address."""
    for f in privacy.AVATAR_DIR.glob(f"{user.id}-*"):
        return {"file_name": f"photo{f.suffix}", "base64": base64.b64encode(f.read_bytes()).decode()}
    return None


@router.get("/export")
def export_data(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    data = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "profile": _row(user, "password_hash", "updated_at") | {"photo": _photo(user)},
    }
    for name, model in reversed(privacy.USER_TABLES):
        q = db.query(model).filter(model.user_id == user.id)
        if hasattr(model, "is_deleted"):
            q = q.filter(model.is_deleted == False)  # noqa: E712
        data[name] = [_row(o) for o in q.all()]
    data["usage_counters"] = [_row(o) for o in db.query(UserActivity).filter(UserActivity.user_id == user.id)]
    # An administrator's own actions name the other account, so those two fields stay out.
    data["security_records"] = [
        _row(o, "id", *(("email", "detail") if o.kind == "admin_action" else ()))
        for o in db.query(SecurityEvent).filter(SecurityEvent.user_id == user.id)
    ]
    stamp = datetime.now().strftime("%Y-%m-%d")
    return JSONResponse(
        data,
        headers={"Content-Disposition": f'attachment; filename="lifeplanner-{stamp}.json"', "Cache-Control": "no-store"},
    )


class DeleteAccountRequest(BaseModel):
    confirm_email: str


@router.post("/delete")
def delete_account(
    body: DeleteAccountRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if body.confirm_email.strip().lower() != (user.email or "").lower():
        raise HTTPException(400, "Email does not match")
    privacy.purge_account(db, user)
    security_log.record(request, "account_deleted", status=200)  # without the person
    clear_auth_cookies(response)
    return {"message": "Account deleted"}
