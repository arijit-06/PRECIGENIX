from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Medicine,
    SeverityLevel,
    SymptomLog,
    SymptomLogType,
    User,
    UserRole,
)
from app.schemas import TriageRequest, TriageResponse
from app.security import require_role
from app.services.audit import log_audit_event
from app.services.llm import detect_hard_red_flags, run_triage_llm

router = APIRouter(prefix="/api", tags=["triage"])


@router.post("/triage", response_model=TriageResponse)
async def triage_checkin(
    payload: TriageRequest,
    patient: User = Depends(require_role([UserRole.patient])),
    db: Session = Depends(get_db),
):
    if not patient.patient_hash:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Patient account is missing patient_hash.",
        )

    p_hash = patient.patient_hash

    # Step 1: Hard deterministic red-flag check (ALWAYS bypasses LLM)
    red_flags = detect_hard_red_flags(payload.symptoms, payload.freeText)
    if red_flags:
        flag_str = ", ".join(red_flags)
        sym_str = "; ".join([*payload.symptoms, payload.freeText.strip()]).strip("; ")
        result = TriageResponse(
            severity="High",
            isHardRedFlag=True,
            isRepeatedPattern=False,
            patternSummary=None,
            doctorSummary=f"URGENT RED FLAG ({flag_str}): Patient reported {sym_str}.",
            patientMessage=(
                "Please seek immediate medical attention. Continue your dose as prescribed "
                "unless a doctor tells you otherwise—never change your dose on your own."
            ),
        )
        log_row = SymptomLog(
            patient_hash=p_hash,
            symptoms=payload.symptoms,
            free_text=payload.freeText.strip(),
            user_severity=payload.userSeverity,
            triage_severity=SeverityLevel.High,
            is_hard_red_flag=True,
            is_repeated_pattern=False,
            pattern_summary=None,
            doctor_summary=result.doctorSummary,
            patient_message=result.patientMessage,
            log_type=SymptomLogType.checkin,
        )
        db.add(log_row)
        log_audit_event(
            db,
            actor_id=patient.id,
            actor_role=patient.role.value,
            action="triage.hard_red_flag",
            target_patient_hash=p_hash,
            metadata={"red_flags": red_flags, "symptoms": payload.symptoms},
        )
        db.commit()
        return result

    # Step 2: Query active medicines + last 14 days of symptom logs from Postgres
    db_meds = db.scalars(
        select(Medicine).where(
            Medicine.patient_hash == p_hash, Medicine.active.is_(True)
        )
    ).all()
    since_dt = datetime.now(timezone.utc) - timedelta(days=14)
    db_logs = db.scalars(
        select(SymptomLog)
        .where(
            SymptomLog.patient_hash == p_hash,
            SymptomLog.log_type == SymptomLogType.checkin,
            SymptomLog.created_at >= since_dt,
        )
        .order_by(SymptomLog.created_at.desc())
    ).all()

    active_meds_ctx = (
        [
            {
                "name": m.name,
                "dosage": m.dosage,
                "lastDoseChangeDate": (
                    m.last_dose_change_date.isoformat()
                    if m.last_dose_change_date
                    else None
                ),
            }
            for m in db_meds
        ]
        if db_meds
        else [m.model_dump() for m in payload.activeMedicines]
    )

    recent_logs_ctx = [
        {
            "date": l.created_at.date().isoformat(),
            "symptoms": l.symptoms or [],
            "severity": l.triage_severity.value,
        }
        for l in db_logs
    ]

    # Step 3 & 4: Call LLM Endpoint #1 (with safe deterministic fallback if no API key)
    result, used_llm = await run_triage_llm(
        symptoms=payload.symptoms,
        free_text=payload.freeText.strip(),
        user_severity=payload.userSeverity,
        active_medicines=active_meds_ctx,
        recent_logs=recent_logs_ctx,
    )

    severity_enum = SeverityLevel(result.severity)
    log_row = SymptomLog(
        patient_hash=p_hash,
        symptoms=payload.symptoms,
        free_text=payload.freeText.strip(),
        user_severity=payload.userSeverity,
        triage_severity=severity_enum,
        is_hard_red_flag=result.isHardRedFlag,
        is_repeated_pattern=result.isRepeatedPattern,
        pattern_summary=result.patternSummary,
        doctor_summary=result.doctorSummary,
        patient_message=result.patientMessage,
        log_type=SymptomLogType.checkin,
    )
    db.add(log_row)
    log_audit_event(
        db,
        actor_id=patient.id,
        actor_role=patient.role.value,
        action="triage.completed",
        target_patient_hash=p_hash,
        metadata={
            "severity": result.severity,
            "is_repeated_pattern": result.isRepeatedPattern,
            "used_llm": used_llm,
        },
    )
    db.commit()
    return result
