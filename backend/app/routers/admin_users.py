"""Administrator, role creation and role assignment endpoints."""

import json
from datetime import date

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from ..dependencies import CurrentUser, Database
from ..models import AdminUser, Member, Role, user_roles
from ..schemas import AdminUserCreate, AdminUserView, RoleAssignment, RoleCreate, RoleView
from ..security import hash_password

router = APIRouter(prefix="/admin", tags=["admin users"])


def role_view(role: Role, db: Database) -> dict:
    assigned_count = (
        db.scalar(select(func.count()).select_from(user_roles).where(user_roles.c.role_id == role.id)) or 0
    )
    return {
        "id": role.id,
        "name": role.name,
        "description": role.description,
        "is_system": role.is_system,
        "permissions": role.permissions,
        "approval_scopes": role.approval_scopes,
        "max_assignments": role.max_assignments,
        "assigned_count": assigned_count,
    }


def require_senior(user: AdminUser) -> None:
    if not user.is_master_admin:
        raise HTTPException(status_code=403, detail="Super Admin or Master Admin access is required")


def linked_member(user: AdminUser, db: Database) -> Member | None:
    emails = [value for value in {user.username, user.secondary_email} if value]
    return (
        db.scalar(select(Member).where(Member.email.in_(emails), Member.is_deleted.is_(False)))
        if emails
        else None
    )


def user_view(user: AdminUser, db: Database) -> dict:
    member = linked_member(user, db)
    active = bool(member and member.is_active and member.end_date >= date.today())
    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.full_name,
        "display_name": user.display_name,
        "preferred_name": user.preferred_name,
        "mobile": user.mobile,
        "secondary_email": user.secondary_email,
        "is_super_admin": user.is_super_admin,
        "is_master_admin": user.is_master_admin,
        "roles": [role_view(role, db) for role in user.roles],
        "permissions": user.permissions,
        "approval_scopes": user.approval_scopes,
        "membership_id": member.membership_id if member else "",
        "membership_end_date": member.end_date.isoformat() if member else "",
        "membership_status": "active"
        if active
        else "deactivated"
        if member and not member.is_active
        else "expired"
        if member
        else "not_linked",
        "role_eligible": user.is_super_admin or active,
    }


@router.get("/users", response_model=list[AdminUserView])
def list_users(current: CurrentUser, db: Database) -> list[dict]:
    require_senior(current)
    return [
        user_view(user, db)
        for user in db.scalars(select(AdminUser).order_by(AdminUser.full_name, AdminUser.username)).unique()
    ]


@router.post("/users", response_model=AdminUserView, status_code=status.HTTP_201_CREATED)
def create_user(payload: AdminUserCreate, current: CurrentUser, db: Database) -> dict:
    require_senior(current)
    username = str(payload.username).lower()
    existing = db.scalar(select(AdminUser).where(AdminUser.username == username))
    if existing:
        if linked_member(existing, db):
            existing.full_name = payload.full_name
            existing.password_hash = hash_password(payload.password)
            db.commit()
            db.refresh(existing)
            return user_view(existing, db)
        raise HTTPException(status_code=409, detail="A user with this email already exists")
    user = AdminUser(
        username=username, full_name=payload.full_name, password_hash=hash_password(payload.password)
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user_view(user, db)


@router.put("/users/{user_id}/roles", response_model=AdminUserView)
def assign_roles(
    user_id: int,
    payload: RoleAssignment,
    current: CurrentUser,
    db: Database,
) -> dict:
    require_senior(current)
    user = db.get(AdminUser, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    roles = (
        list(db.scalars(select(Role).where(Role.id.in_(payload.role_ids), Role.is_deleted.is_(False))))
        if payload.role_ids
        else []
    )
    if len(roles) != len(set(payload.role_ids)):
        raise HTTPException(status_code=400, detail="One or more roles do not exist")
    member = linked_member(user, db)
    if (
        roles
        and not user.is_super_admin
        and (not member or not member.is_active or member.end_date < date.today())
    ):
        raise HTTPException(
            status_code=409, detail="Roles can only be assigned to an approved active GNSRL member"
        )
    if any(role.name == "Master Admin" for role in roles) and not current.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the Super Admin can appoint a Master Admin")
    current_ids = {role.id for role in user.roles}
    for role in roles:
        if role.id in current_ids or role.max_assignments <= 0:
            continue
        count = (
            db.scalar(select(func.count()).select_from(user_roles).where(user_roles.c.role_id == role.id))
            or 0
        )
        if count >= role.max_assignments:
            raise HTTPException(status_code=409, detail="Role Limit Exhausted")
    user.roles = roles
    db.commit()
    db.refresh(user)
    return user_view(user, db)


@router.get("/roles", response_model=list[RoleView])
def list_roles(current: CurrentUser, db: Database) -> list[dict]:
    require_senior(current)
    return [
        role_view(role, db)
        for role in db.scalars(select(Role).where(Role.is_deleted.is_(False)).order_by(Role.name))
    ]


@router.post("/roles", response_model=RoleView, status_code=status.HTTP_201_CREATED)
def create_role(payload: RoleCreate, current: CurrentUser, db: Database) -> dict:
    if not current.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the Super Admin can create roles")
    existing = db.scalar(select(Role).where(Role.name == payload.name))
    if existing and not existing.is_deleted:
        raise HTTPException(status_code=409, detail="Role name already exists")
    role = existing or Role(name=payload.name)
    role.description = payload.description
    role.permissions_json = json.dumps(payload.permissions)
    role.approval_scopes_json = json.dumps(payload.approval_scopes)
    role.max_assignments = max(1, payload.max_assignments)
    role.is_deleted = False
    if not existing:
        db.add(role)
    db.commit()
    db.refresh(role)
    return role_view(role, db)


@router.put("/roles/{role_id}", response_model=RoleView)
def update_role(role_id: int, payload: RoleCreate, current: CurrentUser, db: Database) -> dict:
    if not current.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the Super Admin can change roles")
    role = db.get(Role, role_id)
    if not role or role.is_deleted:
        raise HTTPException(status_code=404, detail="Role not found")
    duplicate = db.scalar(select(Role.id).where(Role.name == payload.name, Role.id != role_id))
    if duplicate:
        raise HTTPException(status_code=409, detail="Role name already exists")
    role.name = payload.name
    role.description = payload.description
    role.permissions_json = json.dumps(sorted(set(payload.permissions)))
    role.approval_scopes_json = json.dumps(sorted(set(payload.approval_scopes)))
    role.max_assignments = payload.max_assignments
    db.commit()
    db.refresh(role)
    return role_view(role, db)


@router.delete("/roles/{role_id}")
def delete_role(role_id: int, current: CurrentUser, db: Database) -> dict[str, int | str]:
    if not current.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the Super Admin can delete roles")
    role = db.get(Role, role_id)
    if not role or role.is_deleted:
        raise HTTPException(status_code=404, detail="Role not found")
    assigned_count = (
        db.scalar(select(func.count()).select_from(user_roles).where(user_roles.c.role_id == role_id)) or 0
    )
    db.execute(user_roles.delete().where(user_roles.c.role_id == role_id))
    role.is_deleted = True
    db.commit()
    return {"status": "deleted", "id": role_id, "removed_assignments": assigned_count}
