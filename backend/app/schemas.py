from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

Severity = Literal["Low", "Medium", "High"]
DoctorAction = Literal["Acknowledge", "Send Note", "Request Earlier Visit"]


# --- Auth ---
class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=64)
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)
    role: Literal["patient", "doctor"] = "patient"
    emergency_contact_phone: str | None = None


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    full_name: str
    role: str
    patient_hash: str | None = None
    emergency_contact_phone: str | None = None
    is_active: bool
    created_at: datetime


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


# --- Admin ---
class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: UUID
    actor_id: UUID | None
    actor_role: str
    action: str
    target_patient_hash: str | None
    metadata: dict = Field(
        default_factory=dict,
        validation_alias="event_metadata",
        serialization_alias="metadata",
    )
    created_at: datetime


# --- Linking (QR + 6-digit code) ---
class LinkGenerateResponse(BaseModel):
    signed_token: str
    exchange_code: str
    patient_hash: str
    expires_at: datetime


class LinkClaimRequest(BaseModel):
    signed_token: str
    exchange_code: str


class LinkedPatientOut(BaseModel):
    patient_hash: str
    full_name: str
    emergency_contact_phone: str | None = None
    linked_at: datetime
    highest_severity: Severity = "Low"
    active_medicines: list[dict] = Field(default_factory=list)
    flagged_logs_count: int = 0


class LinkClaimResponse(BaseModel):
    status: str = "linked"
    patient_hash: str
    patient_name: str
    linked_at: datetime


# --- Triage (Matches v1 TypeScript contract exactly) ---
class MedicineBrief(BaseModel):
    name: str
    dosage: str
    lastDoseChangeDate: str | None = None


class RecentLogBrief(BaseModel):
    date: str
    symptoms: list[str]
    severity: Severity


class TriageRequest(BaseModel):
    patientId: str = ""
    symptoms: list[str] = Field(default_factory=list)
    freeText: str = ""
    userSeverity: Literal["Mild", "Moderate", "Severe"] | None = None
    activeMedicines: list[MedicineBrief] = Field(default_factory=list)
    recentLogs: list[RecentLogBrief] = Field(default_factory=list)


class TriageResponse(BaseModel):
    severity: Severity
    isHardRedFlag: bool
    isRepeatedPattern: bool
    patternSummary: str | None = None
    doctorSummary: str
    patientMessage: str


# --- Doctor Review (Matches v1 TypeScript contract exactly) ---
class FlaggedLogBrief(BaseModel):
    date: str
    symptoms: list[str]
    severity: Severity
    doctorSummary: str


class DoctorReviewRequest(BaseModel):
    patient_hash: str | None = None
    patientName: str = ""
    activeMedicines: list[MedicineBrief] = Field(default_factory=list)
    flaggedLogs: list[FlaggedLogBrief] = Field(default_factory=list)


class DoctorReviewResponse(BaseModel):
    action: DoctorAction
    clinicalNote: str
    messageToPatient: str
    isSimulatedDoctor: Literal[True] = True


# --- Doctor Timeline Summary ---
class PatientMedicineOut(BaseModel):
    id: UUID
    name: str
    dosage: str
    schedule_time: str
    meal_timing: str
    last_dose_change_date: date | None = None


class PatientSymptomLogOut(BaseModel):
    id: UUID
    symptoms: list[str]
    free_text: str
    user_severity: str | None
    triage_severity: Severity
    is_hard_red_flag: bool
    is_repeated_pattern: bool
    pattern_summary: str | None
    doctor_summary: str
    log_type: str
    created_at: datetime


class PatientSummaryOut(BaseModel):
    patient_hash: str
    full_name: str
    medicines: list[PatientMedicineOut]
    symptom_logs: list[PatientSymptomLogOut]
    reviews: list[dict]


# --- Patient Medicines, Adherence & Doctor Notes ---
class MedicineCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    dosage: str = Field(min_length=1, max_length=64)
    schedule_time: str = Field(min_length=4, max_length=16)
    meal_timing: str = Field(min_length=1, max_length=64)


class MedicineUpdate(BaseModel):
    name: str | None = None
    dosage: str | None = None
    schedule_time: str | None = None
    meal_timing: str | None = None
    active: bool | None = None


class DoseChangeCreate(BaseModel):
    new_dosage: str = Field(min_length=1, max_length=64)
    changed_at: date | None = None


class AdherenceCreate(BaseModel):
    medicine_name: str
    dosage: str
    status: Literal["taken", "missed", "backfilled"]
    consumed_at: datetime | None = None
    note: str = ""


class EmergencyAlertRequest(BaseModel):
    summary: str = ""
    contact_phone: str | None = None


class DoctorNoteCreate(BaseModel):
    patient_hash: str
    action: DoctorAction = "Send Note"
    message_to_patient: str = Field(min_length=1, max_length=2000)
    clinical_note: str = ""
