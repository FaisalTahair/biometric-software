"""Prescribed export jobs and signed artifact history."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    DateTime,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import ExportFormat, ExportStatus, ExportTimeMode, ExportTimeZone
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, enum_type


class ExportJob(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """An export request and its produced artifact.

    ``column_mapping`` stores the buyer-prescribed layout (headers, delimiter,
    transforms) resolved at generation time so a historic file can be re-created
    and audited even after the mapping registry changes.
    """

    __tablename__ = "export_jobs"

    preset_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    preset_name: Mapped[str] = mapped_column(String(160), nullable=False)
    format: Mapped[ExportFormat] = mapped_column(
        enum_type(ExportFormat, "export_format", length=8), nullable=False
    )
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[ExportStatus] = mapped_column(
        enum_type(ExportStatus, "export_status", length=16),
        nullable=False,
        default=ExportStatus.PENDING,
        index=True,
    )
    record_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)

    time_mode: Mapped[ExportTimeMode] = mapped_column(
        enum_type(ExportTimeMode, "export_time_mode", length=8),
        nullable=False,
        default=ExportTimeMode.NTP,
    )
    time_zone: Mapped[ExportTimeZone] = mapped_column(
        enum_type(ExportTimeZone, "export_time_zone", length=32),
        nullable=False,
        default=ExportTimeZone.IST,
    )
    scope_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    filters: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    column_mapping_id: Mapped[str] = mapped_column(String(64), nullable=False, default="gem_default")
    column_mapping_label: Mapped[str] = mapped_column(
        String(160), nullable=False, default="GEM baseline layout"
    )
    column_mapping: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)

    requested_by: Mapped[str] = mapped_column(String(160), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    sha256: Mapped[str | None] = mapped_column(String(64))
    signed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    download_path: Mapped[str | None] = mapped_column(String(255))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error_message: Mapped[str | None] = mapped_column(Text)
    audit_ref: Mapped[str] = mapped_column(String(64), nullable=False, default="")

    __table_args__ = (
        Index("ix_export_jobs_created_status", "created_at", "status"),
        Index("ix_export_jobs_preset_created", "preset_id", "created_at"),
    )
