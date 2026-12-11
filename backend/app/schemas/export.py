"""Module 5 request contracts: exports, ERP queue and connectors."""

from __future__ import annotations

from datetime import date, datetime
from urllib.parse import urlparse

from pydantic import AliasChoices, Field, field_validator, model_validator

from app.core.enums import ExportFormat, ExportTimeMode, ExportTimeZone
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


def _clean_terms(values: list[str], label: str) -> list[str]:
    cleaned: list[str] = []
    for value in values:
        item = value.strip()
        if not item:
            raise ValueError(f"{label} must not be blank.")
        if len(item) > 80:
            raise ValueError(f"{label} must be 80 characters or fewer.")
        if item not in cleaned:
            cleaned.append(item)
    return cleaned


class ExportArtifactQuery(PageQuery):
    page_size: int = Field(
        default=10,
        ge=1,
        le=200,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
    query: str = Field(
        default="",
        max_length=120,
        validation_alias=AliasChoices("search", "query", "q"),
    )
    status: str | None = Field(default=None, max_length=20)
    preset_id: str | None = Field(
        default=None,
        max_length=64,
        validation_alias=AliasChoices("presetId", "preset_id"),
    )
    format: str | None = Field(default=None, max_length=10)

    @field_validator("query")
    @classmethod
    def _strip_query(cls, value: str) -> str:
        return value.strip()

    @field_validator("status", "preset_id", "format")
    @classmethod
    def _strip_filters(cls, value: str | None) -> str | None:
        return _clean_optional(value)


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
    shift: str | None = Field(default=None, max_length=20)
    department: str | None = Field(default=None, max_length=120)
    terminal_id: str | None = Field(
        default=None,
        max_length=96,
        validation_alias=AliasChoices("terminalId", "terminal_id"),
    )
    column_mapping_id: str | None = Field(
        default=None,
        max_length=64,
        validation_alias=AliasChoices("columnMappingId", "column_mapping_id"),
    )
    actor: str | None = Field(default=None, max_length=160)

    @field_validator("preset_id")
    @classmethod
    def _required_preset(cls, value: str) -> str:
        return stripped(value)

    @field_validator("shift", "department", "terminal_id", "column_mapping_id", "actor")
    @classmethod
    def _optional_filters(cls, value: str | None) -> str | None:
        return _clean_optional(value)

    @model_validator(mode="after")
    def _check_date_range(self) -> "GenerateExportRequest":
        if self.from_date and self.to_date and self.from_date > self.to_date:
            raise ValueError("fromDate must be on or before toDate.")
        return self


class ErpQueueQuery(PageQuery):
    page_size: int = Field(
        default=10,
        ge=1,
        le=200,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
    query: str = Field(
        default="",
        max_length=120,
        validation_alias=AliasChoices("search", "query", "q"),
    )
    state: str | None = Field(default=None, max_length=30)
    target: str | None = Field(default=None, max_length=30)

    @field_validator("query")
    @classmethod
    def _strip_query(cls, value: str) -> str:
        return value.strip()

    @field_validator("state", "target")
    @classmethod
    def _strip_filters(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class SyncRetryRequest(ReasonRequired):
    actor: str | None = Field(default=None, max_length=160)

    @field_validator("actor")
    @classmethod
    def _strip_actor(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class ApiTokenCreateRequest(ReasonOptional):
    label: str = Field(min_length=1, max_length=160)
    scopes: list[str] = Field(default_factory=list, max_length=50)
    expires_at_utc: datetime | None = Field(
        default=None,
        validation_alias=AliasChoices("expiresAtUtc", "expires_at_utc"),
    )
    actor: str | None = Field(default=None, max_length=160)

    @field_validator("label")
    @classmethod
    def _required_label(cls, value: str) -> str:
        return stripped(value)

    @field_validator("scopes")
    @classmethod
    def _clean_scopes(cls, values: list[str]) -> list[str]:
        return _clean_terms(values, "Scope names")

    @field_validator("actor")
    @classmethod
    def _strip_actor(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class TokenRevokeRequest(ReasonRequired):
    pass


class WebhookCreateRequest(ReasonOptional):
    label: str = Field(min_length=1, max_length=160)
    url: str = Field(min_length=1, max_length=512)
    events: list[str] = Field(default_factory=list, max_length=50)
    actor: str | None = Field(default=None, max_length=160)

    @field_validator("label")
    @classmethod
    def _required_label(cls, value: str) -> str:
        return stripped(value)

    @field_validator("url")
    @classmethod
    def _require_http_url(cls, value: str) -> str:
        cleaned = stripped(value)
        parsed = urlparse(cleaned)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError("Webhook URL must be an absolute http(s) URL.")
        return cleaned

    @field_validator("events")
    @classmethod
    def _clean_events(cls, values: list[str]) -> list[str]:
        return _clean_terms(values, "Event names")

    @field_validator("actor")
    @classmethod
    def _strip_actor(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class WebhookActionRequest(ReasonRequired):
    pass


class DryRunQuery(ApiModel):
    target: str = "erp"

    @field_validator("target")
    @classmethod
    def _strip_target(cls, value: str) -> str:
        return value.strip() or "erp"


class ConnectorQuery(PageQuery):
    page_size: int = Field(
        default=50,
        ge=1,
        le=200,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
    query: str = Field(
        default="",
        max_length=120,
        validation_alias=AliasChoices("search", "query", "q"),
    )

    @field_validator("query")
    @classmethod
    def _strip_query(cls, value: str) -> str:
        return value.strip()
