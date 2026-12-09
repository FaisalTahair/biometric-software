"""Immutable management / audit log with a tamper-evident hash chain."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Index, Integer, String, Text, event
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import AuditModule, AuditOutcome
from app.db.base import Base, UUIDPrimaryKeyMixin, enum_type


class AuditLog(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "audit_logs"

    sequence_no: Mapped[int] = mapped_column(Integer, unique=True, nullable=False)
    audit_ref: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    timestamp_utc: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )

    actor_name: Mapped[str] = mapped_column(String(160), nullable=False)
    actor_operator_id: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    actor_role: Mapped[str] = mapped_column(String(40), nullable=False, default="system")

    module: Mapped[AuditModule] = mapped_column(
        enum_type(AuditModule, "audit_module", length=24), nullable=False, index=True
    )
    action: Mapped[str] = mapped_column(String(96), nullable=False, index=True)
    action_label: Mapped[str] = mapped_column(String(200), nullable=False)
    target_resource: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    outcome: Mapped[AuditOutcome] = mapped_column(
        enum_type(AuditOutcome, "audit_outcome", length=16),
        nullable=False,
        default=AuditOutcome.SUCCESS,
        index=True,
    )
    reason: Mapped[str | None] = mapped_column(Text)
    source_ip: Mapped[str] = mapped_column(String(64), nullable=False, default="127.0.0.1")
    checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    previous_checksum: Mapped[str | None] = mapped_column(String(64))

    __table_args__ = (
        Index("ix_audit_logs_module_timestamp", "module", "timestamp_utc"),
        Index("ix_audit_logs_outcome_timestamp", "outcome", "timestamp_utc"),
    )


def _reject_audit_mutation(*_: object) -> None:
    raise ValueError(
        "Audit log entries are immutable. Append a compensating entry instead."
    )


# ORM-level write protection. Bulk SQL used by the explicit --reset command is
# intentionally able to purge a pilot database; normal code paths cannot edit or
# delete evidence rows.
event.listen(AuditLog, "before_update", _reject_audit_mutation)
event.listen(AuditLog, "before_delete", _reject_audit_mutation)
