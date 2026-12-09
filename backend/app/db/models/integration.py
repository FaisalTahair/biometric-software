"""Scoped API tokens and outbound webhook endpoints."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    JSON,
    DateTime,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import TokenStatus, WebhookStatus
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, enum_type


class ApiToken(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "api_tokens"

    label: Mapped[str] = mapped_column(String(160), nullable=False)
    prefix: Mapped[str] = mapped_column(String(32), nullable=False, default="hrm_live")
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    masked_secret: Mapped[str] = mapped_column(String(80), nullable=False)
    scopes: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    status: Mapped[TokenStatus] = mapped_column(
        enum_type(TokenStatus, "token_status", length=16),
        nullable=False,
        default=TokenStatus.ACTIVE,
        index=True,
    )
    created_by: Mapped[str | None] = mapped_column(String(160))
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_reason: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (Index("ix_api_tokens_status_expires", "status", "expires_at"),)


class WebhookEndpoint(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "webhook_endpoints"

    label: Mapped[str] = mapped_column(String(160), nullable=False)
    url: Mapped[str] = mapped_column(String(512), nullable=False)
    events: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    secret_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    masked_secret: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[WebhookStatus] = mapped_column(
        enum_type(WebhookStatus, "webhook_status", length=16),
        nullable=False,
        default=WebhookStatus.ACTIVE,
        index=True,
    )
    failure_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_delivery_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    disabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    disabled_reason: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(160))

    __table_args__ = (Index("ix_webhook_endpoints_status", "status"),)
