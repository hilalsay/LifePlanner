import logging
import uuid
from pathlib import Path
from typing import Optional

from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, UploadFile, File
from fastapi.responses import RedirectResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.auth import UserOut, UserUpdate
from app.security import sniff_image
from app.services import ai_service, privacy, security_log
from app.services.auth_service import create_access_token, create_refresh_token, decode_refresh_token

log = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

oauth = OAuth()

if settings.google_client_id and settings.google_client_secret:
    oauth.register(
        name="google",
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )


def user_out(db: Session, user: User) -> UserOut:
    return UserOut(
        id=user.id, email=user.email, display_name=user.display_name, avatar_url=user.avatar_url,
        provider=user.provider, is_admin=user.is_admin, created_at=user.created_at,
        notice_seen=privacy.notice_seen(db, user.id),
        health_consent=privacy.has_health_consent(db, user.id),
        has_health_data=privacy.has_health_data(db, user.id),
        ai_enabled=user.ai_enabled, ai_available=ai_service.available(),
    )


def set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        max_age=settings.access_token_expire_minutes * 60,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        max_age=settings.refresh_token_expire_days * 24 * 3600,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/api/v1/auth",
    )


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/api/v1/auth")


def google_user(
    db: Session,
    request: Optional[Request],
    google_id: str,
    email: str,
    display_name: Optional[str],
    avatar_url: Optional[str],
) -> User:
    """The account of this Google identity: known by its Google id, else by e-mail, else new."""
    user = db.query(User).filter(User.provider_id == google_id, User.provider.in_(("google", "email"))).first()
    if not user:
        email = email.strip().lower()
        user = db.query(User).filter(func.lower(User.email) == email).first()
        if not user:
            user = User(
                email=email, provider="google", provider_id=google_id, email_verified=True,
                display_name=(display_name or "")[:100] or None, avatar_url=avatar_url,
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            if request is not None:
                security_log.record(request, "signup", status=302, user_id=user.id)
            return user
        if not user.email_verified and user.password_hash and request is not None:
            # Whoever registered it never proved to own the address; Google just did.
            security_log.record(request, "takeover_blocked", user_id=user.id)
    if user.provider != "google" or user.password_hash:
        user.provider = "google"
        user.provider_id = google_id
        user.password_hash = None  # e-mail sign-in no longer exists
        user.email_verified = True
        db.commit()
    return user


@router.post("/logout")
def logout(response: Response):
    clear_auth_cookies(response)
    return {"message": "Logged out"}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return user_out(db, user)


@router.patch("/me", response_model=UserOut)
def update_me(data: UserUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    updates = data.model_dump(exclude_unset=True)
    if "display_name" in updates:
        dn = (updates["display_name"] or "").strip()
        user.display_name = dn or None
    if "avatar_url" in updates:
        au = (updates["avatar_url"] or "").strip()
        own_upload = au.startswith(f"/api/v1/uploads/avatars/{user.id}-") and ".." not in au
        if au and not own_upload:
            raise HTTPException(400, "Invalid avatar URL")
        if not au:
            for old in privacy.AVATAR_DIR.glob(f"{user.id}-*"):
                old.unlink(missing_ok=True)
        user.avatar_url = au or None
    db.commit()
    db.refresh(user)
    return user_out(db, user)


@router.post("/me/avatar", response_model=UserOut)
async def upload_avatar(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = await file.read(5 * 1024 * 1024 + 1)
    if len(data) > 5 * 1024 * 1024:  # 5 MB cap
        raise HTTPException(400, "Image must be under 5 MB")
    ext = sniff_image(data)

    avatars_dir: Path = privacy.AVATAR_DIR
    avatars_dir.mkdir(parents=True, exist_ok=True)

    # Remove any previous avatar files for this user, then write the new one.
    for old in avatars_dir.glob(f"{user.id}-*"):
        old.unlink(missing_ok=True)
    filename = f"{user.id}-{uuid.uuid4().hex[:8]}{ext}"
    (avatars_dir / filename).write_bytes(data)

    user.avatar_url = f"/api/v1/uploads/avatars/{filename}"
    db.commit()
    db.refresh(user)
    return user_out(db, user)


@router.post("/refresh")
def refresh_token(
    response: Response,
    refresh_token: Optional[str] = Cookie(None),
    db: Session = Depends(get_db),
):
    if not refresh_token:
        raise HTTPException(401, "No refresh token")
    user_id = decode_refresh_token(refresh_token)
    if not user_id:
        raise HTTPException(401, "Invalid or expired refresh token")
    user = db.query(User).filter(User.id == user_id, User.is_active == True, User.email_verified == True).first()
    if not user:
        raise HTTPException(401, "User not found")
    set_auth_cookies(response, create_access_token(user.id), create_refresh_token(user.id))
    return {"message": "Token refreshed"}


# ── Google sign-in (the only way in) ──────────────────────────────────────────

@router.get("/google")
async def google_login(request: Request):
    if not settings.google_client_id:
        raise HTTPException(503, "Google OAuth not configured")
    redirect_uri = f"{settings.backend_url}/api/v1/auth/google/callback"
    return await oauth.google.authorize_redirect(request, redirect_uri)


@router.get("/google/callback")
async def google_callback(request: Request, db: Session = Depends(get_db)):
    if not settings.google_client_id:
        raise HTTPException(503, "Google OAuth not configured")
    failed = RedirectResponse(f"{settings.frontend_url}/login?error=oauth_failed")
    try:
        token = await oauth.google.authorize_access_token(request)
        info = token.get("userinfo") or {}
        if not info.get("sub") or not info.get("email") or not info.get("email_verified"):
            return failed
        user = google_user(db, request, info["sub"], info["email"], info.get("name"), info.get("picture"))
    except Exception as e:
        log.warning("Google sign-in failed: %s", type(e).__name__)
        return failed
    if not user.is_active:
        return RedirectResponse(f"{settings.frontend_url}/login?error=account_disabled")
    resp = RedirectResponse(url=settings.frontend_url)
    set_auth_cookies(resp, create_access_token(user.id), create_refresh_token(user.id))
    return resp
