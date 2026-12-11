"""Dashboard query contract."""

from __future__ import annotations

from typing import Any

from pydantic import AliasChoices, Field, field_validator

from app.schemas.common import ApiModel


class DashboardQuery(ApiModel):
    terminal_id: str | None = Field(
        default=None,
        max_length=96,
        validation_alias=AliasChoices("terminalId", "terminal_id"),
    )
    shift: str | None = Field(default=None, max_length=20)
    status: str | None = Field(default=None, max_length=20)
    query: str = Field(
        default="",
        max_length=120,
        validation_alias=AliasChoices("search", "query", "q"),
    )
    limit: int = Field(default=20, ge=1, le=100)

    @field_validator("query", mode="before")
    @classmethod
    def _strip_query(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @field_validator("terminal_id", "shift", "status", mode="before")
    @classmethod
    def _strip_filters(cls, value: Any) -> Any:
        if not isinstance(value, str):
            return value
        cleaned = value.strip()
        if not cleaned or cleaned.lower() == "all":
            return None
        return cleaned
