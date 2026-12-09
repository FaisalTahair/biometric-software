"""Dashboard query contract."""

from __future__ import annotations

from pydantic import AliasChoices, Field

from app.schemas.common import ApiModel


class DashboardQuery(ApiModel):
    terminal_id: str | None = Field(
        default=None, validation_alias=AliasChoices("terminalId", "terminal_id")
    )
    shift: str | None = None
    status: str | None = None
    query: str = Field(
        default="",
        validation_alias=AliasChoices("search", "query", "q"),
    )
    limit: int = Field(default=20, ge=1, le=100)
