"""ERP / HRMS outbound sync queue with approval and payroll-lock gates."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import SyncJobState, SyncTarget
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, enum_type


class ErpSyncJob(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "erp_sync_jobs"

    batch_ref: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    target: Mapped[SyncTarget] = mapped_column(
        enum_type(SyncTarget, "sync_target", length=16), nullable=False, index=True
    )
    dataset: Mapped[str] = mapped_column(String(160), nullable=False)
    period_label: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    record_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    state: Mapped[SyncJobState] = mapped_column(
        enum_type(SyncJobState, "sync_job_state", length=16),
        nullable=False,
        default=SyncJobState.PENDING,
        index=True,
    )
    attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    last_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    next_retry_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    failure_code: Mapped[str | None] = mapped_column(String(80))
    failure_message: Mapped[str | None] = mapped_column(Text)

    # Maker-checker / payroll gates ---------------------------------------
    requires_supervisor_approval: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    supervisor_approved_by: Mapped[str | None] = mapped_column(String(160))
    supervisor_approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    payroll_locked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    payroll_period: Mapped[str | None] = mapped_column(String(40))

    payload_ref: Mapped[str | None] = mapped_column(String(255))
    audit_ref: Mapped[str] = mapped_column(String(64), nullable=False, default="")

    __table_args__ = (
        Index("ix_erp_sync_jobs_target_state", "target", "state"),
        Index("ix_erp_sync_jobs_created_state", "created_at", "state"),
    )
