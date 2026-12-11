"""Employee roster, profile and template-push request contracts."""

from __future__ import annotations

from datetime import date
from typing import Any

from pydantic import AliasChoices, Field, field_validator

from app.core.enums import EmployeeStatus, EnrollmentMode, ShiftCode, TemplateKind
from app.schemas.common import ApiModel, PageQuery, ReasonRequired, stripped


class EmployeeQuery(PageQuery):
    query: str = Field(
        default="",
        max_length=120,
        validation_alias=AliasChoices("search", "query", "q"),
    )
    department: str | None = Field(default=None, max_length=120)
    shift: str | None = Field(default=None, max_length=20)
    status: str | None = Field(default=None, max_length=20)
    sync: str | None = Field(default=None, max_length=30)

    @field_validator("query")
    @classmethod
    def _strip_query(cls, value: str) -> str:
        return value.strip()

    @field_validator("department", "shift", "status", "sync")
    @classmethod
    def _strip_filters(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class EmployeeCreate(ApiModel):
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=160)
    department: str = Field(min_length=1, max_length=120)
    designation: str = Field(default="", max_length=160)
    shift: ShiftCode = ShiftCode.A
    status: EmployeeStatus = EmployeeStatus.ACTIVE
    email: str = Field(default="", max_length=255)
    phone: str = Field(default="", max_length=40)
    joined_on: date = Field(
        default_factory=date.today,
        validation_alias=AliasChoices("joinedOn", "joined_on"),
    )
    biometric_mode: EnrollmentMode = Field(
        default=EnrollmentMode.FACE_FINGER,
        validation_alias=AliasChoices("biometricMode", "biometric_mode"),
    )
    audit_reason: str | None = Field(
        default=None,
        max_length=500,
        validation_alias=AliasChoices("audit_reason", "auditReason", "reason"),
    )

    @field_validator("code", "name", "department")
    @classmethod
    def _required_text(cls, value: str) -> str:
        return stripped(value)

    @field_validator("designation", "email", "phone")
    @classmethod
    def _optional_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("audit_reason")
    @classmethod
    def _strip_reason(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if len(cleaned) < 10:
            raise ValueError("Audit reason must be at least 10 characters.")
        return cleaned


class EmployeeUpdate(ApiModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    department: str | None = Field(default=None, min_length=1, max_length=120)
    designation: str | None = Field(default=None, max_length=160)
    shift: ShiftCode | None = None
    status: EmployeeStatus | None = None
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=40)
    audit_reason: str | None = Field(
        default=None,
        max_length=500,
        validation_alias=AliasChoices("audit_reason", "auditReason", "reason"),
    )

    @field_validator("name", "department")
    @classmethod
    def _required_text(cls, value: str | None) -> str | None:
        return stripped(value) if value is not None else None

    @field_validator("designation", "email", "phone")
    @classmethod
    def _optional_text(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("audit_reason")
    @classmethod
    def _strip_reason(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if len(cleaned) < 10:
            raise ValueError("Audit reason must be at least 10 characters.")
        return cleaned


class TemplatePushRequest(ReasonRequired):
    modalities: list[TemplateKind] = Field(default_factory=list, min_length=1)
    requested_by: str | None = Field(
        default=None,
        max_length=160,
        validation_alias=AliasChoices("requestedBy", "requested_by"),
    )

    @field_validator("requested_by")
    @classmethod
    def _strip_requested_by(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("modalities")
    @classmethod
    def _dedupe(cls, values: list[TemplateKind]) -> list[TemplateKind]:
        unique: list[TemplateKind] = []
        for value in values:
            if value not in unique:
                unique.append(value)
        return unique


class EmployeeDatasetResponse(ApiModel):
    rows: list[dict[str, Any]]
    page: int
    pageCount: int
    total: int
    from_: int = Field(alias="from")
    to: int
    summary: dict[str, Any]
