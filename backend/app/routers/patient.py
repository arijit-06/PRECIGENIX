from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from pydantic import BaseModel, Field

from app.database import get_db
from app.models import (
    DoctorPatientLink,
    DoctorReview,
    DoseChange,
    Medicine,
    SeverityLevel,
    SymptomLog,
    SymptomLogType,
    User,
    UserRole,
)
from app.schemas import (
    AdherenceCreate,
    DoseChangeCreate,
    EmergencyAlertRequest,
    MedicineCreate,
    MedicineUpdate,
    PatientMedicineOut,
)
from app.security import hash_password, require_role, verify_password
from app.services.audit import log_audit_event

router = APIRouter(prefix="/api", tags=["patient"])


def _require_patient_hash(patient: User) -> str:
    if not patient.patient_hash:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Patient account is missing patient_hash.",
        )
    return patient.patient_hash


@router.get("/medicines", response_model=list[PatientMedicineOut])
def list_medicines(
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    meds = db.scalars(
        select(Medicine)
        .where(Medicine.patient_hash == p_hash, Medicine.active.is_(True))
        .order_by(Medicine.schedule_time.asc())
    ).all()
    return [
        PatientMedicineOut(
            id=m.id,
            name=m.name,
            dosage=m.dosage,
            schedule_time=m.schedule_time,
            meal_timing=m.meal_timing,
            last_dose_change_date=m.last_dose_change_date,
        )
        for m in meds
    ]


@router.post("/medicines", response_model=PatientMedicineOut, status_code=status.HTTP_201_CREATED)
def create_medicine(
    payload: MedicineCreate,
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    med = Medicine(
        patient_hash=p_hash,
        name=payload.name.strip(),
        dosage=payload.dosage.strip(),
        schedule_time=payload.schedule_time.strip(),
        meal_timing=payload.meal_timing.strip(),
        active=True,
    )
    db.add(med)
    db.flush()
    log_audit_event(
        db,
        actor_id=patient.id,
        actor_role=patient.role.value,
        action="medicine.created",
        target_patient_hash=p_hash,
        metadata={"medicine_id": str(med.id), "name": med.name, "dosage": med.dosage},
    )
    db.commit()
    return PatientMedicineOut(
        id=med.id,
        name=med.name,
        dosage=med.dosage,
        schedule_time=med.schedule_time,
        meal_timing=med.meal_timing,
        last_dose_change_date=med.last_dose_change_date,
    )


@router.patch("/medicines/{medicine_id}", response_model=PatientMedicineOut)
def update_medicine(
    medicine_id: UUID,
    payload: MedicineUpdate,
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    med = db.get(Medicine, medicine_id)
    if med is None or med.patient_hash != p_hash:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    if payload.name is not None:
        med.name = payload.name.strip()
    if payload.dosage is not None:
        med.dosage = payload.dosage.strip()
    if payload.schedule_time is not None:
        med.schedule_time = payload.schedule_time.strip()
    if payload.meal_timing is not None:
        med.meal_timing = payload.meal_timing.strip()
    if payload.active is not None:
        med.active = payload.active
    db.commit()
    return PatientMedicineOut(
        id=med.id,
        name=med.name,
        dosage=med.dosage,
        schedule_time=med.schedule_time,
        meal_timing=med.meal_timing,
        last_dose_change_date=med.last_dose_change_date,
    )


@router.delete("/medicines/{medicine_id}", status_code=status.HTTP_200_OK)
def delete_medicine(
    medicine_id: UUID,
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    med = db.get(Medicine, medicine_id)
    if med is None or med.patient_hash != p_hash:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    med.active = False
    log_audit_event(
        db,
        actor_id=patient.id,
        actor_role=patient.role.value,
        action="medicine.deactivated",
        target_patient_hash=p_hash,
        metadata={"medicine_id": str(med.id), "name": med.name},
    )
    db.commit()
    return {"status": "deactivated", "id": str(medicine_id)}


@router.post("/medicines/{medicine_id}/dose-changes", status_code=status.HTTP_201_CREATED)
def log_dose_change(
    medicine_id: UUID,
    payload: DoseChangeCreate,
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    med = db.get(Medicine, medicine_id)
    if med is None or med.patient_hash != p_hash:
        raise HTTPException(status_code=404, detail="Medicine not found.")

    change_date = payload.changed_at or date.today()
    old_dosage = med.dosage
    med.dosage = payload.new_dosage.strip()
    med.last_dose_change_date = change_date

    dc = DoseChange(
        medicine_id=med.id,
        patient_hash=p_hash,
        old_dosage=old_dosage,
        new_dosage=med.dosage,
        changed_at=datetime.combine(change_date, datetime.min.time(), tzinfo=timezone.utc),
    )
    db.add(dc)
    log_audit_event(
        db,
        actor_id=patient.id,
        actor_role=patient.role.value,
        action="medicine.dose_changed",
        target_patient_hash=p_hash,
        metadata={"name": med.name, "old_dosage": old_dosage, "new_dosage": med.dosage},
    )
    db.commit()
    return {
        "status": "recorded",
        "medicine_id": str(med.id),
        "old_dosage": old_dosage,
        "new_dosage": med.dosage,
        "changed_at": change_date.isoformat(),
    }


@router.post("/adherence", status_code=status.HTTP_201_CREATED)
def record_adherence(
    payload: AdherenceCreate,
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    log_row = SymptomLog(
        patient_hash=p_hash,
        symptoms=[],
        free_text=payload.note.strip(),
        triage_severity=SeverityLevel.Low,
        doctor_summary=f"Dose {payload.status}: {payload.medicine_name} {payload.dosage}.",
        patient_message="Continue your dose as prescribed. Never change your dose without asking your doctor.",
        log_type=SymptomLogType(payload.status),
        created_at=payload.consumed_at or datetime.now(timezone.utc),
    )
    db.add(log_row)
    db.commit()
    return {"id": str(log_row.id), "status": payload.status}


@router.post("/checkins/fine", status_code=status.HTTP_201_CREATED)
def record_feeling_fine(
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    log_row = SymptomLog(
        patient_hash=p_hash,
        symptoms=[],
        free_text="",
        triage_severity=SeverityLevel.Low,
        doctor_summary="Patient checked in: Feeling fine.",
        patient_message="Great to hear! Logged for your doctor. Continue your dose as prescribed. Never change your dose without asking your doctor.",
        log_type=SymptomLogType.checkin,
    )
    db.add(log_row)
    log_audit_event(
        db,
        actor_id=patient.id,
        actor_role=patient.role.value,
        action="checkin.feeling_fine",
        target_patient_hash=p_hash,
    )
    db.commit()
    return {"id": str(log_row.id), "status": "ok"}


@router.get("/patient/notes")
def list_patient_notes(
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    reviews = db.scalars(
        select(DoctorReview)
        .where(DoctorReview.patient_hash == p_hash)
        .order_by(DoctorReview.created_at.desc())
        .limit(20)
    ).all()
    return [
        {
            "id": str(r.id),
            "action": r.action.value,
            "messageToPatient": r.message_to_patient,
            "clinicalNote": r.clinical_note,
            "isSimulatedDoctor": r.is_simulated_doctor,
            "createdAt": r.created_at.isoformat(),
        }
        for r in reviews
    ]


@router.post("/patient/emergency-alert", status_code=status.HTTP_201_CREATED)
def log_emergency_alert(
    payload: EmergencyAlertRequest,
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    log_audit_event(
        db,
        actor_id=patient.id,
        actor_role=patient.role.value,
        action="emergency.contact_alert_simulated",
        target_patient_hash=p_hash,
        metadata={
            "summary": payload.summary[:300],
            "contact_phone": payload.contact_phone or patient.emergency_contact_phone,
        },
    )
    db.commit()
    return {"status": "logged"}


@router.get("/patient/summary")
def get_patient_own_summary(
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    p_hash = _require_patient_hash(patient)
    meds = db.scalars(
        select(Medicine)
        .where(Medicine.patient_hash == p_hash, Medicine.active.is_(True))
        .order_by(Medicine.schedule_time.asc())
    ).all()
    dose_changes = db.scalars(
        select(DoseChange)
        .where(DoseChange.patient_hash == p_hash)
        .order_by(DoseChange.changed_at.desc())
    ).all()
    logs = db.scalars(
        select(SymptomLog)
        .where(SymptomLog.patient_hash == p_hash)
        .order_by(SymptomLog.created_at.desc())
        .limit(60)
    ).all()
    reviews = db.scalars(
        select(DoctorReview)
        .where(DoctorReview.patient_hash == p_hash)
        .order_by(DoctorReview.created_at.desc())
        .limit(20)
    ).all()

    return {
        "patient_hash": p_hash,
        "full_name": patient.full_name,
        "medicines": [
            {
                "id": str(m.id),
                "name": m.name,
                "dosage": m.dosage,
                "schedule_time": m.schedule_time,
                "meal_timing": m.meal_timing,
                "last_dose_change_date": (
                    m.last_dose_change_date.isoformat() if m.last_dose_change_date else None
                ),
            }
            for m in meds
        ],
        "dose_changes": [
            {
                "id": str(dc.id),
                "medicine_id": str(dc.medicine_id),
                "old_dosage": dc.old_dosage,
                "new_dosage": dc.new_dosage,
                "changed_at": dc.changed_at.isoformat(),
            }
            for dc in dose_changes
        ],
        "symptom_logs": [
            {
                "id": str(l.id),
                "symptoms": l.symptoms or [],
                "free_text": l.free_text,
                "user_severity": l.user_severity,
                "triage_severity": l.triage_severity.value,
                "is_hard_red_flag": l.is_hard_red_flag,
                "is_repeated_pattern": l.is_repeated_pattern,
                "pattern_summary": l.pattern_summary,
                "doctor_summary": l.doctor_summary,
                "log_type": l.log_type.value,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ],
        "reviews": [
            {
                "id": str(r.id),
                "action": r.action.value,
                "clinical_note": r.clinical_note,
                "message_to_patient": r.message_to_patient,
                "is_simulated_doctor": r.is_simulated_doctor,
                "created_at": r.created_at.isoformat(),
            }
            for r in reviews
        ],
    }


class PatientProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    emergency_contact_phone: str | None = Field(default=None, max_length=32)
    current_password: str | None = None
    new_password: str | None = Field(default=None, min_length=6, max_length=128)


@router.get("/patient/profile")
def get_patient_profile(
    patient: User = Depends(require_role([UserRole.patient])),
):
    return {
        "id": str(patient.id),
        "username": patient.username,
        "full_name": patient.full_name,
        "patient_hash": patient.patient_hash,
        "emergency_contact_phone": patient.emergency_contact_phone,
        "created_at": patient.created_at.isoformat(),
    }


@router.patch("/patient/profile")
def update_patient_profile(
    payload: PatientProfileUpdate,
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        patient.full_name = payload.full_name.strip()
    if payload.emergency_contact_phone is not None:
        patient.emergency_contact_phone = payload.emergency_contact_phone.strip() or None
    if payload.new_password:
        if not payload.current_password or not verify_password(
            payload.current_password, patient.password_hash
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Current password is incorrect.",
            )
        patient.password_hash = hash_password(payload.new_password)

    log_audit_event(
        db,
        actor_id=patient.id,
        actor_role=patient.role.value,
        action="patient.profile_updated",
        target_patient_hash=patient.patient_hash,
        metadata={"password_changed": bool(payload.new_password)},
    )
    db.commit()
    return {
        "id": str(patient.id),
        "username": patient.username,
        "full_name": patient.full_name,
        "patient_hash": patient.patient_hash,
        "emergency_contact_phone": patient.emergency_contact_phone,
    }


@router.get("/patient/doctors")
def list_patient_linked_doctors(
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    links = db.scalars(
        select(DoctorPatientLink)
        .where(DoctorPatientLink.patient_id == patient.id)
        .order_by(DoctorPatientLink.linked_at.desc())
    ).all()
    results = []
    for link in links:
        doc = db.get(User, link.doctor_id)
        if doc is None:
            continue
        results.append(
            {
                "doctor_id": str(doc.id),
                "full_name": doc.full_name,
                "username": doc.username,
                "linked_at": link.linked_at.isoformat(),
            }
        )
    return results
