"""Module 6 request contracts: users, audit, releases, backups and retention."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import AliasChoices, Field

from app.core.enums import RoleSlug, UserStatus
from app.schemas.common import (
    ApiModel,
    PageQuery,
    ReasonOptional,
    ReasonRequired,
)


class AdminUserQuery(PageQuery):
    page_size: int = Field(
        default=100,
        ge=1,
        le=500,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
    query: str = Field(
        default="", validation_alias=AliasChoices("search", "query", "q")
    )
    role: str | None = None
    status: str | None = None


class ConsoleUserCreateRequest(ReasonRequired):
    username: str = Field(min_length=1, max_length=80)
    display_name: str = Field(
        validation_alias=AliasChoices("displayName", "display_name"),
        min_length=1,
        max_length=160,
    )
    email: str = Field(min_length=3, max_length=255)
    operator_id: str = Field(
        validation_alias=AliasChoices("operatorId", "operator_id"),
        min_length=1,
        max_length=40,
    )
    role: RoleSlug
    password: str = Field(min_length=8, max_length=128)
    site: str = Field(default="HQ Campus", max_length=160)
    note: str = Field(default="", max_length=1000)
    mfa_enabled: bool = Field(
        default=False, validation_alias=AliasChoices("mfaEnabled", "mfa_enabled")
    )


class RoleUpdateRequest(ReasonRequired):
    role: RoleSlug


class ToggleStatusRequest(ReasonRequired):
    status: UserStatus | None = None


class AuditLogQuery(PageQuery):
    page_size: int = Field(
        default=50,
        ge=1,
        le=1000,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
    query: str = Field(
        default="", validation_alias=AliasChoices("search", "query", "q")
    )
    module: str | None = None
    role: str | None = None
    outcome: str | None = None
    from_date: date | None = Field(
        default=None, validation_alias=AliasChoices("fromDate", "from_date")
    )
    to_date: date | None = Field(
        default=None, validation_alias=AliasChoices("toDate", "to_date")
    )


class ComplianceExportRequest(ReasonRequired):
    format: Literal["csv", "json", "pdf"] = "json"
    from_date: date | None = Field(
        default=None, validation_alias=AliasChoices("fromDate", "from_date")
    )
    to_date: date | None = Field(
        default=None, validation_alias=AliasChoices("toDate", "to_date")
    )
    module: str = "all"


class ComplianceExportQuery(ApiModel):
    format: Literal["csv", "json", "pdf"] = "json"
    from_date: date | None = Field(
        default=None, validation_alias=AliasChoices("fromDate", "from_date")
    )
    to_date: date | None = Field(
        default=None, validation_alias=AliasChoices("toDate", "to_date")
    )
    module: str = "all"
    reason: str | None = Field(default=None, max_length=500)


class RolloutRequest(ReasonRequired):
    action: Literal["stage", "advance", "rollback"]
    target: str | None = Field(default=None, max_length=255)


class BackupSnapshotRequest(ReasonRequired):
    pass


class RetentionUpdateRequest(ReasonOptional):
    active_window: str | None = Field(
        default=None, validation_alias=AliasChoices("activeWindow", "active_window")
    )
    archive_window: str | None = Field(
        default=None, validation_alias=AliasChoices("archiveWindow", "archive_window")
    )
    archive_tier: str | None = Field(
        default=None, validation_alias=AliasChoices("archiveTier", "archive_tier")
    )
    purge_rule: str | None = Field(
        default=None, validation_alias=AliasChoices("purge", "purge_rule")
    )
    legal_hold: bool | None = Field(
        default=None, validation_alias=AliasChoices("legalHold", "legal_hold")
    )
    size_label: str | None = Field(
        default=None, validation_alias=AliasChoices("sizeLabel", "size_label")
    )
