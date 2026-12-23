from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog, User, UserRole
from app.schemas import AuditLogOut, UserPublic
from app.security import require_role
from app.services.audit import log_audit_event

router = APIRouter(prefix="/api/admin", tags=["admin"])


class UserStatusUpdate(BaseModel):
    is_active: bool


@router.get("/users", response_model=list[UserPublic])
def list_users(
    _admin: User = Depends(require_role([UserRole.admin])),
    db: Session = Depends(get_db),
):
    users = db.scalars(select(User).order_by(User.created_at.desc())).all()
    return [UserPublic.model_validate(u) for u in users]


@router.patch("/users/{user_id}/status", response_model=UserPublic)
def update_user_status(
    user_id: UUID,
    payload: UserStatusUpdate,
    admin: User = Depends(require_role([UserRole.admin])),
    db: Session = Depends(get_db),
):
    if user_id == admin.id and not payload.is_active:
        raise HTTPException(
            status_code=400, detail="Admin cannot deactivate their own account."
        )
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found.")

    target.is_active = payload.is_active
    log_audit_event(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="admin.user_status_changed",
        target_patient_hash=target.patient_hash,
        metadata={"username": target.username, "is_active": payload.is_active},
    )
    db.commit()
    return UserPublic.model_validate(target)


@router.get("/audit-logs", response_model=list[AuditLogOut])
def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _admin: User = Depends(require_role([UserRole.admin])),
    db: Session = Depends(get_db),
):
    logs = db.scalars(
        select(AuditLog)
        .order_by(AuditLog.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    return [AuditLogOut.model_validate(log) for log in logs]
