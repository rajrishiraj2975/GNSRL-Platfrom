"""Named-user login, single-session enforcement and current-user endpoints."""

import secrets

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from ..dependencies import CurrentUser, Database
from ..models import AdminSession, AdminUser, utc_now
from ..schemas import AdminUserView, Credentials, TokenResponse
from ..security import create_token, read_token, verify_password

router = APIRouter(tags=["authentication"])


def start_session(user: AdminUser, db: Database) -> str:
    session_id = secrets.token_urlsafe(32)
    db.add(AdminSession(id=session_id, user_id=user.id))
    db.commit()
    return create_token(user.id, session_id)


@router.post("/auth/login", response_model=TokenResponse)
def login(credentials: Credentials, db: Database) -> TokenResponse:
    email = str(credentials.username).lower()
    user = db.scalar(
        select(AdminUser).where((AdminUser.username == email) | (AdminUser.secondary_email == email))
    )
    if not user or not user.is_active or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    active = list(
        db.scalars(
            select(AdminSession).where(AdminSession.user_id == user.id, AdminSession.ended_at.is_(None))
        )
    )
    if active and not user.is_super_admin and not credentials.terminate_existing:
        raise HTTPException(
            status_code=409, detail="A session is already active. Terminate it to continue here."
        )
    if active:
        for session in active:
            session.ended_at = utc_now()
        db.commit()
    return TokenResponse(token=start_session(user, db))


@router.post("/auth/logout")
def logout(request: Request, db: Database) -> dict[str, str]:
    authorization = request.headers.get("authorization", "")
    identity = read_token(authorization[7:]) if authorization.startswith("Bearer ") else None
    if identity:
        _, session_id = identity
        session = db.get(AdminSession, session_id)
        if session and not session.ended_at:
            session.ended_at = utc_now()
            db.commit()
    return {"status": "logged_out"}


@router.get("/admin/me", response_model=AdminUserView)
def current_admin(user: CurrentUser) -> AdminUser:
    return user
