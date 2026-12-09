"""Idempotent edge punch ingestion and terminal telemetry.

Punches are keyed by ``(device_id, sequence_no)`` — the terminal outbox
position — so a replayed batch after a reconnect never duplicates a punch.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.enums import (
    AttendanceMethod,
    AttendanceSource,
    AttendanceStatus,
    BiometricMode,
    DeviceStatus,
    ErpSyncStatus,
    ShiftCode,
)
from app.core.exceptions import NotFoundError
from app.core.security import utcnow
from app.db.models import AttendanceLog, BiometricDevice, Employee
from app.schemas.device_sync import EdgePunch, HeartbeatRequest
from app.services.audit_svc import append_audit, as_utc
from app.services.serializers import IST

_SEQUENCE_BASE = 1_000_000_000


@dataclass(slots=True)
class IngestResult:
    accepted: list[AttendanceLog]
    duplicates: int
    rejected: int
    audit_ref: str


def load_device(db: Session, reference: str) -> BiometricDevice:
    device = db.scalars(
        select(BiometricDevice).where(
            or_(
                BiometricDevice.id == reference,
                BiometricDevice.ip_address == reference,
                BiometricDevice.serial == reference,
            )
        )
    ).first()
    if device is None:
        raise NotFoundError(f"Biometric terminal {reference!r} was not found.")
    return device


def derive_shift(moment: datetime) -> ShiftCode:
    hour = moment.astimezone(IST).hour
    if 6 <= hour < 14:
        return ShiftCode.A
    if 14 <= hour < 22:
        return ShiftCode.B
    return ShiftCode.C


def derive_sequence(device_id: str, punch: EdgePunch) -> int:
    if punch.sequence_no is not None:
        return int(punch.sequence_no)
    digest = hashlib.sha256(
        f"{device_id}|{punch.device_event_id}".encode("utf-8")
    ).hexdigest()
    return _SEQUENCE_BASE + (int(digest[:8], 16) % _SEQUENCE_BASE)


def ingest_punches(
    db: Session,
    device: BiometricDevice,
    punches: list[EdgePunch],
    *,
    actor_name: str,
    actor_operator_id: str,
    actor_role: str,
    source_ip: str = "127.0.0.1",
    reason: str | None = None,
) -> IngestResult:
    """Insert new punches, skip replays, and refresh the terminal sync state."""

    # shortcut: dedup is a pre-check plus the DB unique constraint, so two
    # simultaneous batches for one terminal can still race into a 500; upgrade
    # to ON CONFLICT DO NOTHING when concurrent edge writers are expected.
    now = as_utc(utcnow())
    seen = set(
        db.scalars(
            select(AttendanceLog.sequence_no).where(
                AttendanceLog.device_id == device.id
            )
        ).all()
    )

    accepted = 0
    duplicates = 0
    rejected = 0
    inserted: list[AttendanceLog] = []
    employees: dict[str, Employee | None] = {}

    for punch in punches:
        sequence_no = derive_sequence(device.id, punch)
        if sequence_no in seen:
            duplicates += 1
            continue

        raw = as_utc(punch.raw_at_utc)
        corrected = as_utc(punch.corrected_at_utc) or raw
        if raw is None or corrected is None:
            rejected += 1
            continue

        employee: Employee | None = None
        if punch.employee_code:
            key = punch.employee_code.strip().lower()
            if key not in employees:
                employees[key] = db.scalars(
                    select(Employee).where(func.lower(Employee.code) == key)
                ).first()
            employee = employees[key]

        business_date = corrected.astimezone(IST).date()
        offset_ms = punch.clock_offset_ms
        if offset_ms is None:
            offset_ms = int((raw - corrected).total_seconds() * 1000)

        inserted.append(
            AttendanceLog(
                punch_id=f"PCH-EDGE-{device.id}-{sequence_no}",
                device_event_id=punch.device_event_id,
                device_id=device.id,
                sequence_no=sequence_no,
                employee_id=employee.id if employee else None,
                employee_code=employee.code if employee else punch.employee_code,
                employee_name=(
                    employee.name
                    if employee
                    else (punch.employee_name or "Unmapped template")
                ),
                department=employee.department if employee else "—",
                mode=device.mode,
                punch_type=punch.punch_type,
                shift=employee.shift if employee else derive_shift(corrected),
                business_date=business_date,
                raw_occurred_at_utc=raw,
                occurred_at_utc=corrected,
                ntp_time_utc=corrected,
                received_at_utc=now,
                clock_offset_ms=offset_ms,
                time_zone="Asia/Kolkata",
                status=(
                    AttendanceStatus.VERIFIED
                    if employee
                    else AttendanceStatus.UNMAPPED
                ),
                status_note=(
                    "Synced from the terminal edge agent."
                    if employee
                    else "Template is not linked to an active employee record."
                ),
                match_score=punch.match_score if employee else None,
                method=(
                    punch.method
                    if punch.method != AttendanceMethod.NONE
                    else (
                        AttendanceMethod.ONE_TO_N
                        if device.mode == BiometricMode.FACE
                        else AttendanceMethod.ONE_TO_ONE
                    )
                ),
                photo_ref=None,
                audit_ref="",
                source=AttendanceSource.EDGE_SYNC,
                erp_status=(
                    ErpSyncStatus.QUEUED if employee else ErpSyncStatus.SKIPPED
                ),
                erp_batch_id=(
                    f"ERP-EDGE-{business_date:%m%d}-{device.id}"
                    if employee
                    else None
                ),
                erp_synced_at=None,
                erp_message=(
                    None
                    if employee
                    else "Blocked: template is not mapped to an employee."
                ),
                unmapped_template_id=(
                    None
                    if employee
                    else (
                        punch.template_id
                        or f"TPL-EDGE-{punch.device_event_id[:32]}"
                    )
                ),
                unmapped_first_seen_at=None if employee else corrected,
                unmapped_occurrences=0 if employee else 1,
            )
        )
        seen.add(sequence_no)
        accepted += 1

    device.last_sync_at = now
    device.attendance_log_count = min(
        device.attendance_log_capacity,
        device.attendance_log_count + accepted,
    )
    device.queued_punches = max(0, device.queued_punches - len(punches))

    audit = append_audit(
        db,
        module="devices",
        action="devices.edge_ingest",
        action_label="Edge punch batch ingested",
        target_resource=f"{device.id} · {device.name}",
        reason=reason,
        actor_name=actor_name,
        actor_operator_id=actor_operator_id,
        actor_role=actor_role,
        source_ip=source_ip,
    )
    device.audit_ref = audit.audit_ref
    for log in inserted:
        log.audit_ref = audit.audit_ref
        db.add(log)

    return IngestResult(
        accepted=inserted,
        duplicates=duplicates,
        rejected=rejected,
        audit_ref=audit.audit_ref,
    )


def apply_heartbeat(
    db: Session,
    device: BiometricDevice,
    payload: HeartbeatRequest,
    *,
    actor_name: str,
    actor_operator_id: str,
    actor_role: str,
    source_ip: str = "127.0.0.1",
) -> str | None:
    """Refresh last-seen, status and clock telemetry from one heartbeat.

    Audited only on a status or firmware change so a 30-second heartbeat does
    not flood the immutable chain.
    """

    now = as_utc(utcnow())
    status_changed = device.status != DeviceStatus(payload.status)
    version_changed = bool(
        (payload.firmware_version and payload.firmware_version != device.firmware_version)
        or (payload.app_version and payload.app_version != device.app_version)
    )

    device.status = DeviceStatus(payload.status)
    device.last_heartbeat_at = now
    if payload.uptime_seconds is not None:
        device.uptime_seconds = payload.uptime_seconds
    if payload.queued_punches is not None:
        device.queued_punches = max(0, payload.queued_punches)
    if payload.raw_clock_offset_ms is not None:
        device.raw_clock_offset_ms = payload.raw_clock_offset_ms
    if payload.ntp_offset_ms is not None:
        device.ntp_offset_ms = payload.ntp_offset_ms
        device.last_ntp_sync_at = now
    if payload.rtc_drift_ppm is not None:
        device.rtc_drift_ppm = payload.rtc_drift_ppm
    if payload.firmware_version:
        device.firmware_version = payload.firmware_version
    if payload.app_version:
        device.app_version = payload.app_version
    if payload.templates_face is not None:
        device.templates_face = payload.templates_face
    if payload.templates_fingerprint is not None:
        device.templates_fingerprint = payload.templates_fingerprint
    if payload.attendance_log_count is not None:
        device.attendance_log_count = payload.attendance_log_count

    if not (status_changed or version_changed):
        return None

    audit = append_audit(
        db,
        module="devices",
        action="devices.heartbeat",
        action_label="Terminal heartbeat state changed",
        target_resource=f"{device.id} · {device.name}",
        actor_name=actor_name,
        actor_operator_id=actor_operator_id,
        actor_role=actor_role,
        source_ip=source_ip,
    )
    device.audit_ref = audit.audit_ref
    return audit.audit_ref
