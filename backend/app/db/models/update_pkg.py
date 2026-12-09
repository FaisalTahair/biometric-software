"""Update packages and per-target rollout tasks."""

from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import (
    ReleaseComponent,
    RolloutState,
    RolloutTaskState,
    SignatureStatus,
)
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, enum_type


class UpdatePackage(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "update_packages"

    component: Mapped[ReleaseComponent] = mapped_column(
        enum_type(ReleaseComponent, "release_component", length=32),
        nullable=False,
        index=True,
    )
    version: Mapped[str] = mapped_column(String(40), nullable=False)
    release_date: Mapped[date] = mapped_column(Date, nullable=False)
    target_scope: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    changelog: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)

    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    signature: Mapped[SignatureStatus] = mapped_column(
        enum_type(SignatureStatus, "signature_status", length=16),
        nullable=False,
        default=SignatureStatus.UNVERIFIED,
    )
    signed_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    staging_target: Mapped[str] = mapped_column(String(255), nullable=False, default="")

    state: Mapped[RolloutState] = mapped_column(
        enum_type(RolloutState, "rollout_state", length=24),
        nullable=False,
        default=RolloutState.AVAILABLE,
        index=True,
    )
    progress_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    requires_restart: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    staged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    installed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    audit_ref: Mapped[str | None] = mapped_column(String(64))
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")

    rollout_tasks: Mapped[list[UpdateRolloutTask]] = relationship(
        back_populates="package", cascade="all, delete-orphan"
    )

    __table_args__ = (
        UniqueConstraint("component", "version", name="uq_update_packages_component_version"),
        Index("ix_update_packages_component_state", "component", "state"),
    )


class UpdateRolloutTask(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "update_rollout_tasks"

    package_id: Mapped[str] = mapped_column(
        ForeignKey("update_packages.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target_type: Mapped[str] = mapped_column(String(24), nullable=False, default="device")
    target_id: Mapped[str | None] = mapped_column(String(64), index=True)
    state: Mapped[RolloutTaskState] = mapped_column(
        enum_type(RolloutTaskState, "rollout_task_state", length=16),
        nullable=False,
        default=RolloutTaskState.QUEUED,
        index=True,
    )
    progress_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    message: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    audit_ref: Mapped[str | None] = mapped_column(String(64))

    package: Mapped[UpdatePackage] = relationship(back_populates="rollout_tasks")

    __table_args__ = (
        Index("ix_update_rollout_tasks_package_state", "package_id", "state"),
        UniqueConstraint(
            "package_id",
            "target_type",
            "target_id",
            name="uq_update_rollout_tasks_package_target",
        ),
    )
