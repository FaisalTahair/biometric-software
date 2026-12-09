"""Sealed compliance exports produced from the immutable audit trail."""

from __future__ import annotations

from sqlalchemy import BigInteger, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ComplianceExport(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Metadata for a signed audit extract written to ``var_data/exports``."""

    __tablename__ = "compliance_exports"

    format: Mapped[str] = mapped_column(String(8), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    record_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    scope_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    requested_by: Mapped[str] = mapped_column(String(160), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="ready")
    audit_ref: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    download_path: Mapped[str] = mapped_column(String(255), nullable=False, default="")

    __table_args__ = (Index("ix_compliance_exports_created", "created_at"),)
