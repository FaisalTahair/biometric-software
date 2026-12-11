"""Module 6 request contracts: users, audit, releases, backups and retention."""

from __future__ import annotations

import re
from datetime import date
from typing import Literal

from pydantic import AliasChoices, Field, field_validator, model_validator

from app.core.enums import AuditModule, AuditOutcome, RoleSlug, UserStatus
from app.schemas.common import (
    ApiModel,
    PageQuery,
    ReasonOptional,
    ReasonRequired,
    stripped,
)


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.lower() == "all":
        return None
    return cleaned


_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+$")


def _clean_required(value: str) -> str:
    cleaned = (stripped(value) or "").strip()
    if not cleaned:
        raise ValueError("This field must not be blank.")
    return cleaned


def _clean_module(value: str) -> str:
    cleaned = value.strip()
    if not cleaned or cleaned.lower() == "all":
        return "all"
    try:
        AuditModule(cleaned)
    except ValueError as exc:
        raise ValueError(f"Invalid audit module: {value!r}") from exc
    return cleaned


class AdminUserQuery(PageQuery):
    page_size: int = Field(
        default=100,
        ge=1,
        le=500,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
    query: str = Field(
        default="",
        max_length=120,
        validation_alias=AliasChoices("search", "query", "q"),
    )
    role: str | None = Field(default=None, max_length=40)
    status: str | None = Field(default=None, max_length=20)

    @field_validator("query")
    @classmethod
    def _strip_query(cls, value: str) -> str:
        return value.strip()

    @field_validator("role", "status")
    @classmethod
    def _strip_filters(cls, value: str | None) -> str | None:
        return _clean_optional(value)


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

    @field_validator("username", "display_name", "operator_id")
    @classmethod
    def _required_text(cls, value: str) -> str:
        return _clean_required(value)

    @field_validator("email")
    @classmethod
    def _valid_email(cls, value: str) -> str:
        cleaned = _clean_required(value)
        if not _EMAIL_RE.fullmatch(cleaned):
            raise ValueError("A valid email address is required.")
        return cleaned

    @field_validator("password")
    @classmethod
    def _require_password(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Password must not be blank.")
        return value

    @field_validator("site", "note")
    @classmethod
    def _optional_text(cls, value: str) -> str:
        return value.strip()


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
        default="",
        max_length=120,
        validation_alias=AliasChoices("search", "query", "q"),
    )
    module: str | None = Field(default=None, max_length=30)
    role: str | None = Field(default=None, max_length=40)
    outcome: str | None = Field(default=None, max_length=20)
    from_date: date | None = Field(
        default=None, validation_alias=AliasChoices("fromDate", "from_date")
    )
    to_date: date | None = Field(
        default=None, validation_alias=AliasChoices("toDate", "to_date")
    )

    @field_validator("query")
    @classmethod
    def _strip_query(cls, value: str) -> str:
        return value.strip()

    @field_validator("module")
    @classmethod
    def _validate_module(cls, value: str | None) -> str | None:
        cleaned = _clean_optional(value)
        if cleaned is None:
            return None
        _clean_module(cleaned)  # raise on unknown modules, keep the original casing
        return cleaned

    @field_validator("outcome")
    @classmethod
    def _validate_outcome(cls, value: str | None) -> str | None:
        cleaned = _clean_optional(value)
        if cleaned is None:
            return None
        try:
            AuditOutcome(cleaned)
        except ValueError as exc:
            raise ValueError(f"Invalid audit outcome: {value!r}") from exc
        return cleaned

    @field_validator("role")
    @classmethod
    def _strip_role(cls, value: str | None) -> str | None:
        return _clean_optional(value)

    @model_validator(mode="after")
    def _check_date_range(self) -> "AuditLogQuery":
        if self.from_date and self.to_date and self.from_date > self.to_date:
            raise ValueError("fromDate must be on or before toDate.")
        return self


class ComplianceExportRequest(ReasonRequired):
    format: Literal["csv", "json", "pdf"] = "json"
    from_date: date | None = Field(
        default=None, validation_alias=AliasChoices("fromDate", "from_date")
    )
    to_date: date | None = Field(
        default=None, validation_alias=AliasChoices("toDate", "to_date")
    )
    module: str = "all"

    @field_validator("module")
    @classmethod
    def _validate_module(cls, value: str) -> str:
        return _clean_module(value)

    @model_validator(mode="after")
    def _check_date_range(self) -> "ComplianceExportRequest":
        if self.from_date and self.to_date and self.from_date > self.to_date:
            raise ValueError("fromDate must be on or before toDate.")
        return self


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

    @field_validator("module")
    @classmethod
    def _validate_module(cls, value: str) -> str:
        return _clean_module(value)

    @field_validator("reason")
    @classmethod
    def _strip_reason(cls, value: str | None) -> str | None:
        return _clean_optional(value)

    @model_validator(mode="after")
    def _check_date_range(self) -> "ComplianceExportQuery":
        if self.from_date and self.to_date and self.from_date > self.to_date:
            raise ValueError("fromDate must be on or before toDate.")
        return self


class RolloutRequest(ReasonRequired):
    action: Literal["stage", "advance", "rollback"]
    target: str | None = Field(default=None, max_length=255)

    @field_validator("target")
    @classmethod
    def _strip_target(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class BackupSnapshotRequest(ReasonRequired):
    pass


class RetentionUpdateRequest(ReasonOptional):
    active_window: str | None = Field(
        default=None,
        max_length=40,
        validation_alias=AliasChoices("activeWindow", "active_window"),
    )
    archive_window: str | None = Field(
        default=None,
        max_length=40,
        validation_alias=AliasChoices("archiveWindow", "archive_window"),
    )
    archive_tier: str | None = Field(
        default=None,
        max_length=80,
        validation_alias=AliasChoices("archiveTier", "archive_tier"),
    )
    purge_rule: str | None = Field(
        default=None,
        max_length=120,
        validation_alias=AliasChoices("purge", "purge_rule"),
    )
    legal_hold: bool | None = Field(
        default=None, validation_alias=AliasChoices("legalHold", "legal_hold")
    )
    size_label: str | None = Field(
        default=None,
        max_length=40,
        validation_alias=AliasChoices("sizeLabel", "size_label"),
    )

    @field_validator(
        "active_window", "archive_window", "archive_tier", "purge_rule", "size_label"
    )
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        return _clean_optional(value)
