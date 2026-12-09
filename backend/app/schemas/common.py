"""Shared Pydantic request primitives.

The console UI speaks camelCase; every request model accepts both the camelCase
contract name and the snake_case Python name so scripts and the browser can use
the same endpoint safely.
"""

from __future__ import annotations

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator


class ApiModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")


class PageQuery(ApiModel):
    """Page window used by the attendance, employee and device tables."""

    page: int = Field(default=1, ge=1)
    page_size: int = Field(
        default=10,
        ge=1,
        le=200,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )


def _clean_reason(value: str) -> str:
    cleaned = value.strip()
    if len(cleaned) < 10:
        raise ValueError("Audit reason must be at least 10 characters.")
    if len(cleaned) > 500:
        raise ValueError("Audit reason must be 500 characters or fewer.")
    return cleaned


class ReasonRequired(ApiModel):
    """Mutation body carrying the maker-checker reason required by the UI."""

    audit_reason: str = Field(
        min_length=10,
        max_length=500,
        validation_alias=AliasChoices("audit_reason", "auditReason", "reason"),
    )

    @field_validator("audit_reason")
    @classmethod
    def _strip_reason(cls, value: str) -> str:
        return _clean_reason(value)


class ReasonOptional(ApiModel):
    audit_reason: str | None = Field(
        default=None,
        max_length=500,
        validation_alias=AliasChoices("audit_reason", "auditReason", "reason"),
    )

    @field_validator("audit_reason")
    @classmethod
    def _strip_optional_reason(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        return _clean_reason(cleaned)


class EmployeeOption(ApiModel):
    id: str
    code: str = ""
    name: str = ""
    department: str = ""
