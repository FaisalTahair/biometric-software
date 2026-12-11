"""Attendance log and unmapped-queue request contracts."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import AliasChoices, Field, field_validator, model_validator

from app.schemas.common import ApiModel, EmployeeOption, PageQuery, ReasonRequired, stripped


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.lower() == "all":
        return None
    return cleaned


class AttendanceQuery(PageQuery):
    from_date: date | None = Field(
        default=None, validation_alias=AliasChoices("fromDate", "from_date")
    )
    to_date: date | None = Field(
        default=None, validation_alias=AliasChoices("toDate", "to_date")
    )
    terminal_id: str | None = Field(
        default=None,
        max_length=96,
        validation_alias=AliasChoices("terminalId", "terminal_id"),
    )
    shift: str | None = Field(default=None, max_length=20)
    mode: str | None = Field(default=None, max_length=20)
    status: str | None = Field(default=None, max_length=20)
    query: str = Field(
        default="",
        max_length=120,
        validation_alias=AliasChoices("search", "query", "q"),
    )

    @field_validator("query")
    @classmethod
    def _strip_query(cls, value: str) -> str:
        return value.strip()

    @field_validator("terminal_id", "shift", "mode", "status")
    @classmethod
    def _strip_filters(cls, value: str | None) -> str | None:
        return _clean_optional(value)

    @model_validator(mode="after")
    def _check_date_range(self) -> "AttendanceQuery":
        if self.from_date and self.to_date and self.from_date > self.to_date:
            raise ValueError("fromDate must be on or before toDate.")
        return self


class MapPunchRequest(ReasonRequired):
    employee_id: str | None = Field(
        default=None,
        max_length=64,
        validation_alias=AliasChoices("employeeId", "employee_id"),
    )
    employee: EmployeeOption | None = None
    template_id: str | None = Field(
        default=None,
        max_length=96,
        validation_alias=AliasChoices("templateId", "template_id"),
    )
    resolved_by: str | None = Field(
        default=None,
        max_length=160,
        validation_alias=AliasChoices("resolvedBy", "resolved_by"),
    )

    @field_validator("employee_id", "template_id", "resolved_by")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        return _clean_optional(value)

    @model_validator(mode="after")
    def _resolve_employee(self) -> "MapPunchRequest":
        if not self.employee_id and self.employee is not None:
            self.employee_id = stripped(self.employee.id)
        if not self.employee_id:
            raise ValueError("employeeId is required to map a punch.")
        return self


class FlagPunchRequest(ReasonRequired):
    action: Literal["flagged", "ignored"] = "flagged"
    resolved_by: str | None = Field(
        default=None,
        max_length=160,
        validation_alias=AliasChoices("resolvedBy", "resolved_by"),
    )

    @field_validator("resolved_by")
    @classmethod
    def _strip_resolved_by(cls, value: str | None) -> str | None:
        return _clean_optional(value)
