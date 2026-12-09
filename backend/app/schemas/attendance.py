"""Attendance log and unmapped-queue request contracts."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import AliasChoices, Field, model_validator

from app.schemas.common import ApiModel, EmployeeOption, PageQuery, ReasonRequired


class AttendanceQuery(PageQuery):
    from_date: date | None = Field(
        default=None, validation_alias=AliasChoices("fromDate", "from_date")
    )
    to_date: date | None = Field(
        default=None, validation_alias=AliasChoices("toDate", "to_date")
    )
    terminal_id: str | None = Field(
        default=None, validation_alias=AliasChoices("terminalId", "terminal_id")
    )
    shift: str | None = None
    mode: str | None = None
    status: str | None = None
    query: str = Field(
        default="",
        validation_alias=AliasChoices("search", "query", "q"),
    )


class MapPunchRequest(ReasonRequired):
    employee_id: str | None = Field(
        default=None, validation_alias=AliasChoices("employeeId", "employee_id")
    )
    employee: EmployeeOption | None = None
    template_id: str | None = Field(
        default=None, validation_alias=AliasChoices("templateId", "template_id")
    )
    resolved_by: str | None = Field(
        default=None, validation_alias=AliasChoices("resolvedBy", "resolved_by")
    )

    @model_validator(mode="after")
    def _resolve_employee(self) -> "MapPunchRequest":
        if not self.employee_id and self.employee is not None:
            self.employee_id = self.employee.id
        if not self.employee_id:
            raise ValueError("employeeId is required to map a punch.")
        return self


class FlagPunchRequest(ReasonRequired):
    action: Literal["flagged", "ignored"] = "flagged"
    resolved_by: str | None = Field(
        default=None, validation_alias=AliasChoices("resolvedBy", "resolved_by")
    )
