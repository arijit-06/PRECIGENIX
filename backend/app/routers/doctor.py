from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    DoctorPatientLink,
    DoctorReview,
    DoctorReviewAction,
    Medicine,
    SeverityLevel,
    SymptomLog,
    SymptomLogType,
    User,
    UserRole,
)
from app.schemas import (
    DoctorNoteCreate,
    DoctorReviewRequest,
    DoctorReviewResponse,
    PatientMedicineOut,
    PatientSummaryOut,
    PatientSymptomLogOut,
)
from app.security import require_role
from app.services.audit import log_audit_event
from app.services.llm import run_doctor_review_llm

router = APIRouter(prefix="/api", tags=["doctor"])


def _verify_doctor_link(db: Session, doctor: User, patient_hash: str) -> DoctorPatientLink:
    link = db.scalar(
        select(DoctorPatientLink).where(
            DoctorPatientLink.doctor_id == doctor.id,
            DoctorPatientLink.patient_hash == patient_hash,
        )
    )
    if link is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not linked to this patient. Ask the patient to share their QR link code.",
        )
    return link


@router.get("/doctor/patients/{patient_hash}/summary", response_model=PatientSummaryOut)
def get_linked_patient_summary(
    patient_hash: str,
    doctor: User = Depends(require_role([UserRole.doctor])),
    db: Session = Depends(get_db),
):
    link = _verify_doctor_link(db, doctor, patient_hash)
    patient = db.get(User, link.patient_id)
    if patient is None:
        raise HTTPException(status_code=404, detail="Patient not found.")

    meds = db.scalars(
        select(Medicine).where(
            Medicine.patient_hash == patient_hash, Medicine.active.is_(True)
        )
    ).all()
    logs = db.scalars(
        select(SymptomLog)
        .where(SymptomLog.patient_hash == patient_hash)
        .order_by(SymptomLog.created_at.desc())
        .limit(50)
    ).all()
    reviews = db.scalars(
        select(DoctorReview)
        .where(DoctorReview.patient_hash == patient_hash)
        .order_by(DoctorReview.created_at.desc())
        .limit(20)
    ).all()

    return PatientSummaryOut(
        patient_hash=patient_hash,
        full_name=patient.full_name,
        medicines=[
            PatientMedicineOut(
                id=m.id,
                name=m.name,
                dosage=m.dosage,
                schedule_time=m.schedule_time,
                meal_timing=m.meal_timing,
                last_dose_change_date=m.last_dose_change_date,
            )
            for m in meds
        ],
        symptom_logs=[
            PatientSymptomLogOut(
                id=l.id,
                symptoms=l.symptoms or [],
                free_text=l.free_text,
                user_severity=l.user_severity,
                triage_severity=l.triage_severity.value,  # type: ignore[arg-type]
                is_hard_red_flag=l.is_hard_red_flag,
                is_repeated_pattern=l.is_repeated_pattern,
                pattern_summary=l.pattern_summary,
                doctor_summary=l.doctor_summary,
                log_type=l.log_type.value,
                created_at=l.created_at,
            )
            for l in logs
        ],
        reviews=[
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
    )


@router.post("/doctor-review", response_model=DoctorReviewResponse)
async def doctor_review(
    payload: DoctorReviewRequest,
    doctor: User = Depends(require_role([UserRole.doctor])),
    db: Session = Depends(get_db),
):
    # Resolve target patient strictly via doctor_patient_links
    target_hash = payload.patient_hash
    if target_hash:
        link = _verify_doctor_link(db, doctor, target_hash)
    else:
        link = db.scalar(
            select(DoctorPatientLink)
            .where(DoctorPatientLink.doctor_id == doctor.id)
            .order_by(DoctorPatientLink.linked_at.desc())
        )
        if link is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No linked patients found. Scan a patient QR code to link first.",
            )
        target_hash = link.patient_hash

    patient = db.get(User, link.patient_id)
    patient_name = patient.full_name if patient else payload.patientName or "Patient"

    db_meds = db.scalars(
        select(Medicine).where(
            Medicine.patient_hash == target_hash, Medicine.active.is_(True)
        )
    ).all()
    db_logs = db.scalars(
        select(SymptomLog)
        .where(
            SymptomLog.patient_hash == target_hash,
            SymptomLog.log_type == SymptomLogType.checkin,
            SymptomLog.triage_severity.in_([SeverityLevel.Medium, SeverityLevel.High]),
        )
        .order_by(SymptomLog.created_at.desc())
        .limit(20)
    ).all()

    meds_ctx = [
        {
            "name": m.name,
            "dosage": m.dosage,
            "lastDoseChangeDate": (
                m.last_dose_change_date.isoformat() if m.last_dose_change_date else None
            ),
        }
        for m in db_meds
    ]

    logs_ctx = [
        {
            "date": l.created_at.date().isoformat(),
            "symptoms": l.symptoms or [],
            "severity": l.triage_severity.value,
            "doctorSummary": l.doctor_summary,
        }
        for l in db_logs
    ]

    result, used_llm = await run_doctor_review_llm(
        patient_name=patient_name,
        active_medicines=meds_ctx,
        flagged_logs=logs_ctx,
    )

    action_enum = DoctorReviewAction(result.action)
    review_row = DoctorReview(
        patient_hash=target_hash,
        doctor_id=doctor.id,
        action=action_enum,
        clinical_note=result.clinicalNote,
        message_to_patient=result.messageToPatient,
        is_simulated_doctor=True,
    )
    db.add(review_row)
    log_audit_event(
        db,
        actor_id=doctor.id,
        actor_role=doctor.role.value,
        action="doctor_review.completed",
        target_patient_hash=target_hash,
        metadata={"review_action": result.action, "used_llm": used_llm},
    )
    db.commit()

    return result


@router.post("/doctor/notes", status_code=status.HTTP_201_CREATED)
def create_doctor_note(
    payload: DoctorNoteCreate,
    doctor: User = Depends(require_role([UserRole.doctor])),
    db: Session = Depends(get_db),
):
    _verify_doctor_link(db, doctor, payload.patient_hash)
    review_row = DoctorReview(
        patient_hash=payload.patient_hash,
        doctor_id=doctor.id,
        action=DoctorReviewAction(payload.action),
        clinical_note=payload.clinical_note.strip(),
        message_to_patient=payload.message_to_patient.strip(),
        is_simulated_doctor=False,
    )
    db.add(review_row)
    log_audit_event(
        db,
        actor_id=doctor.id,
        actor_role=doctor.role.value,
        action="doctor.note_sent",
        target_patient_hash=payload.patient_hash,
        metadata={"review_action": payload.action},
    )
    db.commit()
    return {
        "id": str(review_row.id),
        "action": review_row.action.value,
        "messageToPatient": review_row.message_to_patient,
        "createdAt": review_row.created_at.isoformat(),
    }
