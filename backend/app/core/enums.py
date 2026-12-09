"""Canonical domain enums shared by the ORM models and API layer.

String values intentionally match ``frontend/src/api/*`` and
``frontend/src/store/types.ts`` so the UI can consume API payloads unchanged.
"""

from __future__ import annotations

from enum import StrEnum


class RoleSlug(StrEnum):
    SUPER_ADMIN = "super_admin"
    HR_ATTENDANCE_MANAGER = "hr_attendance_manager"
    DEVICE_OPERATOR = "device_operator"
    AUDITOR = "auditor"


class UserStatus(StrEnum):
    ACTIVE = "active"
    DISABLED = "disabled"


class BiometricMode(StrEnum):
    FACE = "face"
    FINGERPRINT = "fingerprint"


class EnrollmentMode(StrEnum):
    FACE = "face"
    FINGER = "finger"
    FACE_FINGER = "face_fingerprint"


class EmployeeStatus(StrEnum):
    ACTIVE = "active"
    INACTIVE = "inactive"


class TemplateKind(StrEnum):
    FACE = "face"
    FINGERPRINT = "fingerprint"


class TemplateStatus(StrEnum):
    SYNCED = "synced"
    PENDING_PUSH = "pending_push"
    FAILED = "failed"
    NOT_ENROLLED = "not_enrolled"


class DeviceStatus(StrEnum):
    ONLINE = "online"
    OFFLINE = "offline"
    DEGRADED = "degraded"


class DeviceClockState(StrEnum):
    SYNCED = "synced"
    DRIFTING = "drifting"
    STALE = "stale"


class PunchDirection(StrEnum):
    IN = "IN"
    OUT = "OUT"


class ShiftCode(StrEnum):
    A = "A"
    B = "B"
    C = "C"


class AttendanceStatus(StrEnum):
    VERIFIED = "verified"
    PENDING = "pending"
    FLAGGED = "flagged"
    UNMAPPED = "unmapped"


class AttendanceMethod(StrEnum):
    ONE_TO_ONE = "1:1"
    ONE_TO_N = "1:N"
    NONE = "none"


class AttendanceSource(StrEnum):
    EDGE_SYNC = "edge_sync"
    LIVE_STREAM = "live_stream"


class ErpSyncStatus(StrEnum):
    SYNCED = "synced"
    QUEUED = "queued"
    FAILED = "failed"
    SKIPPED = "skipped"


class UnmappedResolutionAction(StrEnum):
    MAPPED = "mapped"
    FLAGGED = "flagged"
    IGNORED = "ignored"


class ExportFormat(StrEnum):
    CSV = "csv"
    XLSX = "xlsx"
    JSON = "json"
    XML = "xml"


class ExportTimeMode(StrEnum):
    NTP = "ntp"
    RAW = "raw"


class ExportTimeZone(StrEnum):
    IST = "Asia/Kolkata"
    UTC = "UTC"


class ExportStatus(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    READY = "ready"
    FAILED = "failed"


class SyncTarget(StrEnum):
    ERP = "erp"
    HRMS = "hrms"
    PAYROLL = "payroll"


class SyncJobState(StrEnum):
    PENDING = "pending"
    SENT = "sent"
    FAILED = "failed"
    DEAD_LETTER = "dead_letter"


class TokenStatus(StrEnum):
    ACTIVE = "active"
    REVOKED = "revoked"


class WebhookStatus(StrEnum):
    ACTIVE = "active"
    DISABLED = "disabled"


class AuditOutcome(StrEnum):
    SUCCESS = "success"
    DENIED = "denied"
    FAILED = "failed"


class AuditModule(StrEnum):
    AUTH = "auth"
    USERS = "users"
    ROLES = "roles"
    ATTENDANCE = "attendance"
    EMPLOYEES = "employees"
    DEVICES = "devices"
    EXPORTS = "exports"
    INTEGRATIONS = "integrations"
    UPDATES = "updates"
    BACKUPS = "backups"
    SYSTEM = "system"


class ReleaseComponent(StrEnum):
    CONSOLE = "console"
    EDGE_AGENT = "edge_agent"
    FACE_FIRMWARE = "face_firmware"
    FINGERPRINT_FIRMWARE = "fingerprint_firmware"


class RolloutState(StrEnum):
    AVAILABLE = "available"
    QUEUED = "queued"
    DOWNLOADING = "downloading"
    VERIFYING = "verifying"
    INSTALLED = "installed"
    FAILED_ROLLED_BACK = "failed_rolled_back"


class SignatureStatus(StrEnum):
    VERIFIED = "verified"
    UNVERIFIED = "unverified"
    FAILED = "failed"


class RolloutTaskState(StrEnum):
    QUEUED = "queued"
    IN_PROGRESS = "in_progress"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    ROLLED_BACK = "rolled_back"


class BackupKind(StrEnum):
    SCHEDULED = "scheduled"
    MANUAL = "manual"
    PRE_RESTORE = "pre_restore"


class RestoreStatus(StrEnum):
    VERIFIED = "verified"
    PENDING = "pending"
    FAILED = "failed"
