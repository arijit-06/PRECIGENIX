import uuid
from sqlalchemy.orm import Session

from app.models import AuditLog


def log_audit_event(
    db: Session,
    *,
    actor_id: uuid.UUID | None,
    actor_role: str,
    action: str,
    target_patient_hash: str | None = None,
    metadata: dict | None = None,
) -> AuditLog:
    entry = AuditLog(
        actor_id=actor_id,
        actor_role=actor_role,
        action=action,
        target_patient_hash=target_patient_hash,
        event_metadata=metadata or {},
    )
    db.add(entry)
    return entry
