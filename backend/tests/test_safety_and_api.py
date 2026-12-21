"""Unit tests for deterministic red flags, pattern detection, and post-LLM safety filters."""
from app.schemas import DoctorReviewResponse, TriageResponse
from app.services.llm import (
    MANDATORY_SAFETY_LINE,
    _enforce_doctor_review_safety,
    _enforce_triage_safety,
    compute_repeated_pattern,
    detect_hard_red_flags,
)


def test_hard_red_flags_detected():
    assert "chest pain" in detect_hard_red_flags(["Pain"], "Sharp chest pain now")
    assert "shortness of breath" in detect_hard_red_flags([], "having shortness of breath")
    assert detect_hard_red_flags(["Headache"], "mild dull ache") == []


def test_deterministic_repeated_pattern_same_symptom_only():
    meds = [{"name": "Telma", "dosage": "40mg", "lastDoseChangeDate": "2026-12-15"}]
    logs = [
        {"date": "2026-12-16", "symptoms": ["Headache"], "severity": "Low"},
        {"date": "2026-12-18", "symptoms": ["Headache"], "severity": "Low"},
    ]
    is_rep, sym, summary, count = compute_repeated_pattern(["Nausea"], meds, logs)
    assert is_rep is False
    assert sym is None
    assert summary is None
    assert count == 0

    is_rep2, sym2, summary2, count2 = compute_repeated_pattern(["Headache"], meds, logs)
    assert is_rep2 is True
    assert sym2 == "Headache"
    assert count2 == 3
    assert summary2 is not None and "Telma 40mg" in summary2


def test_triage_safety_strips_banned_dosing_advice():
    raw = TriageResponse(
        severity="Low",
        isHardRedFlag=True,
        isRepeatedPattern=True,
        patternSummary="hallucinated",
        doctorSummary="Please reduce your dose by half and adjust treatment plan.",
        patientMessage="You should skip your dose tomorrow if you feel dizzy.",
    )
    safe = _enforce_triage_safety(
        raw,
        user_severity="Mild",
        is_repeated=False,
        pattern_summary=None,
    )
    assert safe.isHardRedFlag is False
    assert safe.isRepeatedPattern is False
    assert safe.patternSummary is None
    assert "skip" not in safe.patientMessage.lower()
    assert MANDATORY_SAFETY_LINE in safe.patientMessage
    assert "reduce" not in safe.doctorSummary.lower()


def test_triage_safety_clamps_severe_to_high():
    raw = TriageResponse(
        severity="Low",
        isHardRedFlag=False,
        isRepeatedPattern=False,
        patternSummary=None,
        doctorSummary="Logged.",
        patientMessage="Okay.",
    )
    safe = _enforce_triage_safety(
        raw,
        user_severity="Severe",
        is_repeated=False,
        pattern_summary=None,
    )
    assert safe.severity == "High"


def test_doctor_review_safety_aligns_action_and_blocks_dosing():
    raw = DoctorReviewResponse(
        action="Send Note",
        clinicalNote="Recommend bringing patient in for an earlier visit to adjust your dose.",
        messageToPatient="Stop your tablet until your visit.",
        isSimulatedDoctor=True,
    )
    safe = _enforce_doctor_review_safety(raw)
    assert safe.action == "Request Earlier Visit"
    assert "stop your tablet" not in safe.messageToPatient.lower()
    assert MANDATORY_SAFETY_LINE in safe.messageToPatient
