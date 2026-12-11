"""Device fleet, command and USB import request contracts."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import AliasChoices, Field, field_validator

from app.core.enums import AttendanceMethod, DeviceStatus, PunchDirection
from app.schemas.common import ApiModel, PageQuery, ReasonRequired, stripped

_MAX_OFFSET_MS = 86_400_000  # one day — anything larger is not a clock offset


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class DeviceQuery(PageQuery):
    page_size: int = Field(
        default=8,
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
    zone: str | None = Field(default=None, max_length=120)
    mode: str | None = Field(default=None, max_length=20)

    @field_validator("query")
    @classmethod
    def _strip_query(cls, value: str) -> str:
        return value.strip()

    @field_validator("status", "zone", "mode")
    @classmethod
    def _strip_filters(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class DeviceCommandRequest(ReasonRequired):
    actor: str | None = Field(default=None, max_length=160)

    @field_validator("actor")
    @classmethod
    def _strip_actor(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class UsbImportRow(ApiModel):
    id: str = Field(min_length=1, max_length=96)
    employee_code: str = Field(
        default="", max_length=40, validation_alias=AliasChoices("employeeCode", "employee_code")
    )
    employee_name: str | None = Field(
        default=None,
        max_length=160,
        validation_alias=AliasChoices("employeeName", "employee_name"),
    )
    punch_type: PunchDirection = Field(
        validation_alias=AliasChoices("punchType", "punch_type")
    )
    raw_at_utc: datetime = Field(
        validation_alias=AliasChoices("rawAtUtc", "raw_at_utc")
    )
    corrected_at_utc: datetime = Field(
        validation_alias=AliasChoices("correctedAtUtc", "corrected_at_utc")
    )
    flag: Literal["ok", "duplicate", "outlier"] = "ok"
    note: str | None = Field(default=None, max_length=500)
    sequence_no: int | None = Field(
        default=None, ge=0, validation_alias=AliasChoices("sequenceNo", "sequence_no")
    )
    device_event_id: str | None = Field(
        default=None,
        max_length=96,
        validation_alias=AliasChoices("deviceEventId", "device_event_id"),
    )

    @field_validator("id")
    @classmethod
    def _required_text(cls, value: str) -> str:
        return stripped(value)

    @field_validator("employee_code")
    @classmethod
    def _strip_code(cls, value: str) -> str:
        return value.strip()

    @field_validator("employee_name", "note", "device_event_id")
    @classmethod
    def _optional_text(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class UsbImportRequest(ReasonRequired):
    device_id: str = Field(
        min_length=1,
        max_length=96,
        validation_alias=AliasChoices("deviceId", "device_id"),
    )
    file_name: str | None = Field(
        default=None,
        max_length=255,
        validation_alias=AliasChoices("fileName", "file_name"),
    )
    size_bytes: int | None = Field(
        default=None,
        ge=0,
        validation_alias=AliasChoices("sizeBytes", "size_bytes"),
    )
    checksum: str | None = Field(default=None, max_length=128)
    exported_at_utc: datetime | None = Field(
        default=None, validation_alias=AliasChoices("exportedAtUtc", "exported_at_utc")
    )
    rows: list[UsbImportRow] = Field(min_length=1, max_length=5000)

    @field_validator("device_id")
    @classmethod
    def _required_text(cls, value: str) -> str:
        return stripped(value)

    @field_validator("file_name", "checksum")
    @classmethod
    def _optional_text(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class EdgePunch(ApiModel):
    """One punch as queued in the terminal outbox."""

    device_event_id: str = Field(
        min_length=1,
        max_length=96,
        validation_alias=AliasChoices("deviceEventId", "device_event_id"),
    )
    employee_code: str = Field(
        default="", max_length=40, validation_alias=AliasChoices("employeeCode", "employee_code")
    )
    employee_name: str | None = Field(
        default=None,
        max_length=160,
        validation_alias=AliasChoices("employeeName", "employee_name"),
    )
    punch_type: PunchDirection = Field(
        validation_alias=AliasChoices("punchType", "punch_type")
    )
    raw_at_utc: datetime = Field(
        validation_alias=AliasChoices("rawAtUtc", "raw_at_utc")
    )
    corrected_at_utc: datetime | None = Field(
        default=None, validation_alias=AliasChoices("correctedAtUtc", "corrected_at_utc")
    )
    clock_offset_ms: int | None = Field(
        default=None,
        ge=-_MAX_OFFSET_MS,
        le=_MAX_OFFSET_MS,
        validation_alias=AliasChoices("clockOffsetMs", "clock_offset_ms"),
    )
    sequence_no: int | None = Field(
        default=None, ge=0, validation_alias=AliasChoices("sequenceNo", "sequence_no")
    )
    match_score: float | None = Field(
        default=None,
        ge=0,
        le=100,
        validation_alias=AliasChoices("matchScore", "match_score"),
    )
    method: AttendanceMethod = AttendanceMethod.NONE
    template_id: str | None = Field(
        default=None,
        max_length=96,
        validation_alias=AliasChoices("templateId", "template_id"),
    )

    @field_validator("device_event_id")
    @classmethod
    def _required_text(cls, value: str) -> str:
        return stripped(value)

    @field_validator("employee_code")
    @classmethod
    def _strip_code(cls, value: str) -> str:
        return value.strip()

    @field_validator("employee_name", "template_id")
    @classmethod
    def _optional_text(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class EdgeIngestRequest(ApiModel):
    device_id: str = Field(
        min_length=1,
        max_length=96,
        validation_alias=AliasChoices("deviceId", "device_id"),
    )
    clock_offset_ms: int | None = Field(
        default=None,
        ge=-_MAX_OFFSET_MS,
        le=_MAX_OFFSET_MS,
        validation_alias=AliasChoices("clockOffsetMs", "clock_offset_ms"),
    )
    audit_reason: str | None = Field(
        default=None,
        max_length=500,
        validation_alias=AliasChoices("auditReason", "audit_reason"),
    )
    punches: list[EdgePunch] = Field(min_length=1, max_length=1000)

    @field_validator("device_id")
    @classmethod
    def _required_text(cls, value: str) -> str:
        return stripped(value)

    @field_validator("audit_reason")
    @classmethod
    def _optional_text(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class HeartbeatRequest(ApiModel):
    device_id: str = Field(
        min_length=1,
        max_length=96,
        validation_alias=AliasChoices("deviceId", "device_id"),
    )
    status: DeviceStatus = DeviceStatus.ONLINE
    uptime_seconds: int | None = Field(
        default=None,
        ge=0,
        validation_alias=AliasChoices("uptimeSeconds", "uptime_seconds"),
    )
    queued_punches: int | None = Field(
        default=None,
        ge=0,
        validation_alias=AliasChoices("queuedPunches", "queued_punches"),
    )
    raw_clock_offset_ms: int | None = Field(
        default=None,
        ge=-_MAX_OFFSET_MS,
        le=_MAX_OFFSET_MS,
        validation_alias=AliasChoices("rawClockOffsetMs", "raw_clock_offset_ms"),
    )
    ntp_offset_ms: int | None = Field(
        default=None,
        ge=-_MAX_OFFSET_MS,
        le=_MAX_OFFSET_MS,
        validation_alias=AliasChoices("ntpOffsetMs", "ntp_offset_ms"),
    )
    rtc_drift_ppm: float | None = Field(
        default=None,
        ge=-10_000,
        le=10_000,
        validation_alias=AliasChoices("rtcDriftPpm", "rtc_drift_ppm"),
    )
    firmware_version: str | None = Field(
        default=None, max_length=40, validation_alias=AliasChoices("firmwareVersion", "firmware_version")
    )
    app_version: str | None = Field(
        default=None, max_length=40, validation_alias=AliasChoices("appVersion", "app_version")
    )
    templates_face: int | None = Field(
        default=None, ge=0, validation_alias=AliasChoices("templatesFace", "templates_face")
    )
    templates_fingerprint: int | None = Field(
        default=None,
        ge=0,
        validation_alias=AliasChoices("templatesFingerprint", "templates_fingerprint"),
    )
    attendance_log_count: int | None = Field(
        default=None,
        ge=0,
        validation_alias=AliasChoices("attendanceLogCount", "attendance_log_count"),
    )

    @field_validator("device_id")
    @classmethod
    def _required_text(cls, value: str) -> str:
        return stripped(value)

    @field_validator("firmware_version", "app_version")
    @classmethod
    def _optional_text(cls, value: str | None) -> str | None:
        return _clean_optional(value)
