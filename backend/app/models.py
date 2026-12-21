import enum
import uuid
from datetime import date, datetime, timezone

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

# Use JSONB on PostgreSQL while keeping compatibility with SQLAlchemy metadata
JSONType = JSON().with_variant(JSONB(), "postgresql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UserRole(str, enum.Enum):
    admin = "admin"
    patient = "patient"
    doctor = "doctor"


class SeverityLevel(str, enum.Enum):
    Low = "Low"
    Medium = "Medium"
    High = "High"


class SymptomLogType(str, enum.Enum):
    taken = "taken"
    missed = "missed"
    backfilled = "backfilled"
    checkin = "checkin"


class DoctorReviewAction(str, enum.Enum):
    Acknowledge = "Acknowledge"
    SendNote = "Send Note"
    RequestEarlierVisit = "Request Earlier Visit"


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        Enum(UserRole, name="user_role_enum"), nullable=False, index=True
    )
    patient_hash: Mapped[str | None] = mapped_column(
        String(32), unique=True, nullable=True, index=True
    )
    emergency_contact_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class DoctorPatientLink(Base):
    __tablename__ = "doctor_patient_links"
    __table_args__ = (
        UniqueConstraint("doctor_id", "patient_id", name="uq_doctor_patient_link"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    doctor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_hash: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    linked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    doctor: Mapped["User"] = relationship("User", foreign_keys=[doctor_id])
    patient: Mapped["User"] = relationship("User", foreign_keys=[patient_id])


class LinkToken(Base):
    __tablename__ = "link_tokens"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    patient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_hash: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    signed_token: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    exchange_code_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class Medicine(Base):
    __tablename__ = "medicines"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    patient_hash: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    dosage: Mapped[str] = mapped_column(String(64), nullable=False)
    schedule_time: Mapped[str] = mapped_column(String(16), nullable=False)  # HH:MM
    meal_timing: Mapped[str] = mapped_column(String(64), nullable=False)
    last_dose_change_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    dose_changes: Mapped[list["DoseChange"]] = relationship(
        "DoseChange", back_populates="medicine", cascade="all, delete-orphan"
    )


class DoseChange(Base):
    __tablename__ = "dose_changes"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    medicine_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_hash: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    old_dosage: Mapped[str] = mapped_column(String(64), nullable=False)
    new_dosage: Mapped[str] = mapped_column(String(64), nullable=False)
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    medicine: Mapped["Medicine"] = relationship("Medicine", back_populates="dose_changes")


class SymptomLog(Base):
    __tablename__ = "symptom_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    patient_hash: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    symptoms: Mapped[list[str]] = mapped_column(JSONType, default=list, nullable=False)
    free_text: Mapped[str] = mapped_column(Text, default="", nullable=False)
    user_severity: Mapped[str | None] = mapped_column(String(16), nullable=True)
    triage_severity: Mapped[SeverityLevel] = mapped_column(
        Enum(SeverityLevel, name="severity_level_enum"), default=SeverityLevel.Low, nullable=False
    )
    is_hard_red_flag: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_repeated_pattern: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pattern_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    doctor_summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    patient_message: Mapped[str] = mapped_column(Text, default="", nullable=False)
    log_type: Mapped[SymptomLogType] = mapped_column(
        Enum(SymptomLogType, name="symptom_log_type_enum"),
        default=SymptomLogType.checkin,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )


class DoctorReview(Base):
    __tablename__ = "doctor_reviews"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    patient_hash: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    doctor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    action: Mapped[DoctorReviewAction] = mapped_column(
        Enum(DoctorReviewAction, name="doctor_review_action_enum", values_callable=lambda obj: [e.value for e in obj]),
        nullable=False,
    )
    clinical_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    message_to_patient: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_simulated_doctor: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    actor_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True, index=True)
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    action: Mapped[str] = mapped_column(String(96), nullable=False, index=True)
    target_patient_hash: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    # Attribute named event_metadata in Python to avoid colliding with SQLAlchemy Base.metadata
    event_metadata: Mapped[dict] = mapped_column("metadata", JSONType, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )
