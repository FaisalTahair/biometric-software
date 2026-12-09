"""Backup snapshots and retention policy records."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    DateTime,
    Float,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import BackupKind, RestoreStatus
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, enum_type


class BackupSnapshot(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "backup_snapshots"

    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    kind: Mapped[BackupKind] = mapped_column(
        enum_type(BackupKind, "backup_kind", length=16),
        nullable=False,
        default=BackupKind.SCHEDULED,
        index=True,
    )
    snapshot_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    scope: Mapped[str] = mapped_column(String(255), nullable=False, default="Full console state")
    encrypted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    retention_days: Mapped[int] = mapped_column(Integer, nullable=False, default=90)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    storage: Mapped[str] = mapped_column(String(255), nullable=False, default="var_data/backups/")
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    includes: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)

    restore_check_status: Mapped[RestoreStatus] = mapped_column(
        enum_type(RestoreStatus, "restore_status", length=16),
        nullable=False,
        default=RestoreStatus.PENDING,
        index=True,
    )
    restore_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    restore_duration_sec: Mapped[float | None] = mapped_column(Float)
    restore_detail: Mapped[str | None] = mapped_column(Text)
    audit_ref: Mapped[str] = mapped_column(String(64), nullable=False, default="")

    __table_args__ = (
        Index("ix_backup_snapshots_kind_snapshot", "kind", "snapshot_at"),
        Index("ix_backup_snapshots_restore_status", "restore_check_status"),
    )


class RetentionPolicy(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "retention_policies"

    data_class: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    volume_label: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    active_window: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    archive_window: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    archive_tier: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    purge_rule: Mapped[str] = mapped_column(Text, nullable=False, default="")
    legal_hold: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    size_label: Mapped[str] = mapped_column(String(80), nullable=False, default="")
