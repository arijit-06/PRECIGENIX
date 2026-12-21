"""Initial schema for Between Visits v2

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-20
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    user_role_enum = postgresql.ENUM(
        "admin", "patient", "doctor", name="user_role_enum", create_type=False
    )
    severity_level_enum = postgresql.ENUM(
        "Low", "Medium", "High", name="severity_level_enum", create_type=False
    )
    symptom_log_type_enum = postgresql.ENUM(
        "taken", "missed", "backfilled", "checkin", name="symptom_log_type_enum", create_type=False
    )
    doctor_review_action_enum = postgresql.ENUM(
        "Acknowledge",
        "Send Note",
        "Request Earlier Visit",
        name="doctor_review_action_enum",
        create_type=False,
    )

    bind = op.get_bind()
    user_role_enum.create(bind, checkfirst=True)
    severity_level_enum.create(bind, checkfirst=True)
    symptom_log_type_enum.create(bind, checkfirst=True)
    doctor_review_action_enum.create(bind, checkfirst=True)

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("username", sa.String(64), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("role", user_role_enum, nullable=False),
        sa.Column("patient_hash", sa.String(32), nullable=True, unique=True),
        sa.Column("emergency_contact_phone", sa.String(32), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_username", "users", ["username"])
    op.create_index("ix_users_role", "users", ["role"])
    op.create_index("ix_users_patient_hash", "users", ["patient_hash"])

    op.create_table(
        "doctor_patient_links",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("doctor_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_hash", sa.String(32), nullable=False),
        sa.Column("linked_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("doctor_id", "patient_id", name="uq_doctor_patient_link"),
    )
    op.create_index("ix_doctor_patient_links_doctor_id", "doctor_patient_links", ["doctor_id"])
    op.create_index("ix_doctor_patient_links_patient_id", "doctor_patient_links", ["patient_id"])
    op.create_index("ix_doctor_patient_links_patient_hash", "doctor_patient_links", ["patient_hash"])

    op.create_table(
        "link_tokens",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("patient_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_hash", sa.String(32), nullable=False),
        sa.Column("signed_token", sa.Text(), nullable=False, unique=True),
        sa.Column("exchange_code_hash", sa.String(255), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_link_tokens_patient_id", "link_tokens", ["patient_id"])
    op.create_index("ix_link_tokens_patient_hash", "link_tokens", ["patient_hash"])

    op.create_table(
        "medicines",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("patient_hash", sa.String(32), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("dosage", sa.String(64), nullable=False),
        sa.Column("schedule_time", sa.String(16), nullable=False),
        sa.Column("meal_timing", sa.String(64), nullable=False),
        sa.Column("last_dose_change_date", sa.Date(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_medicines_patient_hash", "medicines", ["patient_hash"])

    op.create_table(
        "dose_changes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("medicine_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False),
        sa.Column("patient_hash", sa.String(32), nullable=False),
        sa.Column("old_dosage", sa.String(64), nullable=False),
        sa.Column("new_dosage", sa.String(64), nullable=False),
        sa.Column("changed_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_dose_changes_medicine_id", "dose_changes", ["medicine_id"])
    op.create_index("ix_dose_changes_patient_hash", "dose_changes", ["patient_hash"])

    op.create_table(
        "symptom_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("patient_hash", sa.String(32), nullable=False),
        sa.Column("symptoms", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("free_text", sa.Text(), nullable=False),
        sa.Column("user_severity", sa.String(16), nullable=True),
        sa.Column("triage_severity", severity_level_enum, nullable=False),
        sa.Column("is_hard_red_flag", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_repeated_pattern", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("pattern_summary", sa.Text(), nullable=True),
        sa.Column("doctor_summary", sa.Text(), nullable=False),
        sa.Column("patient_message", sa.Text(), nullable=False),
        sa.Column("log_type", symptom_log_type_enum, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_symptom_logs_patient_hash", "symptom_logs", ["patient_hash"])
    op.create_index("ix_symptom_logs_created_at", "symptom_logs", ["created_at"])

    op.create_table(
        "doctor_reviews",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("patient_hash", sa.String(32), nullable=False),
        sa.Column("doctor_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("action", doctor_review_action_enum, nullable=False),
        sa.Column("clinical_note", sa.Text(), nullable=False),
        sa.Column("message_to_patient", sa.Text(), nullable=False),
        sa.Column("is_simulated_doctor", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_doctor_reviews_patient_hash", "doctor_reviews", ["patient_hash"])
    op.create_index("ix_doctor_reviews_doctor_id", "doctor_reviews", ["doctor_id"])

    op.create_table(
        "audit_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("actor_role", sa.String(32), nullable=False),
        sa.Column("action", sa.String(96), nullable=False),
        sa.Column("target_patient_hash", sa.String(32), nullable=True),
        sa.Column("metadata", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_audit_logs_actor_id", "audit_logs", ["actor_id"])
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
    op.create_index("ix_audit_logs_target_patient_hash", "audit_logs", ["target_patient_hash"])
    op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"])


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("doctor_reviews")
    op.drop_table("symptom_logs")
    op.drop_table("dose_changes")
    op.drop_table("medicines")
    op.drop_table("link_tokens")
    op.drop_table("doctor_patient_links")
    op.drop_table("users")

    bind = op.get_bind()
    postgresql.ENUM(name="doctor_review_action_enum").drop(bind, checkfirst=True)
    postgresql.ENUM(name="symptom_log_type_enum").drop(bind, checkfirst=True)
    postgresql.ENUM(name="severity_level_enum").drop(bind, checkfirst=True)
    postgresql.ENUM(name="user_role_enum").drop(bind, checkfirst=True)
