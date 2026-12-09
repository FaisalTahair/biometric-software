"""Module 5 request contracts: exports, ERP queue and connectors."""

from __future__ import annotations

from datetime import date, datetime

from pydantic import AliasChoices, Field

from app.core.enums import ExportFormat, ExportTimeMode, ExportTimeZone
from app.schemas.common import (
    ApiModel,
    PageQuery,
    ReasonOptional,
    ReasonRequired,
)


class ExportArtifactQuery(PageQuery):
    page_size: int = Field(
        default=10,
        ge=1,
        le=200,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
    query: str = Field(
        default="", validation_alias=AliasChoices("search", "query", "q")
    )
    status: str | None = None
    preset_id: str | None = Field(
        default=None, validation_alias=AliasChoices("presetId", "preset_id")
    )
    format: str | None = None


class GenerateExportRequest(ReasonRequired):
    preset_id: str = Field(
        validation_alias=AliasChoices("presetId", "preset_id"),
        min_length=1,
        max_length=64,
    )
    format: ExportFormat = ExportFormat.CSV
    time_mode: ExportTimeMode = Field(
        default=ExportTimeMode.NTP,
        validation_alias=AliasChoices("timeMode", "time_mode"),
    )
    time_zone: ExportTimeZone = Field(
        default=ExportTimeZone.IST,
        validation_alias=AliasChoices("timeZone", "time_zone"),
    )
    from_date: date | None = Field(
        default=None, validation_alias=AliasChoices("fromDate", "from_date")
    )
    to_date: date | None = Field(
        default=None, validation_alias=AliasChoices("toDate", "to_date")
    )
    shift: str | None = None
    department: str | None = None
    terminal_id: str | None = Field(
        default=None, validation_alias=AliasChoices("terminalId", "terminal_id")
    )
    column_mapping_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("columnMappingId", "column_mapping_id"),
    )
    actor: str | None = Field(default=None, max_length=160)


class ErpQueueQuery(PageQuery):
    page_size: int = Field(
        default=10,
        ge=1,
        le=200,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
    query: str = Field(
        default="", validation_alias=AliasChoices("search", "query", "q")
    )
    state: str | None = None
    target: str | None = None


class SyncRetryRequest(ReasonRequired):
    actor: str | None = Field(default=None, max_length=160)


class ApiTokenCreateRequest(ReasonOptional):
    label: str = Field(min_length=1, max_length=160)
    scopes: list[str] = Field(default_factory=list)
    expires_at_utc: datetime | None = Field(
        default=None,
        validation_alias=AliasChoices("expiresAtUtc", "expires_at_utc"),
    )
    actor: str | None = Field(default=None, max_length=160)


class TokenRevokeRequest(ReasonRequired):
    pass


class WebhookCreateRequest(ReasonOptional):
    label: str = Field(min_length=1, max_length=160)
    url: str = Field(min_length=1, max_length=512)
    events: list[str] = Field(default_factory=list)
    actor: str | None = Field(default=None, max_length=160)


class WebhookActionRequest(ReasonRequired):
    pass


class DryRunQuery(ApiModel):
    target: str = "erp"


class ConnectorQuery(PageQuery):
    page_size: int = Field(
        default=50,
        ge=1,
        le=200,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
