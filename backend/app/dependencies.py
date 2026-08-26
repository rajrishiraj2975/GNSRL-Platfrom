"""Authentication and authorization dependencies for admin routes."""

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .database import get_db
from .models import AdminSession, AdminUser, utc_now
from .security import read_token

bearer_scheme = HTTPBearer(auto_error=False)
Database = Annotated[Session, Depends(get_db)]


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Database,
) -> AdminUser:
    identity = read_token(credentials.credentials) if credentials else None
    user_id, session_id = identity if identity else (None, None)
    session = db.get(AdminSession, session_id) if session_id else None
    user = db.get(AdminUser, user_id) if user_id else None
    if not user or not user.is_active or not session or session.user_id != user.id or session.ended_at:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    session.last_seen_at = utc_now()
    db.commit()
    return user


CurrentUser = Annotated[AdminUser, Depends(get_current_user)]


def role_guard(*allowed_roles: str):
    def dependency(user: CurrentUser) -> AdminUser:
        role_names = {role.name for role in user.roles}
        if (
            not user.is_super_admin
            and "Master Admin" not in role_names
            and "Admin" not in role_names
            and role_names.isdisjoint(allowed_roles)
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return user

    return dependency


AdminOnly = Annotated[AdminUser, Depends(role_guard("Admin"))]
MembershipManager = Annotated[
    AdminUser,
    Depends(role_guard("Membership Approver")),
]
