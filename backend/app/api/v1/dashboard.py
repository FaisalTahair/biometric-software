"""Dashboard summary: KPI tiles, active alerts and the live punch feed."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import AuthContext, get_db, require_permission
from app.core.config import settings
from app.core.enums import (
    AttendanceStatus,
    DeviceStatus,
    EmployeeStatus,
    PunchDirection,
    RolloutState,
    ShiftCode,
    UnmappedResolutionAction,
)
from app.core.exceptions import AppValidationError
from app.core.security import utcnow
from app.db.models import (
    AttendanceLog,
    BiometricDevice,
    BiometricTemplate,
    Employee,
    UpdatePackage,
)
from app.schemas.dashboard import DashboardQuery
from app.services.serializers import (
    IST,
    as_utc,
    dashboard_terminal,
    iso_z,
    serialize_dashboard_punch,
    value_of,
)

router = APIRouter()

_VERIFICATION_FILTERS = {"verified", "manual_override", "pending", "failed"}
_SEVERITY_RANK = {"critical": 0, "warning": 1, "info": 2}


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


def _late_count(db: Session, business_date: date) -> int:
    rows = db.execute(
        select(AttendanceLog.shift, AttendanceLog.occurred_at_utc).where(
            AttendanceLog.business_date == business_date,
            AttendanceLog.punch_type == PunchDirection.IN,
            AttendanceLog.status == AttendanceStatus.VERIFIED,
        )
    ).all()
    starts = {ShiftCode.A: 6 * 60, ShiftCode.B: 14 * 60, ShiftCode.C: 22 * 60}
    late = 0
    for shift, occurred in rows:
        moment = as_utc(occurred)
        if moment is None:
            continue
        local = moment.astimezone(IST)
        minutes = local.hour * 60 + local.minute
        if minutes > starts.get(shift, 0) + 10:
            late += 1
    return late


@router.get("/summary", summary="Dashboard KPI, alerts, terminals and punch feed")
def summary(
    params: Annotated[DashboardQuery, Query()],
    db: Session = Depends(get_db),
    _: AuthContext = Depends(require_permission("dashboard:view")),
) -> dict[str, Any]:
    latest_date = db.scalar(select(func.max(AttendanceLog.business_date)))
    if latest_date is None:
        latest_date = date.today()
    elif isinstance(latest_date, datetime):
        latest_date = latest_date.date()
    elif not isinstance(latest_date, date):
        raise AppValidationError("Attendance ledger has an invalid business date.")
    as_of = (
        db.scalar(
            select(func.max(AttendanceLog.occurred_at_utc)).where(
                AttendanceLog.business_date == latest_date
            )
        )
        or utcnow()
    )
    as_of = as_utc(as_of)

    # The KPI tile mirrors the roster total in the UI fixture: everyone on the
    # employee master counts toward headcount, while ``present`` is active
    # attendance for the latest ledger date.
    headcount = int(
        db.scalar(select(func.count()).select_from(Employee)) or 0
    )
    present = int(
        db.scalar(
            select(func.count(func.distinct(AttendanceLog.employee_id))).where(
                AttendanceLog.business_date == latest_date,
                AttendanceLog.status == AttendanceStatus.VERIFIED,
                AttendanceLog.employee_id.is_not(None),
            )
        )
        or 0
    )
    enrolled_capacity = int(
        db.scalar(
            select(func.count(func.distinct(BiometricTemplate.employee_id)))
            .join(Employee, BiometricTemplate.employee_id == Employee.id)
            .where(
                Employee.status == EmployeeStatus.ACTIVE,
                BiometricTemplate.enrolled.is_(True),
            )
        )
        or 0
    )

    late_arrivals = _late_count(db, latest_date)
    late_previous = _late_count(db, latest_date - timedelta(days=1))

    devices = db.scalars(select(BiometricDevice)).all()
    online_terminals = sum(
        1 for device in devices if device.status == DeviceStatus.ONLINE
    )
    total_terminals = len(devices)

    kpi = {
        "headcount": headcount,
        "present": present,
        "lateArrivals": late_arrivals,
        "lateDelta": late_arrivals - late_previous,
        "absentees": max(0, headcount - present),
        "onLeave": 0,
        "enrolledCapacity": enrolled_capacity,
        "onlineTerminals": online_terminals,
        "totalTerminals": total_terminals,
        "fleetHealthPct": (
            round((online_terminals / total_terminals) * 100, 1)
            if total_terminals
            else 0.0
        ),
        "attendancePct": (
            round((present / headcount) * 100, 1) if headcount else 0.0
        ),
        "asOfUtc": iso_z(as_of),
    }

    # Punch feed -----------------------------------------------------------
    terminal = (params.terminal_id or "").strip()
    if terminal.lower() == "all":
        terminal = ""
    shift = _enum_filter(params.shift, ShiftCode, "shift")
    status_filter = (params.status or "").strip().lower()
    if status_filter in {"", "all"}:
        status_filter = ""
    elif status_filter not in _VERIFICATION_FILTERS:
        raise AppValidationError(
            f"Invalid verification status: {params.status!r}"
        )

    conditions: list[Any] = []
    join_device = False
    if terminal:
        conditions.append(AttendanceLog.device_id == terminal)
    if shift is not None:
        conditions.append(AttendanceLog.shift == shift)
    if status_filter == "verified":
        conditions.append(AttendanceLog.status == AttendanceStatus.VERIFIED)
        conditions.append(
            or_(
                AttendanceLog.resolution_action.is_(None),
                AttendanceLog.resolution_action != UnmappedResolutionAction.MAPPED,
            )
        )
    elif status_filter == "manual_override":
        conditions.append(
            AttendanceLog.resolution_action == UnmappedResolutionAction.MAPPED
        )
    elif status_filter == "pending":
        conditions.append(
            AttendanceLog.status.in_(
                [AttendanceStatus.PENDING, AttendanceStatus.UNMAPPED]
            )
        )
    elif status_filter == "failed":
        conditions.append(AttendanceLog.status == AttendanceStatus.FLAGGED)

    search = params.query.strip()
    if search:
        join_device = True
        like = f"%{search}%"
        conditions.append(
            or_(
                AttendanceLog.employee_name.ilike(like),
                AttendanceLog.employee_code.ilike(like),
                AttendanceLog.device_event_id.ilike(like),
                AttendanceLog.punch_id.ilike(like),
                BiometricDevice.name.ilike(like),
                BiometricDevice.id.ilike(like),
            )
        )

    punch_stmt = select(AttendanceLog).options(joinedload(AttendanceLog.device))
    if join_device:
        punch_stmt = punch_stmt.join(
            BiometricDevice, AttendanceLog.device_id == BiometricDevice.id
        )
    if conditions:
        punch_stmt = punch_stmt.where(*conditions)
    punch_rows = db.scalars(
        punch_stmt.order_by(
            AttendanceLog.occurred_at_utc.desc(),
            AttendanceLog.sequence_no.desc(),
        ).limit(params.limit)
    ).unique().all()

    # Alerts ---------------------------------------------------------------
    alerts: list[dict[str, Any]] = []
    for device in devices:
        if device.status == DeviceStatus.OFFLINE:
            minutes = 0
            heartbeat = as_utc(device.last_heartbeat_at)
            now = as_utc(utcnow())
            if heartbeat is not None and now is not None:
                minutes = max(0, int((now - heartbeat).total_seconds() // 60))
            alerts.append(
                {
                    "id": f"alt-{len(alerts) + 1:03d}",
                    "severity": "critical",
                    "kind": "device_offline",
                    "code": f"DEV-{device.id.replace('-', '')}",
                    "title": f"Terminal {device.id} offline",
                    "description": (
                        f"{device.name} has not sent a heartbeat for {minutes} min. "
                        f"Up to {device.queued_punches} punches may be queued on-device."
                    ),
                    "raisedAtUtc": iso_z(device.last_heartbeat_at),
                    "terminalId": device.id,
                    "action": {
                        "kind": "route",
                        "to": f"/devices?terminal={device.id}",
                        "label": "Open device",
                    },
                }
            )

    for device in devices:
        if (
            device.status != DeviceStatus.OFFLINE
            and abs(device.ntp_offset_ms) >= settings.ntp_tolerance_ms
        ):
            alerts.append(
                {
                    "id": f"alt-{len(alerts) + 1:03d}",
                    "severity": "warning",
                    "kind": "ntp_drift",
                    "code": f"NTP-{device.id.replace('-', '')}",
                    "title": f"NTP drift on {device.id}",
                    "description": (
                        f"Terminal clock is {abs(device.ntp_offset_ms) / 1000:.2f} s "
                        f"{'ahead of' if device.ntp_offset_ms >= 0 else 'behind'} the "
                        "server. Punches are stored normalised to server NTP."
                    ),
                    "raisedAtUtc": iso_z(
                        device.last_ntp_sync_at or device.last_heartbeat_at
                    ),
                    "terminalId": device.id,
                    "action": {
                        "kind": "route",
                        "to": f"/devices?terminal={device.id}",
                        "label": "Inspect sync",
                    },
                }
            )

    unmapped_rows = db.scalars(
        select(AttendanceLog)
        .where(AttendanceLog.status == AttendanceStatus.UNMAPPED)
        .order_by(
            func.coalesce(
                AttendanceLog.unmapped_first_seen_at,
                AttendanceLog.occurred_at_utc,
            ).asc()
        )
        .limit(3)
    ).all()
    for log in unmapped_rows:
        template_id = log.unmapped_template_id or log.employee_code
        alerts.append(
            {
                "id": f"alt-{len(alerts) + 1:03d}",
                "severity": "critical",
                "kind": "unmapped_punch",
                "code": f"PUNCH-{template_id}",
                "title": f"Unmapped punch {template_id}",
                "description": (
                    f"Template matched no active employee on {log.device_id}. "
                    "Punch held for manual review."
                ),
                "raisedAtUtc": iso_z(
                    log.unmapped_first_seen_at or log.occurred_at_utc
                ),
                "terminalId": log.device_id,
                "action": {
                    "kind": "punch",
                    "punchId": log.id,
                    "label": "Review punch",
                },
            }
        )

    package = db.scalars(
        select(UpdatePackage)
        .where(
            UpdatePackage.state.in_(
                [
                    RolloutState.AVAILABLE,
                    RolloutState.QUEUED,
                    RolloutState.DOWNLOADING,
                    RolloutState.VERIFYING,
                ]
            )
        )
        .order_by(UpdatePackage.updated_at.desc())
        .limit(1)
    ).first()
    if package is not None:
        alerts.append(
            {
                "id": f"alt-{len(alerts) + 1:03d}",
                "severity": "info",
                "kind": "update",
                "code": f"UPD-{package.version}",
                "title": "Update package staged",
                "description": (
                    f"{value_of(package.component)} {package.version} is "
                    f"{value_of(package.state)} for {package.target_scope or 'the fleet'}."
                ),
                "raisedAtUtc": iso_z(package.staged_at or package.updated_at),
                "action": {
                    "kind": "route",
                    "to": "/admin?tab=updates",
                    "label": "Open updates",
                },
            }
        )

    alerts.sort(
        key=lambda alert: (
            _SEVERITY_RANK.get(alert["severity"], 9),
            alert["raisedAtUtc"] or "",
        ),
        reverse=False,
    )

    return {
        "kpi": kpi,
        "alerts": alerts,
        "punches": [serialize_dashboard_punch(row) for row in punch_rows],
        "terminals": [dashboard_terminal(device) for device in devices],
        "asOfUtc": iso_z(as_of),
    }
