"""Employee master, biometric enrollment and terminal template sync models."""

from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    Boolean,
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
    BiometricMode,
    EmployeeStatus,
    EnrollmentMode,
    ShiftCode,
    TemplateKind,
    TemplateStatus,
)
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, enum_type


class Employee(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "employees"

    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    department: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    designation: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    shift: Mapped[ShiftCode] = mapped_column(
        enum_type(ShiftCode, "employee_shift", length=4),
        nullable=False,
        default=ShiftCode.A,
    )
    status: Mapped[EmployeeStatus] = mapped_column(
        enum_type(EmployeeStatus, "employee_status", length=16),
        nullable=False,
        default=EmployeeStatus.ACTIVE,
        index=True,
    )
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    joined_on: Mapped[date] = mapped_column(Date, nullable=False)
    biometric_mode: Mapped[EnrollmentMode] = mapped_column(
        enum_type(EnrollmentMode, "enrollment_mode", length=24),
        nullable=False,
        default=EnrollmentMode.FACE_FINGER,
    )
    last_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    audit_ref: Mapped[str] = mapped_column(String(64), nullable=False, default="")

    templates: Mapped[list[BiometricTemplate]] = relationship(
        back_populates="employee", cascade="all, delete-orphan"
    )
    terminal_syncs: Mapped[list[EmployeeTerminalSync]] = relationship(
        back_populates="employee", cascade="all, delete-orphan"
    )
    attendance_logs: Mapped[list["AttendanceLog"]] = relationship(  # noqa: F821
        back_populates="employee",
        foreign_keys="AttendanceLog.employee_id",
    )

    __table_args__ = (
        Index("ix_employees_department_status", "department", "status"),
        Index("ix_employees_shift_status", "shift", "status"),
    )


class BiometricTemplate(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "biometric_templates"

    employee_id: Mapped[str] = mapped_column(
        ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[TemplateKind] = mapped_column(
        enum_type(TemplateKind, "template_kind", length=16), nullable=False
    )
    template_id: Mapped[str | None] = mapped_column(String(64), unique=True)
    status: Mapped[TemplateStatus] = mapped_column(
        enum_type(TemplateStatus, "template_status", length=24),
        nullable=False,
        default=TemplateStatus.NOT_ENROLLED,
        index=True,
    )
    enrolled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    template_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    quality: Mapped[float | None] = mapped_column(Float)
    enrolled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_push_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)

    employee: Mapped[Employee] = relationship(back_populates="templates")

    __table_args__ = (
        UniqueConstraint("employee_id", "kind", name="uq_biometric_templates_employee_kind"),
        Index("ix_biometric_templates_status_kind", "status", "kind"),
    )


class EmployeeTerminalSync(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "employee_terminal_sync"

    employee_id: Mapped[str] = mapped_column(
        ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True
    )
    terminal_id: Mapped[str] = mapped_column(
        ForeignKey("biometric_devices.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[TemplateKind] = mapped_column(
        enum_type(TemplateKind, "terminal_sync_kind", length=16), nullable=False
    )
    status: Mapped[TemplateStatus] = mapped_column(
        enum_type(TemplateStatus, "terminal_sync_status", length=24),
        nullable=False,
        default=TemplateStatus.NOT_ENROLLED,
        index=True,
    )
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    queued_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)

    employee: Mapped[Employee] = relationship(back_populates="terminal_syncs")
    terminal: Mapped["BiometricDevice"] = relationship(  # noqa: F821
        back_populates="employee_syncs"
    )

    __table_args__ = (
        UniqueConstraint(
            "employee_id",
            "terminal_id",
            "kind",
            name="uq_employee_terminal_sync_employee_terminal_kind",
        ),
        Index("ix_employee_terminal_sync_terminal_status", "terminal_id", "status"),
    )
