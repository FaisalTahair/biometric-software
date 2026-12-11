"""Biometric terminal fleet, remote commands and offline USB ingestion."""

from __future__ import annotations

import hashlib
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_db, require_permission
from app.core.config import settings
from app.core.enums import (
    AttendanceMethod,
    AttendanceSource,
    AttendanceStatus,
    BiometricMode,
    DeviceStatus,
    ErpSyncStatus,
    PunchDirection,
    ShiftCode,
    TemplateKind,
)
from app.core.exceptions import AppValidationError, ConflictError, NotFoundError
from app.core.security import utcnow
from app.db.models import AttendanceLog, BiometricDevice, Employee
from app.schemas.device_sync import (
    DeviceCommandRequest,
    DeviceQuery,
    UsbImportRequest,
)
from app.services.audit_svc import append_user_audit, as_utc
from app.services.serializers import (
    IST,
    clock_state,
    device_audit_trail,
    iso_z,
    latest_firmware,
    page_window,
    resolve_page,
    serialize_device,
    value_of,
)

router = APIRouter()

# Stable synthetic sequence range for USB rows.  Edge batches use small counters
# so this range cannot collide with a terminal's own outbox sequence.
_USB_SEQUENCE_BASE = 1_000_000_000


def _enum_filter(value: str | None, enum_cls: Any, label: str) -> Any:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.lower() == "all":
        return None
    try:
        return enum_cls(cleaned)
    except ValueError as exc:
        raise AppValidationError(f"Invalid {label}: {value!r}") from exc


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.lower() == "all":
        return None
    return cleaned


def _load_device(db: Session, reference: str) -> BiometricDevice:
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


def _format_offset(ms: int) -> str:
    if ms == 0:
        return "0 ms"
    sign = "+" if ms > 0 else "−"
    return f"{sign}{abs(ms)} ms"


def _device_summary(devices: list[BiometricDevice]) -> dict[str, Any]:
    summary: dict[str, Any] = {
        "total": len(devices),
        "online": 0,
        "degraded": 0,
        "offline": 0,
        "reachable": 0,
        "fleetHealthPct": 0.0,
        "clockSynced": 0,
        "clockDrifting": 0,
        "clockStale": 0,
        "maxDriftMs": 0,
        "maxDriftDeviceId": None,
        "faceTemplates": 0,
        "fingerprintTemplates": 0,
        "templateCapacity": 0,
        "templateUtilisationPct": 0.0,
        "attendanceLogs": 0,
        "attendanceCapacity": 0,
        "attendanceUtilisationPct": 0.0,
        "auditLogs": 0,
        "auditCapacity": 0,
        "queuedPunches": 0,
        "outdatedFirmware": 0,
    }

    for device in devices:
        if device.status == DeviceStatus.ONLINE:
            summary["online"] += 1
        elif device.status == DeviceStatus.DEGRADED:
            summary["degraded"] += 1
        else:
            summary["offline"] += 1

        state = clock_state(device, settings.ntp_tolerance_ms)
        if state == "synced":
            summary["clockSynced"] += 1
        elif state == "drifting":
            summary["clockDrifting"] += 1
        else:
            summary["clockStale"] += 1

        drift = abs(device.ntp_offset_ms)
        if drift > summary["maxDriftMs"]:
            summary["maxDriftMs"] = drift
            summary["maxDriftDeviceId"] = device.id

        summary["faceTemplates"] += device.templates_face
        summary["fingerprintTemplates"] += device.templates_fingerprint
        summary["templateCapacity"] += (
            device.template_capacity_face
            if device.mode == BiometricMode.FACE
            else device.template_capacity_fingerprint
        )
        summary["attendanceLogs"] += device.attendance_log_count
        summary["attendanceCapacity"] += device.attendance_log_capacity
        summary["auditLogs"] += device.audit_log_count
        summary["auditCapacity"] += device.audit_log_capacity
        summary["queuedPunches"] += device.queued_punches
        if device.firmware_version != latest_firmware(device.mode):
            summary["outdatedFirmware"] += 1

    summary["reachable"] = summary["online"] + summary["degraded"]
    total = summary["total"]
    summary["fleetHealthPct"] = (
        round((summary["reachable"] / total) * 100, 1) if total else 0.0
    )
    template_total = summary["faceTemplates"] + summary["fingerprintTemplates"]
    summary["templateUtilisationPct"] = (
        round((template_total / summary["templateCapacity"]) * 100, 1)
        if summary["templateCapacity"]
        else 0.0
    )
    summary["attendanceUtilisationPct"] = (
        round((summary["attendanceLogs"] / summary["attendanceCapacity"]) * 100, 1)
        if summary["attendanceCapacity"]
        else 0.0
    )
    return summary


@router.get("", summary="Terminal fleet with clock and capacity telemetry")
def list_devices(
    params: Annotated[DeviceQuery, Query()],
    db: Session = Depends(get_db),
    _: AuthContext = Depends(require_permission("devices:view")),
) -> dict[str, Any]:
    status = _enum_filter(params.status, DeviceStatus, "status")
    mode = _enum_filter(params.mode, BiometricMode, "mode")
    zone = _clean(params.zone)

    conditions: list[Any] = []
    if status is not None:
        conditions.append(BiometricDevice.status == status)
    if mode is not None:
        conditions.append(BiometricDevice.mode == BiometricMode(mode))
    if zone:
        conditions.append(BiometricDevice.zone == zone)

    search = params.query.strip()
    if search:
        like = f"%{search}%"
        conditions.append(
            or_(
                BiometricDevice.id.ilike(like),
                BiometricDevice.name.ilike(like),
                BiometricDevice.zone.ilike(like),
                BiometricDevice.location.ilike(like),
                BiometricDevice.model.ilike(like),
                BiometricDevice.serial.ilike(like),
                BiometricDevice.ip_address.ilike(like),
                BiometricDevice.mac_address.ilike(like),
                BiometricDevice.firmware_version.ilike(like),
            )
        )

    count_stmt = select(BiometricDevice.id)
    if conditions:
        count_stmt = count_stmt.where(*conditions)
    total = int(db.scalar(select(func.count()).select_from(count_stmt.subquery())) or 0)
    page = resolve_page(params.page, params.page_size, total)

    status_rank = case(
        (BiometricDevice.status == DeviceStatus.OFFLINE, 0),
        (BiometricDevice.status == DeviceStatus.DEGRADED, 1),
        else_=2,
    )
    data_stmt = select(BiometricDevice)
    if conditions:
        data_stmt = data_stmt.where(*conditions)
    rows = db.scalars(
        data_stmt.order_by(status_rank.asc(), BiometricDevice.id.asc())
        .offset((page - 1) * params.page_size)
        .limit(params.page_size)
    ).all()

    payload = page_window(
        (serialize_device(row) for row in rows),
        total,
        page,
        params.page_size,
    )
    all_devices = db.scalars(select(BiometricDevice)).all()
    payload["summary"] = _device_summary(list(all_devices))
    payload["asOfUtc"] = iso_z(utcnow())
    return payload


@router.get("/{device_id}", summary="Terminal detail and command history")
def get_device(
    device_id: str,
    db: Session = Depends(get_db),
    _: AuthContext = Depends(require_permission("devices:view")),
) -> dict[str, Any]:
    device = _load_device(db, device_id)
    return serialize_device(
        device,
        audit_trail=device_audit_trail(db, device),
    )


def _apply_command(
    *,
    db: Session,
    context: AuthContext,
    device: BiometricDevice,
    reason: str,
    kind: str,
) -> dict[str, Any]:
    now = as_utc(utcnow())
    reachable = device.status != DeviceStatus.OFFLINE
    queued = False

    if kind == "ntp_sync":
        action, label = "devices.ntp_sync", "NTP resynchronisation"
    elif kind == "push_config":
        action, label = "devices.template_push", "Template push"
    else:
        action, label = "devices.restart", "Terminal restart"

    if not reachable:
        queued = True
        device.pending_commands += 1
        if kind == "ntp_sync":
            detail = (
                f"NTP resync queued; terminal offline since "
                f"{iso_z(device.last_heartbeat_at)}."
            )
            message = (
                f"NTP sync queued for {device.id}. The command applies when the "
                "terminal reconnects."
            )
        elif kind == "push_config":
            template_kind = (
                TemplateKind.FACE
                if device.mode == BiometricMode.FACE
                else TemplateKind.FINGERPRINT
            )
            target = (
                device.template_target_face
                if template_kind == TemplateKind.FACE
                else device.template_target_fingerprint
            )
            current = (
                device.templates_face
                if template_kind == TemplateKind.FACE
                else device.templates_fingerprint
            )
            detail = (
                f"Template push queued ({max(0, target - current)} "
                f"{value_of(device.mode)} templates pending); terminal offline."
            )
            message = (
                f"Template push queued for {device.id}. "
                f"{max(0, target - current)} templates sync on reconnect."
            )
        else:
            detail = "Restart queued; terminal offline — command runs on next heartbeat."
            message = (
                f"Restart queued for {device.id}. It runs when the terminal reconnects."
            )
    elif kind == "ntp_sync":
        previous = device.ntp_offset_ms
        device.ntp_offset_ms = 0
        device.raw_clock_offset_ms = 0
        device.rtc_drift_ppm = max(6.0, round(device.rtc_drift_ppm / 3, 1))
        device.last_ntp_sync_at = now
        device.last_heartbeat_at = now
        device.last_sync_at = now
        if device.status == DeviceStatus.DEGRADED:
            device.status = DeviceStatus.ONLINE
        detail = (
            f"NTP resync with {device.ntp_server} corrected the clock from "
            f"{_format_offset(previous)} to {_format_offset(device.ntp_offset_ms)}."
        )
        message = (
            f"NTP clock synced for {device.id}. Offset corrected from "
            f"{_format_offset(previous)} to {_format_offset(device.ntp_offset_ms)}."
        )
    elif kind == "push_config":
        target = (
            device.template_target_face
            if device.mode == BiometricMode.FACE
            else device.template_target_fingerprint
        )
        current = (
            device.templates_face
            if device.mode == BiometricMode.FACE
            else device.templates_fingerprint
        )
        delta = max(0, target - current)
        if device.mode == BiometricMode.FACE:
            device.templates_face = target
        else:
            device.templates_fingerprint = target
        device.last_template_push_at = now
        device.last_heartbeat_at = now
        device.last_sync_at = now
        detail = (
            f"{delta} {value_of(device.mode)} templates pushed; terminal now holds "
            f"{target} templates."
        )
        message = (
            f"{delta} {value_of(device.mode)} templates pushed to {device.id}. "
            f"Terminal now holds {target} templates."
        )
    else:
        device.uptime_seconds = 0
        device.last_restart_at = now
        device.last_heartbeat_at = now
        device.last_sync_at = now
        device.status = DeviceStatus.ONLINE
        detail = "Remote restart executed; terminal rebooted and rejoined the fleet."
        message = (
            f"Restart completed for {device.id}. Terminal rejoined the fleet with a "
            "fresh uptime counter."
        )

    audit = append_user_audit(
        db,
        context.user,
        module="devices",
        action=action,
        action_label=label,
        target_resource=f"{device.id} · {device.name}",
        reason=reason,
    )
    device.audit_ref = audit.audit_ref
    db.commit()

    payload = serialize_device(
        device,
        audit_trail=device_audit_trail(db, device),
    )
    return {
        "device": payload,
        "queued": queued,
        "auditRef": audit.audit_ref,
        "message": f"{message} {detail}".strip(),
    }


@router.post("/{device_id}/sync-ntp", summary="Resynchronise a terminal clock over NTP")
def sync_ntp(
    device_id: str,
    payload: DeviceCommandRequest,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("devices:manage")),
) -> dict[str, Any]:
    device = _load_device(db, device_id)
    return _apply_command(
        db=db,
        context=context,
        device=device,
        reason=payload.audit_reason,
        kind="ntp_sync",
    )


@router.post("/{device_id}/push-config", summary="Push roster/config to a terminal")
def push_config(
    device_id: str,
    payload: DeviceCommandRequest,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("devices:manage")),
) -> dict[str, Any]:
    device = _load_device(db, device_id)
    return _apply_command(
        db=db,
        context=context,
        device=device,
        reason=payload.audit_reason,
        kind="push_config",
    )


@router.post("/{device_id}/restart", summary="Restart a terminal")
def restart_device(
    device_id: str,
    payload: DeviceCommandRequest,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("devices:manage")),
) -> dict[str, Any]:
    device = _load_device(db, device_id)
    return _apply_command(
        db=db,
        context=context,
        device=device,
        reason=payload.audit_reason,
        kind="restart",
    )


def _derive_sequence(device_id: str, row: Any) -> int:
    if row.sequence_no is not None:
        return int(row.sequence_no)
    seed = row.device_event_id or row.id
    digest = hashlib.sha256(f"{device_id}|{seed}".encode("utf-8")).hexdigest()
    return _USB_SEQUENCE_BASE + (int(digest[:8], 16) % _USB_SEQUENCE_BASE)


def _derive_shift(moment) -> ShiftCode:
    hour = moment.astimezone(IST).hour
    if 6 <= hour < 14:
        return ShiftCode.A
    if 14 <= hour < 22:
        return ShiftCode.B
    return ShiftCode.C


@router.post("/usb-import", summary="Ingest an offline USB punch bundle")
def usb_import(
    payload: UsbImportRequest,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("devices:manage")),
) -> dict[str, Any]:
    device = _load_device(db, payload.device_id)
    now = as_utc(utcnow())

    existing = db.execute(
        select(AttendanceLog.sequence_no).where(
            AttendanceLog.device_id == device.id
        )
    ).all()
    # Idempotency key is exactly the terminal outbox position: replaying the
    # same USB file can never duplicate a punch for this device.
    seen_sequences = {int(row[0]) for row in existing}

    accepted = 0
    duplicates = 0
    rejected = 0
    inserted: list[AttendanceLog] = []
    employee_cache: dict[str, Employee | None] = {}

    for row in payload.rows:
        if row.flag == "duplicate":
            duplicates += 1
            continue
        if row.flag == "outlier":
            rejected += 1
            continue

        sequence_no = _derive_sequence(device.id, row)
        event_id = row.device_event_id or row.id
        if sequence_no in seen_sequences:
            duplicates += 1
            continue

        corrected = as_utc(row.corrected_at_utc)
        raw = as_utc(row.raw_at_utc) or corrected
        if corrected is None or raw is None:
            rejected += 1
            continue

        employee: Employee | None = None
        if row.employee_code:
            key = row.employee_code.strip().lower()
            if key not in employee_cache:
                employee_cache[key] = db.scalars(
                    select(Employee).where(
                        func.lower(Employee.code) == key
                    )
                ).first()
            employee = employee_cache[key]

        business_date = corrected.astimezone(IST).date()
        clock_offset = int((raw - corrected).total_seconds() * 1000)
        status = (
            AttendanceStatus.VERIFIED if employee else AttendanceStatus.UNMAPPED
        )
        shift = employee.shift if employee else _derive_shift(corrected)
        punch_id = f"PCH-USB-{device.id}-{sequence_no % 10_000_000:07d}"

        log = AttendanceLog(
            punch_id=punch_id,
            device_event_id=event_id,
            device_id=device.id,
            sequence_no=sequence_no,
            employee_id=employee.id if employee else None,
            employee_code=employee.code if employee else row.employee_code,
            employee_name=(
                employee.name if employee else (row.employee_name or "Unmapped template")
            ),
            department=employee.department if employee else "—",
            mode=device.mode,
            punch_type=PunchDirection(row.punch_type),
            shift=shift,
            business_date=business_date,
            raw_occurred_at_utc=raw,
            occurred_at_utc=corrected,
            ntp_time_utc=corrected,
            received_at_utc=now,
            clock_offset_ms=clock_offset,
            time_zone="Asia/Kolkata",
            status=status,
            status_note=(
                "Imported from an offline USB bundle."
                if employee
                else "Template is not linked to an active employee record."
            ),
            match_score=100.0 if employee else None,
            method=(
                AttendanceMethod.ONE_TO_N
                if device.mode == BiometricMode.FACE
                else AttendanceMethod.ONE_TO_ONE
            ),
            photo_ref=None,
            audit_ref="",
            source=AttendanceSource.EDGE_SYNC,
            erp_status=(
                ErpSyncStatus.QUEUED if employee else ErpSyncStatus.SKIPPED
            ),
            erp_batch_id=(
                f"ERP-USB-{business_date:%m%d}-{device.id}" if employee else None
            ),
            erp_synced_at=None,
            erp_message=(
                None
                if employee
                else "Blocked: template is not mapped to an employee."
            ),
            unmapped_template_id=(
                None if employee else f"TPL-USB-{row.id[:32]}"
            ),
            unmapped_first_seen_at=None if employee else corrected,
            unmapped_occurrences=0 if employee else 1,
        )
        db.add(log)
        inserted.append(log)
        seen_sequences.add(sequence_no)
        accepted += 1

    device.last_usb_import_at = now
    device.last_sync_at = now
    device.attendance_log_count = min(
        device.attendance_log_capacity,
        device.attendance_log_count + accepted,
    )
    device.queued_punches = max(0, device.queued_punches - len(payload.rows))

    file_name = payload.file_name or f"{device.id}_OFFLINE.csv"
    audit = append_user_audit(
        db,
        context.user,
        module="devices",
        action="devices.usb_import",
        action_label="USB bundle ingested",
        target_resource=f"{device.id} · {device.name}",
        reason=payload.audit_reason,
    )
    device.audit_ref = audit.audit_ref
    for log in inserted:
        log.audit_ref = audit.audit_ref
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "USB bundle conflicts with existing attendance records; refresh and retry."
        ) from exc

    message = (
        f"{accepted} punches ingested from {file_name}. "
        f"{duplicates} duplicates skipped, {rejected} rejected."
    )
    return {
        "device": serialize_device(
            device,
            audit_trail=device_audit_trail(db, device),
        ),
        "accepted": accepted,
        "duplicates": duplicates,
        "rejected": rejected,
        "auditRef": audit.audit_ref,
        "message": message,
    }
