import uuid
from typing import Optional

import httpx
from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, HTTPException, Request, Response, UploadFile, File
from fastapi.responses import RedirectResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.services import security_log
from app.services.email_service import send_verification_email
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    ResendVerificationRequest,
    UserOut,
    UserUpdate,
    VerifyEmailRequest,
)
from app.services.auth_service import (
    create_access_token,
    create_email_verify_token,
    create_refresh_token,
    decode_email_verify_token,
    decode_refresh_token,
    hash_password,
    verify_password,
)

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

if settings.github_client_id and settings.github_client_secret:
    oauth.register(
        name="github",
        client_id=settings.github_client_id,
        client_secret=settings.github_client_secret,
        access_token_url="https://github.com/login/oauth/access_token",
        authorize_url="https://github.com/login/oauth/authorize",
        api_base_url="https://api.github.com/",
        client_kwargs={"scope": "user:email"},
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


def _get_or_create_oauth_user(
    db: Session,
    request: Optional[Request],
    provider: str,
    provider_id: str,
    email: str,
    display_name: Optional[str],
    avatar_url: Optional[str],
) -> User:
    user = db.query(User).filter(User.provider == provider, User.provider_id == provider_id).first()
    if user:
        return user
    email = email.strip().lower()
    # check if email already exists (different provider)
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if user:
        # Link to the existing account. The OAuth provider has proven this
        # email belongs to the caller. If the account was never verified,
        # whoever registered it did not own the address: drop their password
        # so they cannot sign in to it alongside the real owner.
        if not user.email_verified:
            if user.password_hash and request is not None:
                security_log.record(request, "takeover_blocked", email=email, user_id=user.id,
                                    detail=f"{provider} sign-in removed the password of an unverified account")
            user.password_hash = None
            user.email_verified = True
        user.provider_id = provider_id
        db.commit()
        return user
    user = User(
        email=email,
        provider=provider,
        provider_id=provider_id,
        display_name=display_name,
        avatar_url=avatar_url,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


# ── Email/Password ────────────────────────────────────────────────────────────

@router.post("/register", status_code=202)
def register(data: RegisterRequest, request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    """Create an unverified account and email a confirmation link. No session yet."""
    if len(data.password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters")
    user = db.query(User).filter(func.lower(User.email) == data.email).first()
    if user and user.email_verified:
        raise HTTPException(400, "Email already registered")
    if user:
        # Unverified: nobody has proven they own this address, so the newest
        # sign-up replaces the old credentials. Only the inbox owner can finish.
        if user.provider != "email":
            raise HTTPException(400, "Email already registered")
        user.password_hash = hash_password(data.password)
        user.display_name = data.display_name
    else:
        user = User(
            email=data.email,
            password_hash=hash_password(data.password),
            display_name=data.display_name,
            provider="email",
            email_verified=False,
        )
        db.add(user)
    db.commit()
    db.refresh(user)
    security_log.record(request, "signup", status=202, email=user.email, user_id=user.id,
                        detail=f"name={data.display_name}" if data.display_name else None)
    background.add_task(
        send_verification_email, user.email, create_email_verify_token(user.id, user.email), data.language
    )
    return {"message": "Verification email sent", "email": user.email}


@router.post("/verify-email", response_model=UserOut)
def verify_email(data: VerifyEmailRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    decoded = decode_email_verify_token(data.token)
    if not decoded:
        raise HTTPException(400, "Invalid or expired verification link")
    user_id, email = decoded
    user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
    if not user or user.email != email:
        raise HTTPException(400, "Invalid or expired verification link")
    if not user.email_verified:
        user.email_verified = True
        db.commit()
        db.refresh(user)
        security_log.record(request, "email_verified", status=200, email=user.email, user_id=user.id)
    set_auth_cookies(response, create_access_token(user.id), create_refresh_token(user.id))
    return user


@router.post("/resend-verification", status_code=202)
def resend_verification(data: ResendVerificationRequest, background: BackgroundTasks, db: Session = Depends(get_db)):
    # Same response whether or not the account exists, to avoid leaking sign-ups.
    user = db.query(User).filter(func.lower(User.email) == data.email, User.is_active == True).first()
    if user and not user.email_verified and user.password_hash:
        background.add_task(
            send_verification_email, user.email, create_email_verify_token(user.id, user.email), data.language
        )
    return {"message": "If that account needs verification, an email is on its way"}


LOCKOUT_FAILURES = 10  # per email, across all IPs
LOCKOUT_MINUTES = 15


@router.post("/login", response_model=UserOut)
def login(data: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    if security_log.recent_failed_logins(data.email, LOCKOUT_MINUTES) >= LOCKOUT_FAILURES:
        security_log.record(request, "account_locked", status=429, email=data.email,
                            detail=f">= {LOCKOUT_FAILURES} failed logins in {LOCKOUT_MINUTES} min")
        raise HTTPException(429, "Too many requests. Please wait a moment and try again.")
    user = (
        db.query(User).filter(User.email == data.email).first()
        or db.query(User).filter(func.lower(User.email) == data.email).first()
    )
    if not user or not user.password_hash or not verify_password(data.password, user.password_hash):
        security_log.record(request, "login_failed", status=401, email=data.email,
                            user_id=user.id if user else None,
                            detail=None if user else "no such account")
        raise HTTPException(401, "Invalid email or password")
    if not user.is_active:
        security_log.record(request, "login_failed", status=403, email=data.email, user_id=user.id, detail="account disabled")
        raise HTTPException(403, "Account disabled")
    if not user.email_verified:
        security_log.record(request, "login_unverified", status=403, email=data.email, user_id=user.id)
        raise HTTPException(403, "Email not verified")
    set_auth_cookies(response, create_access_token(user.id), create_refresh_token(user.id))
    return user


@router.post("/logout")
def logout(response: Response):
    clear_auth_cookies(response)
    return {"message": "Logged out"}


@router.get("/me", response_model=UserOut)
def me(
    access_token: Optional[str] = Cookie(None),
    db: Session = Depends(get_db),
):
    from app.services.auth_service import decode_access_token
    if not access_token:
        raise HTTPException(401, "Not authenticated")
    user_id = decode_access_token(access_token)
    if not user_id:
        raise HTTPException(401, "Invalid or expired token")
    user = db.query(User).filter(User.id == user_id, User.is_active == True, User.email_verified == True).first()
    if not user:
        raise HTTPException(401, "User not found")
    return user


@router.patch("/me", response_model=UserOut)
def update_me(
    data: UserUpdate,
    access_token: Optional[str] = Cookie(None),
    db: Session = Depends(get_db),
):
    from app.services.auth_service import decode_access_token
    if not access_token:
        raise HTTPException(401, "Not authenticated")
    user_id = decode_access_token(access_token)
    if not user_id:
        raise HTTPException(401, "Invalid or expired token")
    user = db.query(User).filter(User.id == user_id, User.is_active == True, User.email_verified == True).first()
    if not user:
        raise HTTPException(401, "User not found")

    updates = data.model_dump(exclude_unset=True)
    if "display_name" in updates:
        dn = (updates["display_name"] or "").strip()
        user.display_name = dn or None
    if "avatar_url" in updates:
        au = (updates["avatar_url"] or "").strip()
        own_upload = au.startswith(f"/api/v1/uploads/avatars/{user.id}-") and ".." not in au
        if au and not own_upload and not au.startswith("https://"):
            raise HTTPException(400, "Invalid avatar URL")
        user.avatar_url = au or None
    db.commit()
    db.refresh(user)
    return user


@router.post("/me/avatar", response_model=UserOut)
async def upload_avatar(
    file: UploadFile = File(...),
    access_token: Optional[str] = Cookie(None),
    db: Session = Depends(get_db),
):
    import os
    import uuid as _uuid
    from pathlib import Path
    from app.services.auth_service import decode_access_token

    if not access_token:
        raise HTTPException(401, "Not authenticated")
    user_id = decode_access_token(access_token)
    if not user_id:
        raise HTTPException(401, "Invalid or expired token")
    user = db.query(User).filter(User.id == user_id, User.is_active == True, User.email_verified == True).first()
    if not user:
        raise HTTPException(401, "User not found")

    data = await file.read(5 * 1024 * 1024 + 1)
    if len(data) > 5 * 1024 * 1024:  # 5 MB cap
        raise HTTPException(400, "Image must be under 5 MB")
    from app.security import sniff_image
    ext = sniff_image(data)

    avatars_dir = Path(__file__).resolve().parent.parent.parent / "uploads" / "avatars"
    avatars_dir.mkdir(parents=True, exist_ok=True)

    # Remove any previous avatar files for this user, then write the new one.
    for old in avatars_dir.glob(f"{user_id}-*"):
        try:
            old.unlink()
        except OSError:
            pass

    filename = f"{user_id}-{_uuid.uuid4().hex[:8]}{ext}"
    (avatars_dir / filename).write_bytes(data)

    user.avatar_url = f"/api/v1/uploads/avatars/{filename}"
    db.commit()
    db.refresh(user)
    return user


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
    new_access = create_access_token(user.id)
    new_refresh = create_refresh_token(user.id)
    set_auth_cookies(response, new_access, new_refresh)
    return {"message": "Token refreshed"}


# ── Google OAuth ──────────────────────────────────────────────────────────────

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
    try:
        token = await oauth.google.authorize_access_token(request)
        user_info = token.get("userinfo") or {}
        email = user_info.get("email")
        if not email or not user_info.get("email_verified"):
            raise HTTPException(400, "No verified email from Google")
        user = _get_or_create_oauth_user(
            db,
            request,
            provider="google",
            provider_id=user_info.get("sub", ""),
            email=email,
            display_name=user_info.get("name"),
            avatar_url=user_info.get("picture"),
        )
    except Exception as e:
        return RedirectResponse(f"{settings.frontend_url}/login?error=oauth_failed")
    resp = RedirectResponse(url=settings.frontend_url)
    set_auth_cookies(resp, create_access_token(user.id), create_refresh_token(user.id))
    return resp


# ── GitHub OAuth ──────────────────────────────────────────────────────────────

@router.get("/github")
async def github_login(request: Request):
    if not settings.github_client_id:
        raise HTTPException(503, "GitHub OAuth not configured")
    redirect_uri = f"{settings.backend_url}/api/v1/auth/github/callback"
    return await oauth.github.authorize_redirect(request, redirect_uri)


@router.get("/github/callback")
async def github_callback(request: Request, db: Session = Depends(get_db)):
    if not settings.github_client_id:
        raise HTTPException(503, "GitHub OAuth not configured")
    try:
        token = await oauth.github.authorize_access_token(request)
        # fetch user profile
        async with httpx.AsyncClient() as client:
            headers = {"Authorization": f"Bearer {token['access_token']}", "Accept": "application/json"}
            user_resp = await client.get("https://api.github.com/user", headers=headers)
            user_data = user_resp.json()
            # fetch emails if primary not public
            email = user_data.get("email")
            if not email:
                emails_resp = await client.get("https://api.github.com/user/emails", headers=headers)
                emails = emails_resp.json()
                primary = next((e for e in emails if e.get("primary") and e.get("verified")), None)
                email = primary["email"] if primary else None
        if not email:
            return RedirectResponse(f"{settings.frontend_url}/login?error=no_email")
        user = _get_or_create_oauth_user(
            db,
            request,
            provider="github",
            provider_id=str(user_data.get("id", "")),
            email=email,
            display_name=user_data.get("name") or user_data.get("login"),
            avatar_url=user_data.get("avatar_url"),
        )
    except Exception as e:
        return RedirectResponse(f"{settings.frontend_url}/login?error=oauth_failed")
    resp = RedirectResponse(url=settings.frontend_url)
    set_auth_cookies(resp, create_access_token(user.id), create_refresh_token(user.id))
    return resp
