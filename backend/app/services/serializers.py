"""Payload builders matching the camelCase contracts in ``frontend/src/api``.

The browser fixtures are the source of truth for field names.  These helpers keep
that mapping in one place so routers only deal with domain objects.
"""

from __future__ import annotations

import math
from datetime import date, datetime, timedelta, timezone
from typing import Any, Iterable

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.enums import (
    AttendanceStatus,
    DeviceStatus,
    TemplateKind,
    TemplateStatus,
    UnmappedResolutionAction,
)
from app.core.rbac import ROLE_DEFINITIONS_BY_SLUG
from app.core.security import utcnow
from app.db.models import (
    AttendanceLog,
    AuditLog,
    BiometricDevice,
    BiometricTemplate,
    BackupSnapshot,
    ComplianceExport,
    ConsoleUser,
    Employee,
    EmployeeTerminalSync,
    ErpSyncJob,
    ExportJob,
    ApiToken,
    RetentionPolicy,
    UpdatePackage,
    UserSession,
    WebhookEndpoint,
)

IST = timezone(timedelta(hours=5, minutes=30))

_STATUS_RANK = {
    DeviceStatus.OFFLINE: 0,
    DeviceStatus.DEGRADED: 1,
    DeviceStatus.ONLINE: 2,
}

_LATEST_FIRMWARE = {"face": "3.8.2", "fingerprint": "2.9.4"}


def as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def iso_z(value: datetime | None) -> str | None:
    moment = as_utc(value)
    if moment is None:
        return None
    return moment.isoformat().replace("+00:00", "Z")


def epoch_ms(value: datetime | None) -> int | None:
    moment = as_utc(value)
    if moment is None:
        return None
    return int(moment.timestamp() * 1000)


def value_of(value: Any) -> Any:
    return value.value if hasattr(value, "value") else value


def page_window(
    rows: Iterable[dict[str, Any]], total: int, page: int, page_size: int
) -> dict[str, Any]:
    page_count = max(1, math.ceil(total / page_size))
    clamped = min(max(1, page), page_count)
    start = (clamped - 1) * page_size
    return {
        "rows": list(rows),
        "page": clamped,
        "pageCount": page_count,
        "total": total,
        "from": 0 if total == 0 else start + 1,
        "to": min(total, start + page_size),
    }


def resolve_page(page: int, page_size: int, total: int) -> int:
    page_count = max(1, math.ceil(total / page_size))
    return min(max(1, page), page_count)


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------


def role_payload(role_id: str) -> dict[str, Any]:
    definition = ROLE_DEFINITIONS_BY_SLUG.get(role_id)  # type: ignore[arg-type]
    if definition is None:
        return {
            "slug": role_id,
            "label": role_id.replace("_", " ").title(),
            "description": "",
            "scope": "",
            "permissions": [],
            "grants": [],
        }
    return {
        "slug": definition.slug.value,
        "label": definition.label,
        "description": definition.description,
        "scope": definition.scope,
        "permissions": list(definition.permissions),
        "grants": list(definition.grants),
    }


def serialize_user(user: ConsoleUser, *, host: str) -> dict[str, Any]:
    return {
        "id": user.id,
        "username": user.username,
        "displayName": user.display_name,
        "email": user.email,
        "operatorId": user.operator_id,
        "role": user.role_id,
        "site": user.site,
        "host": host,
        "lastLoginAt": iso_z(user.last_login_at) or iso_z(utcnow()),
    }


def serialize_session(session: UserSession) -> dict[str, Any]:
    return {
        "issuedAt": epoch_ms(session.issued_at),
        "expiresAt": epoch_ms(session.expires_at),
        "issuedAtUtc": iso_z(session.issued_at),
        "expiresAtUtc": iso_z(session.expires_at),
    }


def auth_bundle(
    user: ConsoleUser,
    session: UserSession,
    *,
    host: str,
    token: str | None = None,
) -> dict[str, Any]:
    role = role_payload(user.role_id)
    payload: dict[str, Any] = {
        "user": serialize_user(user, host=host),
        "session": serialize_session(session),
        "role": role,
        "permissions": role["grants"],
        "rolePermissions": role["grants"],
        "roleLabels": role["permissions"],
        "issuedAt": epoch_ms(session.issued_at),
        "expiresAt": epoch_ms(session.expires_at),
        "issuedAtUtc": iso_z(session.issued_at),
        "expiresAtUtc": iso_z(session.expires_at),
    }
    if token is not None:
        payload["token"] = token
    return payload


# ---------------------------------------------------------------------------
# Attendance
# ---------------------------------------------------------------------------


def _verification_status(log: AttendanceLog) -> str:
    if log.resolution_action == UnmappedResolutionAction.MAPPED:
        return "manual_override"
    if log.status == AttendanceStatus.VERIFIED:
        return "verified"
    if log.status == AttendanceStatus.FLAGGED:
        return "failed"
    return "pending"


def serialize_punch(log: AttendanceLog, *, wait_minutes: int | None = None) -> dict[str, Any]:
    device = log.device
    payload: dict[str, Any] = {
        "id": log.id,
        "punchId": log.punch_id,
        "deviceEventId": log.device_event_id,
        "employeeId": log.employee_id,
        "employeeCode": log.employee_code,
        "employeeName": log.employee_name,
        "department": log.department,
        "mode": value_of(log.mode),
        "terminalId": log.device_id,
        "terminalName": device.name if device else log.device_id,
        "terminalLocation": device.location if device else "",
        "punchType": value_of(log.punch_type),
        "shift": value_of(log.shift),
        "businessDate": log.business_date.isoformat(),
        "occurredAtUtc": iso_z(log.occurred_at_utc),
        "rawOccurredAtUtc": iso_z(log.raw_occurred_at_utc),
        "ntpTimeUtc": iso_z(log.ntp_time_utc),
        "receivedAtUtc": iso_z(log.received_at_utc),
        "clockOffsetMs": log.clock_offset_ms,
        "timeZone": log.time_zone,
        "status": value_of(log.status),
        "statusNote": log.status_note,
        "matchScore": log.match_score,
        "method": value_of(log.method),
        "photoRef": log.photo_ref,
        "auditRef": log.audit_ref,
        "erp": {
            "status": value_of(log.erp_status),
            "batchId": log.erp_batch_id,
            "syncedAtUtc": iso_z(log.erp_synced_at),
            "message": log.erp_message,
        },
        "source": value_of(log.source),
    }

    if log.unmapped_template_id or log.status == AttendanceStatus.UNMAPPED:
        payload["unmapped"] = {
            "templateId": log.unmapped_template_id or log.employee_code,
            "firstSeenAtUtc": iso_z(log.unmapped_first_seen_at or log.occurred_at_utc),
            "occurrences": log.unmapped_occurrences,
        }

    if log.resolution_action:
        payload["resolution"] = {
            "action": value_of(log.resolution_action),
            "templateId": log.resolution_template_id
            or log.unmapped_template_id
            or log.employee_code,
            "reason": log.resolution_reason or "",
            "resolvedBy": log.resolved_by or "",
            "resolvedAtUtc": iso_z(log.resolved_at),
            "employeeId": log.resolution_employee_id,
        }

    if wait_minutes is not None:
        payload["waitMinutes"] = wait_minutes
        payload["waitLabel"] = _format_elapsed(wait_minutes)

    return payload


def _format_elapsed(minutes: int) -> str:
    if minutes < 60:
        return f"{minutes} min"
    hours = minutes // 60
    rest = minutes % 60
    if hours < 24:
        return f"{hours} h" if rest == 0 else f"{hours} h {rest} m"
    days = hours // 24
    rem = hours % 24
    return f"{days} d" if rem == 0 else f"{days} d {rem} h"


def serialize_dashboard_punch(log: AttendanceLog) -> dict[str, Any]:
    device = log.device
    return {
        "id": log.id,
        "deviceEventId": log.device_event_id,
        "employeeId": log.employee_id,
        "employeeCode": log.employee_code,
        "employeeName": log.employee_name,
        "department": log.department,
        "mode": value_of(log.mode),
        "terminalId": log.device_id,
        "terminalName": device.name if device else log.device_id,
        "terminalLocation": device.location if device else "",
        "punchType": value_of(log.punch_type),
        "shift": value_of(log.shift),
        "occurredAtUtc": iso_z(log.occurred_at_utc),
        "ntpTimeUtc": iso_z(log.ntp_time_utc),
        "receivedAtUtc": iso_z(log.received_at_utc),
        "clockOffsetMs": log.clock_offset_ms,
        "timeZone": log.time_zone,
        "verification": {
            "status": _verification_status(log),
            "score": log.match_score,
            "method": value_of(log.method),
            "note": log.status_note,
        },
        "photoRef": log.photo_ref,
        "auditRef": log.audit_ref,
        "receivedVia": value_of(log.source),
    }


def dashboard_terminal(device: BiometricDevice) -> dict[str, Any]:
    return {
        "id": device.id,
        "name": device.name,
        "location": device.location,
        "mode": value_of(device.mode),
        "status": "offline" if device.status == DeviceStatus.OFFLINE else "online",
        "lastHeartbeatAtUtc": iso_z(device.last_heartbeat_at),
        "ntpOffsetMs": device.ntp_offset_ms,
    }


# ---------------------------------------------------------------------------
# Employees
# ---------------------------------------------------------------------------


def _template_summary(employee: Employee, kind: TemplateKind) -> dict[str, Any]:
    template = next((item for item in employee.templates if item.kind == kind), None)
    if template is None:
        return {
            "kind": kind.value,
            "templateId": None,
            "status": TemplateStatus.NOT_ENROLLED.value,
            "enrolled": False,
            "templateCount": 0,
            "quality": None,
            "enrolledAtUtc": None,
            "lastPushAtUtc": None,
            "lastError": None,
        }
    return {
        "kind": kind.value,
        "templateId": template.template_id,
        "status": value_of(template.status),
        "enrolled": template.enrolled,
        "templateCount": template.template_count,
        "quality": template.quality,
        "enrolledAtUtc": iso_z(template.enrolled_at),
        "lastPushAtUtc": iso_z(template.last_push_at),
        "lastError": template.last_error,
    }


def _terminal_sync(row: EmployeeTerminalSync) -> dict[str, Any]:
    return {
        "terminalId": row.terminal_id,
        "kind": value_of(row.kind),
        "status": value_of(row.status),
        "syncedAtUtc": iso_z(row.synced_at),
        "queuedAtUtc": iso_z(row.queued_at),
        "lastError": row.last_error,
    }


def serialize_employee(
    employee: Employee,
    *,
    audit_trail: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    syncs = sorted(
        employee.terminal_syncs,
        key=lambda row: (row.terminal_id, value_of(row.kind)),
    )
    return {
        "id": employee.id,
        "code": employee.code,
        "name": employee.name,
        "department": employee.department,
        "designation": employee.designation,
        "shift": value_of(employee.shift),
        "status": value_of(employee.status),
        "email": employee.email,
        "phone": employee.phone,
        "joinedOn": employee.joined_on.isoformat(),
        "face": _template_summary(employee, TemplateKind.FACE),
        "fingerprint": _template_summary(employee, TemplateKind.FINGERPRINT),
        "terminalSync": [_terminal_sync(row) for row in syncs],
        "lastUpdatedAtUtc": iso_z(employee.last_updated_at),
        "auditRef": employee.audit_ref,
        "auditTrail": audit_trail or [],
    }


_EMPLOYEE_AUDIT_ACTION = {
    "employees.create": "profile_updated",
    "employees.enroll": "template_enrolled",
    "employees.template_push": "template_push_queued",
    "employees.update": "profile_updated",
}

_EMPLOYEE_AUDIT_ACTIONS = tuple(_EMPLOYEE_AUDIT_ACTION)


def employee_audit_trail(
    session: Session, employee: Employee, *, limit: int = 6
) -> list[dict[str, Any]]:
    rows = session.scalars(
        select(AuditLog)
        .where(
            AuditLog.module == "employees",
            AuditLog.action.in_(_EMPLOYEE_AUDIT_ACTIONS),
            or_(
                AuditLog.target_resource.ilike(f"%{employee.code}%"),
                AuditLog.target_resource.ilike(f"%{employee.name}%"),
            ),
        )
        .order_by(AuditLog.timestamp_utc.desc(), AuditLog.sequence_no.desc())
        .limit(limit)
    ).all()
    return [
        {
            "id": row.audit_ref,
            "action": _EMPLOYEE_AUDIT_ACTION.get(row.action, "template_synced"),
            "detail": _audit_detail(row),
            "actor": row.actor_name,
            "atUtc": iso_z(row.timestamp_utc),
        }
        for row in rows
    ]


# ---------------------------------------------------------------------------
# Devices
# ---------------------------------------------------------------------------


def serialize_device(
    device: BiometricDevice,
    *,
    audit_trail: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    return {
        "id": device.id,
        "name": device.name,
        "mode": value_of(device.mode),
        "zone": device.zone,
        "location": device.location,
        "model": device.model,
        "serial": device.serial,
        "ipAddress": device.ip_address,
        "macAddress": device.mac_address,
        "status": value_of(device.status),
        "lastHeartbeatAtUtc": iso_z(device.last_heartbeat_at),
        "lastSyncAtUtc": iso_z(device.last_sync_at),
        "lastTemplatePushAtUtc": iso_z(device.last_template_push_at),
        "lastNtpSyncAtUtc": iso_z(device.last_ntp_sync_at),
        "lastRestartAtUtc": iso_z(device.last_restart_at),
        "lastUsbImportAtUtc": iso_z(device.last_usb_import_at),
        "uptimeSeconds": device.uptime_seconds,
        "queuedPunches": device.queued_punches,
        "firmwareVersion": device.firmware_version,
        "appVersion": device.app_version,
        "ntpOffsetMs": device.ntp_offset_ms,
        "rtcDriftPpm": device.rtc_drift_ppm,
        "ntpServer": device.ntp_server,
        "templates": {
            "face": device.templates_face,
            "fingerprint": device.templates_fingerprint,
        },
        "templateTargets": {
            "face": device.template_target_face,
            "fingerprint": device.template_target_fingerprint,
        },
        "storage": {
            "attendanceLogs": device.attendance_log_count,
            "auditLogs": device.audit_log_count,
        },
        "pendingCommands": device.pending_commands,
        "auditRef": device.audit_ref,
        "auditTrail": audit_trail or [],
    }


_DEVICE_AUDIT_ACTION = {
    "devices.ntp_sync": "ntp_sync",
    "devices.template_push": "template_push",
    "devices.restart": "restart",
    "devices.usb_import": "usb_import",
}

_DEVICE_AUDIT_ACTIONS = tuple(_DEVICE_AUDIT_ACTION)


def _audit_detail(row: AuditLog) -> str:
    detail = row.action_label
    if row.reason:
        detail = f"{detail}. {row.reason}"
    return detail


def device_audit_trail(
    session: Session, device: BiometricDevice, *, limit: int = 6
) -> list[dict[str, Any]]:
    rows = session.scalars(
        select(AuditLog)
        .where(
            AuditLog.module == "devices",
            AuditLog.action.in_(_DEVICE_AUDIT_ACTIONS),
            AuditLog.target_resource.ilike(f"%{device.id}%"),
        )
        .order_by(AuditLog.timestamp_utc.desc(), AuditLog.sequence_no.desc())
        .limit(limit)
    ).all()
    return [
        {
            "id": row.audit_ref,
            "action": _DEVICE_AUDIT_ACTION.get(
                row.action,
                "clock_drift" if "clock" in row.action else "heartbeat_lost",
            ),
            "detail": _audit_detail(row),
            "actor": row.actor_name,
            "atUtc": iso_z(row.timestamp_utc),
        }
        for row in rows
    ]


def clock_state(device: BiometricDevice, tolerance_ms: int) -> str:
    if device.status == DeviceStatus.OFFLINE:
        return "stale"
    return "drifting" if abs(device.ntp_offset_ms) >= tolerance_ms else "synced"


def device_sort_key(device: BiometricDevice) -> tuple[int, str]:
    return (_STATUS_RANK.get(device.status, 3), device.id)


def latest_firmware(mode: Any) -> str:
    return _LATEST_FIRMWARE.get(str(value_of(mode)), "")


def now_utc() -> datetime:
    return as_utc(utcnow())  # type: ignore[return-value]


def business_date_ist(moment: datetime) -> date:
    return as_utc(moment).astimezone(IST).date()  # type: ignore[union-attr]


def erp_status_value(value: Any) -> str:
    return str(value_of(value))


# ---------------------------------------------------------------------------
# Module 5: exports, ERP queue and connectors
# ---------------------------------------------------------------------------


def serialize_export_artifact(job: ExportJob) -> dict[str, Any]:
    mapping = job.column_mapping or {}
    payload: dict[str, Any] = {
        "id": job.id,
        "presetId": job.preset_id,
        "presetName": job.preset_name,
        "format": value_of(job.format),
        "fileName": job.file_name,
        "recordCount": job.record_count,
        "sizeBytes": job.size_bytes,
        "timeMode": value_of(job.time_mode),
        "timeZone": value_of(job.time_zone),
        "scopeSummary": job.scope_summary,
        "status": value_of(job.status),
        "requestedBy": job.requested_by,
        "createdAtUtc": iso_z(job.created_at),
        "auditRef": job.audit_ref,
        "reason": job.reason,
        "signed": job.signed,
        "expiresAtUtc": iso_z(job.expires_at),
        "downloadPath": job.download_path
        or f"/api/v1/exports/artifacts/{job.id}/download",
        "errorMessage": job.error_message,
    }
    if mapping:
        payload["columnMapping"] = {
            "id": mapping.get("id", job.column_mapping_id),
            "label": mapping.get("label", job.column_mapping_label),
            "rulesId": mapping.get("rulesId", ""),
            "delimiter": mapping.get("delimiter", ","),
            "headerCase": mapping.get("headerCase", "title"),
        }
    return payload


def serialize_sync_job(job: ErpSyncJob) -> dict[str, Any]:
    return {
        "id": job.id,
        "batchRef": job.batch_ref,
        "target": value_of(job.target),
        "dataset": job.dataset,
        "periodLabel": job.period_label,
        "recordCount": job.record_count,
        "state": value_of(job.state),
        "attemptCount": job.attempt_count,
        "maxAttempts": job.max_attempts,
        "lastAttemptAtUtc": iso_z(job.last_attempt_at),
        "nextRetryAtUtc": iso_z(job.next_retry_at),
        "failureCode": job.failure_code,
        "failureMessage": job.failure_message,
        "requiresSupervisorApproval": job.requires_supervisor_approval,
        "payrollLocked": job.payroll_locked,
        "createdAtUtc": iso_z(job.created_at),
        "auditRef": job.audit_ref,
    }


def serialize_api_token(token: ApiToken) -> dict[str, Any]:
    return {
        "id": token.id,
        "label": token.label,
        "prefix": token.prefix,
        "maskedSecret": token.masked_secret,
        "scopes": list(token.scopes or []),
        "createdAtUtc": iso_z(token.created_at),
        "lastUsedAtUtc": iso_z(token.last_used_at),
        "expiresAtUtc": iso_z(token.expires_at),
        "status": value_of(token.status),
        "revokedAtUtc": iso_z(token.revoked_at),
    }


def serialize_webhook(webhook: WebhookEndpoint) -> dict[str, Any]:
    return {
        "id": webhook.id,
        "label": webhook.label,
        "url": webhook.url,
        "events": list(webhook.events or []),
        "maskedSecret": webhook.masked_secret,
        "status": value_of(webhook.status),
        "createdAtUtc": iso_z(webhook.created_at),
        "lastDeliveryAtUtc": iso_z(webhook.last_delivery_at),
        "failureCount": webhook.failure_count,
    }


# ---------------------------------------------------------------------------
# Module 6: admin, audit, updates, backups and retention
# ---------------------------------------------------------------------------


def serialize_console_user(user: ConsoleUser) -> dict[str, Any]:
    return {
        "id": user.id,
        "username": user.username,
        "displayName": user.display_name,
        "email": user.email,
        "operatorId": user.operator_id,
        "role": user.role_id,
        "status": value_of(user.status),
        "mfaEnabled": user.mfa_enabled,
        "createdAtUtc": iso_z(user.created_at),
        "lastLoginAtUtc": iso_z(user.last_login_at),
        "roleAssignedAtUtc": iso_z(user.role_assigned_at),
        "passwordChangedAtUtc": iso_z(user.password_changed_at),
        "site": user.site,
        "note": user.note,
    }


def serialize_audit_log(row: AuditLog) -> dict[str, Any]:
    return {
        "id": row.audit_ref,
        "timestampUtc": iso_z(row.timestamp_utc),
        "actorName": row.actor_name,
        "actorOperatorId": row.actor_operator_id,
        "actorRole": row.actor_role,
        "module": value_of(row.module),
        "action": row.action,
        "actionLabel": row.action_label,
        "targetResource": row.target_resource,
        "outcome": value_of(row.outcome),
        "reason": row.reason,
        "sourceIp": row.source_ip,
        "checksum": row.checksum,
    }


def serialize_compliance_export(row: ComplianceExport) -> dict[str, Any]:
    return {
        "id": row.id,
        "format": row.format,
        "fileName": row.file_name,
        "recordCount": row.record_count,
        "sizeBytes": row.size_bytes,
        "sha256": row.sha256,
        "scopeSummary": row.scope_summary,
        "requestedBy": row.requested_by,
        "createdAtUtc": iso_z(row.created_at),
        "status": row.status,
        "auditRef": row.audit_ref,
        "downloadPath": row.download_path,
    }


def serialize_release(package: UpdatePackage) -> dict[str, Any]:
    return {
        "id": package.id,
        "component": value_of(package.component),
        "version": package.version,
        "releaseDate": package.release_date.isoformat(),
        "targetScope": package.target_scope,
        "changelog": list(package.changelog or []),
        "sha256": package.sha256,
        "sizeBytes": package.size_bytes,
        "signature": value_of(package.signature),
        "signedBy": package.signed_by,
        "stagingTarget": package.staging_target,
        "state": value_of(package.state),
        "progressPct": package.progress_pct,
        "requiresRestart": package.requires_restart,
        "stagedAtUtc": iso_z(package.staged_at),
        "installedAtUtc": iso_z(package.installed_at),
        "auditRef": package.audit_ref,
        "notes": package.notes,
    }


def serialize_backup(backup: BackupSnapshot) -> dict[str, Any]:
    return {
        "id": backup.id,
        "fileName": backup.file_name,
        "kind": value_of(backup.kind),
        "createdAtUtc": iso_z(backup.snapshot_at),
        "sizeBytes": backup.size_bytes,
        "scope": backup.scope,
        "encrypted": backup.encrypted,
        "retentionDays": backup.retention_days,
        "expiresAtUtc": iso_z(backup.expires_at),
        "storage": backup.storage,
        "sha256": backup.sha256,
        "includes": list(backup.includes or []),
        "restoreCheck": {
            "status": value_of(backup.restore_check_status),
            "checkedAtUtc": iso_z(backup.restore_checked_at),
            "durationSec": backup.restore_duration_sec,
            "detail": backup.restore_detail or "",
        },
        "auditRef": backup.audit_ref,
    }


def serialize_retention(policy: RetentionPolicy) -> dict[str, Any]:
    return {
        "id": policy.id,
        "dataClass": policy.data_class,
        "volume": policy.volume_label,
        "activeWindow": policy.active_window,
        "archiveWindow": policy.archive_window,
        "archiveTier": policy.archive_tier,
        "purge": policy.purge_rule,
        "legalHold": policy.legal_hold,
        "sizeLabel": policy.size_label,
    }


__all__ = [
    "IST",
    "as_utc",
    "auth_bundle",
    "business_date_ist",
    "clock_state",
    "dashboard_terminal",
    "device_audit_trail",
    "device_sort_key",
    "employee_audit_trail",
    "epoch_ms",
    "erp_status_value",
    "iso_z",
    "latest_firmware",
    "now_utc",
    "page_window",
    "resolve_page",
    "role_payload",
    "serialize_api_token",
    "serialize_audit_log",
    "serialize_backup",
    "serialize_compliance_export",
    "serialize_console_user",
    "serialize_dashboard_punch",
    "serialize_device",
    "serialize_employee",
    "serialize_export_artifact",
    "serialize_punch",
    "serialize_release",
    "serialize_retention",
    "serialize_session",
    "serialize_sync_job",
    "serialize_user",
    "serialize_webhook",
    "value_of",
]
