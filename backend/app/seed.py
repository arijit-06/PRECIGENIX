import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import (
    DoseChange,
    Medicine,
    SeverityLevel,
    SymptomLog,
    SymptomLogType,
    User,
    UserRole,
)
from app.security import generate_patient_hash, hash_password


def _ensure_user(
    db: Session,
    username: str,
    password: str,
    full_name: str,
    role: UserRole,
    emergency_contact_phone: str | None = None,
) -> tuple[User, bool]:
    existing = db.scalar(select(User).where(User.username == username))
    if existing is not None:
        return existing, False

    user_id = uuid.uuid4()
    patient_hash = (
        generate_patient_hash(user_id, full_name)
        if role == UserRole.patient
        else None
    )
    user = User(
        id=user_id,
        username=username,
        password_hash=hash_password(password),
        full_name=full_name,
        role=role,
        patient_hash=patient_hash,
        emergency_contact_phone=emergency_contact_phone,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user, True


def seed_database(db: Session) -> None:
    """Idempotently seed default demo accounts and Arun Sarkar's baseline data."""
    _ensure_user(db, "admin", "admin", "System Administrator", UserRole.admin)
    patient_user, created_patient = _ensure_user(
        db,
        "patient",
        "patient",
        "Arun Sarkar",
        UserRole.patient,
        emergency_contact_phone="+91 98765 43210",
    )
    _ensure_user(db, "doctor", "doctor", "Dr. Meera Sen", UserRole.doctor)

    if created_patient and patient_user.patient_hash:
        p_hash = patient_user.patient_hash
        dose_change_date = date.today() - timedelta(days=7)

        telma = Medicine(
            patient_hash=p_hash,
            name="Telma",
            dosage="40mg",
            schedule_time="08:00",
            meal_timing="After Breakfast",
            last_dose_change_date=dose_change_date,
            active=True,
        )
        metformin = Medicine(
            patient_hash=p_hash,
            name="Metformin",
            dosage="500mg",
            schedule_time="21:00",
            meal_timing="After Dinner",
            last_dose_change_date=None,
            active=True,
        )
        db.add_all([telma, metformin])
        db.flush()

        db.add(
            DoseChange(
                medicine_id=telma.id,
                patient_hash=p_hash,
                old_dosage="20mg",
                new_dosage="40mg",
                changed_at=datetime.now(timezone.utc) - timedelta(days=7),
            )
        )

        # Baseline symptom logs matching v1 demo narrative
        now = datetime.now(timezone.utc)
        db.add_all(
            [
                SymptomLog(
                    patient_hash=p_hash,
                    symptoms=["Headache"],
                    free_text="Mild dull headache about an hour after morning tablet.",
                    user_severity="Mild",
                    triage_severity=SeverityLevel.Low,
                    is_hard_red_flag=False,
                    is_repeated_pattern=False,
                    doctor_summary="Mild discomfort logged: Headache (post morning dose).",
                    patient_message="Logged for your doctor. Continue your dose as prescribed. Never change your dose without asking your doctor.",
                    log_type=SymptomLogType.checkin,
                    created_at=now - timedelta(days=5),
                ),
                SymptomLog(
                    patient_hash=p_hash,
                    symptoms=["Headache", "Tiredness"],
                    free_text="Light headache and felt sluggish before lunch.",
                    user_severity="Mild",
                    triage_severity=SeverityLevel.Low,
                    is_hard_red_flag=False,
                    is_repeated_pattern=False,
                    doctor_summary="Mild discomfort logged: Headache, Tiredness.",
                    patient_message="Logged for your doctor. Continue your dose as prescribed. Never change your dose without asking your doctor.",
                    log_type=SymptomLogType.checkin,
                    created_at=now - timedelta(days=3),
                ),
                SymptomLog(
                    patient_hash=p_hash,
                    symptoms=["Headache"],
                    free_text="Same mild headache again in the morning.",
                    user_severity="Mild",
                    triage_severity=SeverityLevel.Medium,
                    is_hard_red_flag=False,
                    is_repeated_pattern=True,
                    pattern_summary="Headache reported 3 times in 6 days since Telma 40mg dose change",
                    doctor_summary="Repeated pattern: Headache reported 3 times in 6 days since Telma 40mg dose change.",
                    patient_message="This discomfort has been flagged for your doctor. Consider contacting the clinic; continue your dose as prescribed and never change your dose without asking your doctor.",
                    log_type=SymptomLogType.checkin,
                    created_at=now - timedelta(days=2),
                ),
                SymptomLog(
                    patient_hash=p_hash,
                    symptoms=[],
                    free_text="",
                    triage_severity=SeverityLevel.Low,
                    doctor_summary="Missed night dose: Metformin 500mg.",
                    patient_message="Logged as missed.",
                    log_type=SymptomLogType.missed,
                    created_at=now - timedelta(days=1),
                ),
                *[
                    SymptomLog(
                        patient_hash=p_hash,
                        symptoms=[],
                        free_text="",
                        triage_severity=SeverityLevel.Low,
                        doctor_summary="Dose taken: Telma 40mg (Morning).",
                        patient_message="Logged as taken.",
                        log_type=SymptomLogType.taken,
                        created_at=now - timedelta(days=d, hours=4),
                    )
                    for d in range(1, 7)
                ],
                *[
                    SymptomLog(
                        patient_hash=p_hash,
                        symptoms=[],
                        free_text="",
                        triage_severity=SeverityLevel.Low,
                        doctor_summary="Dose taken: Metformin 500mg (Night).",
                        patient_message="Logged as taken.",
                        log_type=SymptomLogType.taken,
                        created_at=now - timedelta(days=d, hours=1),
                    )
                    for d in range(2, 7)
                ],
            ]
        )

    db.commit()


if __name__ == "__main__":
    import sys

    with SessionLocal() as session:
        if "--reset" in sys.argv:
            from sqlalchemy import delete
            from app.models import (
                AuditLog,
                DoctorPatientLink,
                DoctorReview,
                LinkToken,
            )

            session.execute(delete(AuditLog))
            session.execute(delete(DoctorReview))
            session.execute(delete(SymptomLog))
            session.execute(delete(DoseChange))
            session.execute(delete(Medicine))
            session.execute(delete(LinkToken))
            session.execute(delete(DoctorPatientLink))
            session.execute(delete(User))
            session.commit()
            print("Cleared existing demo data.")

        seed_database(session)
        print("Seed completed successfully.")
