import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import (
    DoctorPatientLink,
    LinkToken,
    Medicine,
    SeverityLevel,
    SymptomLog,
    User,
    UserRole,
)
from app.schemas import (
    LinkClaimRequest,
    LinkClaimResponse,
    LinkedPatientOut,
    LinkGenerateResponse,
)
from app.security import (
    create_link_jwt,
    decode_link_jwt,
    generate_exchange_code,
    hash_exchange_code,
    require_role,
    verify_exchange_code,
)
from app.services.audit import log_audit_event

router = APIRouter(prefix="/api/links", tags=["links"])


@router.post("/generate", response_model=LinkGenerateResponse)
def generate_link_qr(
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    if not patient.patient_hash:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Patient account is missing patient_hash.",
        )

    settings = get_settings()
    now = datetime.now(timezone.utc)
    # Clean up expired unused link tokens older than 1 hour
    cutoff = now - timedelta(hours=1)
    db.execute(
        delete(LinkToken).where(
            LinkToken.used_at.is_(None),
            LinkToken.expires_at < cutoff,
        )
    )

    nonce = secrets.token_urlsafe(16)
    expires_at = now + timedelta(minutes=settings.LINK_TOKEN_EXPIRE_MINUTES)
    exchange_code = generate_exchange_code()
    signed_token = create_link_jwt(patient.patient_hash, nonce, expires_at)

    record = LinkToken(
        patient_id=patient.id,
        patient_hash=patient.patient_hash,
        signed_token=signed_token,
        exchange_code_hash=hash_exchange_code(exchange_code),
        expires_at=expires_at,
        used_at=None,
    )
    db.add(record)

    log_audit_event(
        db,
        actor_id=patient.id,
        actor_role=patient.role.value,
        action="links.qr_generated",
        target_patient_hash=patient.patient_hash,
        metadata={"expires_at": expires_at.isoformat()},
    )
    db.commit()

    return LinkGenerateResponse(
        signed_token=signed_token,
        exchange_code=exchange_code,
        patient_hash=patient.patient_hash,
        expires_at=expires_at,
    )


@router.post("/claim", response_model=LinkClaimResponse)
def claim_link_qr(
    payload: LinkClaimRequest,
    doctor: User = Depends(require_role([UserRole.doctor])),
    db: Session = Depends(get_db),
):
    # 1. Verify JWT signature & expiration
    decoded = decode_link_jwt(payload.signed_token.strip())
    token_patient_hash = decoded.get("patient_hash")

    # 2. Lookup stored single-use link token
    token_row = db.scalar(
        select(LinkToken).where(LinkToken.signed_token == payload.signed_token.strip())
    )
    if token_row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="QR link token not found.",
        )
    if token_row.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="QR link token has already been used.",
        )
    now = datetime.now(timezone.utc)
    expires_at = (
        token_row.expires_at
        if token_row.expires_at.tzinfo is not None
        else token_row.expires_at.replace(tzinfo=timezone.utc)
    )
    if expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="QR link token has expired.",
        )
    if token_row.patient_hash != token_patient_hash:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Token patient_hash mismatch.",
        )

    # 3. Verify 6-digit exchange code (lock out after 5 failed attempts)
    if token_row.failed_attempts >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="QR token locked after too many invalid attempts. Ask the patient for a new QR code.",
        )

    if not verify_exchange_code(payload.exchange_code, token_row.exchange_code_hash):
        token_row.failed_attempts += 1
        if token_row.failed_attempts >= 5:
            token_row.used_at = now
        log_audit_event(
            db,
            actor_id=doctor.id,
            actor_role=doctor.role.value,
            action="links.claim_failed_code",
            target_patient_hash=token_row.patient_hash,
            metadata={"failed_attempts": token_row.failed_attempts},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid 6-digit exchange code.",
        )

    patient = db.get(User, token_row.patient_id)
    if patient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient account not found.",
        )

    # 4. Create or confirm link
    existing_link = db.scalar(
        select(DoctorPatientLink).where(
            DoctorPatientLink.doctor_id == doctor.id,
            DoctorPatientLink.patient_id == patient.id,
        )
    )
    if existing_link is None:
        existing_link = DoctorPatientLink(
            doctor_id=doctor.id,
            patient_id=patient.id,
            patient_hash=token_row.patient_hash,
            linked_at=now,
        )
        db.add(existing_link)

    token_row.used_at = now
    log_audit_event(
        db,
        actor_id=doctor.id,
        actor_role=doctor.role.value,
        action="links.claimed",
        target_patient_hash=token_row.patient_hash,
        metadata={"doctor_username": doctor.username},
    )
    db.commit()

    return LinkClaimResponse(
        status="linked",
        patient_hash=token_row.patient_hash,
        patient_name=patient.full_name,
        linked_at=existing_link.linked_at,
    )


@router.get("/patients", response_model=list[LinkedPatientOut])
def list_linked_patients(
    doctor: User = Depends(require_role([UserRole.doctor])),
    db: Session = Depends(get_db),
):
    links = db.scalars(
        select(DoctorPatientLink)
        .where(DoctorPatientLink.doctor_id == doctor.id)
        .order_by(DoctorPatientLink.linked_at.desc())
    ).all()

    results: list[LinkedPatientOut] = []
    for link in links:
        patient = db.get(User, link.patient_id)
        if patient is None:
            continue
        meds = db.scalars(
            select(Medicine).where(
                Medicine.patient_hash == link.patient_hash, Medicine.active.is_(True)
            )
        ).all()
        logs = db.scalars(
            select(SymptomLog)
            .where(SymptomLog.patient_hash == link.patient_hash)
            .order_by(SymptomLog.created_at.desc())
            .limit(30)
        ).all()

        highest = "Low"
        flagged_count = 0
        for log in logs:
            if log.triage_severity == SeverityLevel.High:
                highest = "High"
                flagged_count += 1
            elif log.triage_severity == SeverityLevel.Medium:
                if highest != "High":
                    highest = "Medium"
                flagged_count += 1

        results.append(
            LinkedPatientOut(
                patient_hash=link.patient_hash,
                full_name=patient.full_name,
                emergency_contact_phone=patient.emergency_contact_phone,
                linked_at=link.linked_at,
                highest_severity=highest,  # type: ignore[arg-type]
                active_medicines=[
                    {
                        "name": m.name,
                        "dosage": m.dosage,
                        "lastDoseChangeDate": (
                            m.last_dose_change_date.isoformat()
                            if m.last_dose_change_date
                            else None
                        ),
                    }
                    for m in meds
                ],
                flagged_logs_count=flagged_count,
            )
        )

    rank = {"High": 3, "Medium": 2, "Low": 1}
    results.sort(key=lambda r: rank.get(r.highest_severity, 0), reverse=True)
    return results


@router.delete("/{patient_hash}", status_code=status.HTTP_200_OK)
def revoke_link(
    patient_hash: str,
    user: User = Depends(require_role([UserRole.patient, UserRole.doctor])),
    db: Session = Depends(get_db),
):
    if user.role == UserRole.patient:
        if user.patient_hash != patient_hash:
            raise HTTPException(status_code=403, detail="Cannot revoke another patient's link.")
        links = db.scalars(
            select(DoctorPatientLink).where(DoctorPatientLink.patient_hash == patient_hash)
        ).all()
    else:
        links = db.scalars(
            select(DoctorPatientLink).where(
                DoctorPatientLink.doctor_id == user.id,
                DoctorPatientLink.patient_hash == patient_hash,
            )
        ).all()

    if not links:
        raise HTTPException(status_code=404, detail="Link not found.")

    for link in links:
        db.delete(link)
    log_audit_event(
        db,
        actor_id=user.id,
        actor_role=user.role.value,
        action="links.revoked",
        target_patient_hash=patient_hash,
        metadata={"count": len(links)},
    )
    db.commit()
    return {"status": "revoked", "removed": len(links)}


@router.delete("/doctor/{doctor_id}", status_code=status.HTTP_200_OK)
def revoke_specific_doctor_link(
    doctor_id: str,
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    import uuid as _uuid

    try:
        doc_uuid = _uuid.UUID(doctor_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid doctor_id.") from exc

    link = db.scalar(
        select(DoctorPatientLink).where(
            DoctorPatientLink.patient_id == patient.id,
            DoctorPatientLink.doctor_id == doc_uuid,
        )
    )
    if link is None:
        raise HTTPException(status_code=404, detail="Doctor link not found.")

    db.delete(link)
    log_audit_event(
        db,
        actor_id=patient.id,
        actor_role=patient.role.value,
        action="links.doctor_revoked",
        target_patient_hash=patient.patient_hash,
        metadata={"doctor_id": doctor_id},
    )
    db.commit()
    return {"status": "revoked", "doctor_id": doctor_id}
