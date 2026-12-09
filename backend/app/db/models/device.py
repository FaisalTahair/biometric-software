"""Biometric terminal / device fleet models."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    BigInteger,
    DateTime,
    Float,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import BiometricMode, DeviceStatus
from app.db.base import Base, TimestampMixin, enum_type


class BiometricDevice(TimestampMixin, Base):
    __tablename__ = "biometric_devices"

    # Terminal ids are operator-facing and stable (FG-01, FP-06).
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    mode: Mapped[BiometricMode] = mapped_column(
        enum_type(BiometricMode, "device_mode", length=16), nullable=False, index=True
    )
    zone: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    location: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    model: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    serial: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    mac_address: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    status: Mapped[DeviceStatus] = mapped_column(
        enum_type(DeviceStatus, "device_status", length=16),
        nullable=False,
        default=DeviceStatus.OFFLINE,
        index=True,
    )

    # Clock telemetry ------------------------------------------------------
    last_heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    last_sync_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_template_push_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_ntp_sync_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_restart_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_usb_import_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    uptime_seconds: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    queued_punches: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    firmware_version: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    app_version: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    # Raw terminal RTC offset as reported; NTP-normalised offset used for ingest.
    raw_clock_offset_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    ntp_offset_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rtc_drift_ppm: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    ntp_server: Mapped[str] = mapped_column(String(120), nullable=False, default="10.20.4.1")

    # Capacity counters ----------------------------------------------------
    template_capacity_face: Mapped[int] = mapped_column(Integer, nullable=False, default=5000)
    template_capacity_fingerprint: Mapped[int] = mapped_column(
        Integer, nullable=False, default=5000
    )
    templates_face: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    templates_fingerprint: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    template_target_face: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    template_target_fingerprint: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    attendance_log_capacity: Mapped[int] = mapped_column(
        Integer, nullable=False, default=150_000
    )
    attendance_log_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    audit_log_capacity: Mapped[int] = mapped_column(Integer, nullable=False, default=5000)
    audit_log_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    pending_commands: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    audit_ref: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    notes: Mapped[str | None] = mapped_column(Text)

    employee_syncs: Mapped[list["EmployeeTerminalSync"]] = relationship(  # noqa: F821
        back_populates="terminal"
    )
    attendance_logs: Mapped[list["AttendanceLog"]] = relationship(  # noqa: F821
        back_populates="device"
    )

    __table_args__ = (
        Index("ix_biometric_devices_zone_status", "zone", "status"),
        Index("ix_biometric_devices_mode_status", "mode", "status"),
    )


__all__ = ["BiometricDevice"]
