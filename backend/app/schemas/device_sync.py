"""Device fleet, command and USB import request contracts."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import AliasChoices, Field

from app.core.enums import AttendanceMethod, DeviceStatus, PunchDirection
from app.schemas.common import ApiModel, PageQuery, ReasonRequired


class DeviceQuery(PageQuery):
    page_size: int = Field(
        default=8,
        ge=1,
        le=200,
        validation_alias=AliasChoices("pageSize", "page_size"),
    )
    query: str = Field(
        default="",
        validation_alias=AliasChoices("search", "query", "q"),
    )
    status: str | None = None
    zone: str | None = None
    mode: str | None = None


class DeviceCommandRequest(ReasonRequired):
    actor: str | None = None


class UsbImportRow(ApiModel):
    id: str = Field(min_length=1, max_length=96)
    employee_code: str = Field(
        default="", max_length=40, validation_alias=AliasChoices("employeeCode", "employee_code")
    )
    employee_name: str | None = Field(
        default=None, validation_alias=AliasChoices("employeeName", "employee_name")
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
    note: str | None = None
    sequence_no: int | None = Field(
        default=None, validation_alias=AliasChoices("sequenceNo", "sequence_no")
    )
    device_event_id: str | None = Field(
        default=None, validation_alias=AliasChoices("deviceEventId", "device_event_id")
    )


class UsbImportRequest(ReasonRequired):
    device_id: str = Field(validation_alias=AliasChoices("deviceId", "device_id"))
    file_name: str | None = Field(
        default=None, validation_alias=AliasChoices("fileName", "file_name")
    )
    size_bytes: int | None = Field(
        default=None, validation_alias=AliasChoices("sizeBytes", "size_bytes")
    )
    checksum: str | None = None
    exported_at_utc: datetime | None = Field(
        default=None, validation_alias=AliasChoices("exportedAtUtc", "exported_at_utc")
    )
    rows: list[UsbImportRow] = Field(min_length=1, max_length=5000)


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
        default=None, validation_alias=AliasChoices("employeeName", "employee_name")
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
        default=None, validation_alias=AliasChoices("clockOffsetMs", "clock_offset_ms")
    )
    sequence_no: int | None = Field(
        default=None, validation_alias=AliasChoices("sequenceNo", "sequence_no")
    )
    match_score: float | None = Field(
        default=None, validation_alias=AliasChoices("matchScore", "match_score")
    )
    method: AttendanceMethod = AttendanceMethod.NONE
    template_id: str | None = Field(
        default=None, validation_alias=AliasChoices("templateId", "template_id")
    )


class EdgeIngestRequest(ApiModel):
    device_id: str = Field(validation_alias=AliasChoices("deviceId", "device_id"))
    clock_offset_ms: int | None = Field(
        default=None, validation_alias=AliasChoices("clockOffsetMs", "clock_offset_ms")
    )
    audit_reason: str | None = Field(
        default=None, validation_alias=AliasChoices("auditReason", "audit_reason")
    )
    punches: list[EdgePunch] = Field(min_length=1, max_length=1000)


class HeartbeatRequest(ApiModel):
    device_id: str = Field(validation_alias=AliasChoices("deviceId", "device_id"))
    status: DeviceStatus = DeviceStatus.ONLINE
    uptime_seconds: int | None = Field(
        default=None, validation_alias=AliasChoices("uptimeSeconds", "uptime_seconds")
    )
    queued_punches: int | None = Field(
        default=None, validation_alias=AliasChoices("queuedPunches", "queued_punches")
    )
    raw_clock_offset_ms: int | None = Field(
        default=None, validation_alias=AliasChoices("rawClockOffsetMs", "raw_clock_offset_ms")
    )
    ntp_offset_ms: int | None = Field(
        default=None, validation_alias=AliasChoices("ntpOffsetMs", "ntp_offset_ms")
    )
    rtc_drift_ppm: float | None = Field(
        default=None, validation_alias=AliasChoices("rtcDriftPpm", "rtc_drift_ppm")
    )
    firmware_version: str | None = Field(
        default=None, max_length=40, validation_alias=AliasChoices("firmwareVersion", "firmware_version")
    )
    app_version: str | None = Field(
        default=None, max_length=40, validation_alias=AliasChoices("appVersion", "app_version")
    )
    templates_face: int | None = Field(
        default=None, validation_alias=AliasChoices("templatesFace", "templates_face")
    )
    templates_fingerprint: int | None = Field(
        default=None, validation_alias=AliasChoices("templatesFingerprint", "templates_fingerprint")
    )
    attendance_log_count: int | None = Field(
        default=None, validation_alias=AliasChoices("attendanceLogCount", "attendance_log_count")
    )
