"""Attendance ledger with device idempotency and raw/NTP timestamp evidence."""

from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import (
    AttendanceMethod,
    AttendanceSource,
    AttendanceStatus,
    BiometricMode,
    ErpSyncStatus,
    PunchDirection,
    ShiftCode,
    UnmappedResolutionAction,
)
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, enum_type


class AttendanceLog(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One terminal punch.

    Idempotency is enforced by ``(device_id, sequence_no)``; the edge agent may
    replay a batch after reconnects without creating duplicate punches.
    """

    __tablename__ = "attendance_logs"

    punch_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    device_event_id: Mapped[str] = mapped_column(String(96), nullable=False, index=True)
    device_id: Mapped[str] = mapped_column(
        ForeignKey("biometric_devices.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    sequence_no: Mapped[int] = mapped_column(Integer, nullable=False)

    employee_id: Mapped[str | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), index=True
    )
    employee_code: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    employee_name: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="")

    mode: Mapped[BiometricMode] = mapped_column(
        enum_type(BiometricMode, "attendance_mode", length=16), nullable=False
    )
    punch_type: Mapped[PunchDirection] = mapped_column(
        enum_type(PunchDirection, "punch_direction", length=4), nullable=False
    )
    shift: Mapped[ShiftCode] = mapped_column(
        enum_type(ShiftCode, "attendance_shift", length=4), nullable=False
    )
    business_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)

    # Raw terminal RTC stamp and the authoritative NTP-normalised instant.
    raw_occurred_at_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    occurred_at_utc: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    ntp_time_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    received_at_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    clock_offset_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    time_zone: Mapped[str] = mapped_column(String(64), nullable=False, default="Asia/Kolkata")

    status: Mapped[AttendanceStatus] = mapped_column(
        enum_type(AttendanceStatus, "attendance_status", length=16),
        nullable=False,
        default=AttendanceStatus.PENDING,
        index=True,
    )
    status_note: Mapped[str | None] = mapped_column(Text)
    match_score: Mapped[float | None] = mapped_column(Float)
    method: Mapped[AttendanceMethod] = mapped_column(
        enum_type(AttendanceMethod, "attendance_method", length=8),
        nullable=False,
        default=AttendanceMethod.NONE,
    )
    photo_ref: Mapped[str | None] = mapped_column(String(255))
    audit_ref: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    source: Mapped[AttendanceSource] = mapped_column(
        enum_type(AttendanceSource, "attendance_source", length=16),
        nullable=False,
        default=AttendanceSource.EDGE_SYNC,
    )

    # ERP projection -------------------------------------------------------
    erp_status: Mapped[ErpSyncStatus] = mapped_column(
        enum_type(ErpSyncStatus, "attendance_erp_status", length=16),
        nullable=False,
        default=ErpSyncStatus.QUEUED,
        index=True,
    )
    erp_batch_id: Mapped[str | None] = mapped_column(String(64))
    erp_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    erp_message: Mapped[str | None] = mapped_column(Text)

    # Unmapped queue -------------------------------------------------------
    unmapped_template_id: Mapped[str | None] = mapped_column(String(64), index=True)
    unmapped_first_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    unmapped_occurrences: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Maker-checker resolution notes (immutable in the audit trail) --------
    resolution_action: Mapped[UnmappedResolutionAction | None] = mapped_column(
        enum_type(UnmappedResolutionAction, "unmapped_resolution_action", length=16)
    )
    resolution_template_id: Mapped[str | None] = mapped_column(String(64))
    resolution_reason: Mapped[str | None] = mapped_column(Text)
    resolved_by: Mapped[str | None] = mapped_column(String(160))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolution_employee_id: Mapped[str | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL")
    )
    resolution_audit_ref: Mapped[str | None] = mapped_column(String(64))

    employee: Mapped["Employee"] = relationship(  # noqa: F821
        back_populates="attendance_logs", foreign_keys=[employee_id]
    )
    device: Mapped["BiometricDevice"] = relationship(  # noqa: F821
        back_populates="attendance_logs"
    )

    __table_args__ = (
        UniqueConstraint(
            "device_id",
            "sequence_no",
            name="uq_attendance_logs_device_sequence",
        ),
        Index("ix_attendance_logs_business_status", "business_date", "status"),
        Index("ix_attendance_logs_business_device", "business_date", "device_id"),
        Index("ix_attendance_logs_erp_status", "erp_status"),
    )
