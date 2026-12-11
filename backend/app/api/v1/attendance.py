"""Attendance ledger and unmapped-punch queue endpoints."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.api.deps import AuthContext, get_db, require_permission
from app.core.enums import (
    AttendanceMethod,
    AttendanceStatus,
    BiometricMode,
    ErpSyncStatus,
    ShiftCode,
    SyncJobState,
    SyncTarget,
    UnmappedResolutionAction,
)
from app.core.exceptions import AppValidationError, ConflictError, NotFoundError
from app.core.security import utcnow
from app.db.models import AttendanceLog, BiometricDevice, Employee, ErpSyncJob
from app.schemas.attendance import AttendanceQuery, FlagPunchRequest, MapPunchRequest
from app.services.audit_svc import append_user_audit, as_utc
from app.services.serializers import (
    iso_z,
    page_window,
    resolve_page,
    serialize_punch,
)

router = APIRouter()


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


def _clean_terminal(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.lower() == "all":
        return None
    return cleaned


def _get_log(db: Session, reference: str) -> AttendanceLog:
    log = db.scalars(
        select(AttendanceLog)
        .where(
            or_(
                AttendanceLog.id == reference,
                AttendanceLog.punch_id == reference,
                AttendanceLog.device_event_id == reference,
            )
        )
        .options(joinedload(AttendanceLog.device))
    ).first()
    if log is None:
        raise NotFoundError(f"Attendance punch {reference!r} was not found.")
    return log


@router.get("/punches", summary="Paginated attendance ledger")
def list_punches(
    params: Annotated[AttendanceQuery, Query()],
    db: Session = Depends(get_db),
    _: AuthContext = Depends(require_permission("attendance:view")),
) -> dict[str, Any]:
    if params.from_date and params.to_date and params.from_date > params.to_date:
        raise AppValidationError("fromDate must be on or before toDate.")

    shift = _enum_filter(params.shift, ShiftCode, "shift")
    mode = _enum_filter(params.mode, BiometricMode, "mode")
    status = _enum_filter(params.status, AttendanceStatus, "status")
    terminal = _clean_terminal(params.terminal_id)

    conditions: list[Any] = []
    needs_device_join = False
    if params.from_date:
        conditions.append(AttendanceLog.business_date >= params.from_date)
    if params.to_date:
        conditions.append(AttendanceLog.business_date <= params.to_date)
    if terminal:
        conditions.append(AttendanceLog.device_id == terminal)
    if shift is not None:
        conditions.append(AttendanceLog.shift == shift)
    if mode is not None:
        conditions.append(AttendanceLog.mode == mode)
    if status is not None:
        conditions.append(AttendanceLog.status == status)

    search = params.query.strip()
    if search:
        needs_device_join = True
        like = f"%{search}%"
        conditions.append(
            or_(
                AttendanceLog.employee_name.ilike(like),
                AttendanceLog.employee_code.ilike(like),
                AttendanceLog.punch_id.ilike(like),
                AttendanceLog.device_event_id.ilike(like),
                AttendanceLog.device_id.ilike(like),
                BiometricDevice.name.ilike(like),
            )
        )

    count_stmt = select(AttendanceLog.id)
    data_stmt = select(AttendanceLog).options(joinedload(AttendanceLog.device))
    if needs_device_join:
        join_condition = AttendanceLog.device_id == BiometricDevice.id
        count_stmt = count_stmt.join(BiometricDevice, join_condition)
        data_stmt = data_stmt.join(BiometricDevice, join_condition)
    if conditions:
        count_stmt = count_stmt.where(*conditions)
        data_stmt = data_stmt.where(*conditions)

    total = int(db.scalar(select(func.count()).select_from(count_stmt.subquery())) or 0)
    page = resolve_page(params.page, params.page_size, total)
    rows = db.scalars(
        data_stmt.order_by(
            AttendanceLog.occurred_at_utc.desc(),
            AttendanceLog.sequence_no.desc(),
        )
        .offset((page - 1) * params.page_size)
        .limit(params.page_size)
    ).unique().all()

    return page_window(
        (serialize_punch(row) for row in rows),
        total,
        page,
        params.page_size,
    )


@router.get("/punches/{punch_id}", summary="Attendance punch detail")
def get_punch(
    punch_id: str,
    db: Session = Depends(get_db),
    _: AuthContext = Depends(require_permission("attendance:view")),
) -> dict[str, Any]:
    return serialize_punch(_get_log(db, punch_id))


@router.get("/unmapped", summary="Oldest-first unmapped punch queue")
def unmapped_queue(
    db: Session = Depends(get_db),
    _: AuthContext = Depends(require_permission("attendance:view")),
) -> dict[str, Any]:
    rows = db.scalars(
        select(AttendanceLog)
        .where(AttendanceLog.status == AttendanceStatus.UNMAPPED)
        .options(joinedload(AttendanceLog.device))
        .order_by(
            func.coalesce(
                AttendanceLog.unmapped_first_seen_at,
                AttendanceLog.occurred_at_utc,
            ).asc(),
            AttendanceLog.sequence_no.asc(),
        )
    ).all()

    now = as_utc(utcnow())
    serialized: list[dict[str, Any]] = []
    for row in rows:
        anchor = as_utc(row.unmapped_first_seen_at or row.occurred_at_utc)
        wait = 0
        if anchor is not None and now is not None:
            wait = max(0, int((now - anchor).total_seconds() // 60))
        serialized.append(serialize_punch(row, wait_minutes=wait))

    oldest = max((row["waitMinutes"] for row in serialized), default=0)
    return {
        "rows": serialized,
        "total": len(serialized),
        "oldestWaitMinutes": oldest,
        "asOfUtc": iso_z(now),
    }


@router.post("/punches/{punch_id}/map", summary="Map an unmapped punch to an employee")
def map_punch(
    punch_id: str,
    payload: MapPunchRequest,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("attendance:manage")),
) -> dict[str, Any]:
    log = _get_log(db, punch_id)
    if log.status != AttendanceStatus.UNMAPPED:
        raise ConflictError("Only unmapped punches can be mapped.")

    employee = db.get(Employee, payload.employee_id) if payload.employee_id else None
    if employee is None and payload.employee_id:
        employee = db.scalars(
            select(Employee).where(Employee.code == payload.employee_id)
        ).first()
    if employee is None:
        raise NotFoundError("The selected employee does not exist.")

    now = as_utc(utcnow())
    template_id = (
        payload.template_id or log.unmapped_template_id or log.employee_code
    )
    target = f"{employee.code} · {employee.name} · {employee.department}"
    audit = append_user_audit(
        db,
        context.user,
        module="attendance",
        action="attendance.unmapped_map",
        action_label="Unmapped punch linked",
        target_resource=f"{log.punch_id} → {target}",
        reason=payload.audit_reason,
    )

    log.employee_id = employee.id
    log.employee_code = employee.code
    log.employee_name = employee.name
    log.department = employee.department
    log.status = AttendanceStatus.VERIFIED
    log.status_note = (
        f"Mapped from template {template_id} by {context.user.display_name}. "
        "Requeued for ERP sync."
    )
    log.method = (
        AttendanceMethod.ONE_TO_N
        if log.mode == BiometricMode.FACE
        else AttendanceMethod.ONE_TO_ONE
    )
    log.erp_status = ErpSyncStatus.QUEUED
    log.erp_batch_id = (
        f"ERP-{log.business_date:%m%d}-M{log.id[-3:]}"
    )
    log.erp_synced_at = None
    log.erp_message = "Requeued after manual template mapping."
    log.resolution_action = UnmappedResolutionAction.MAPPED
    log.resolution_template_id = template_id
    log.resolution_reason = payload.audit_reason
    log.resolved_by = context.user.display_name
    log.resolved_at = now
    log.resolution_employee_id = employee.id
    log.resolution_audit_ref = audit.audit_ref
    log.audit_ref = audit.audit_ref

    batch_ref = f"ERP-MAP-{log.id}"
    existing_job = db.scalars(
        select(ErpSyncJob).where(ErpSyncJob.batch_ref == batch_ref)
    ).first()
    if existing_job is None:
        db.add(
            ErpSyncJob(
                batch_ref=batch_ref,
                target=SyncTarget.ERP,
                dataset="Attendance punches",
                period_label=log.business_date.isoformat(),
                record_count=1,
                state=SyncJobState.PENDING,
                audit_ref=audit.audit_ref,
                payload_ref=f"attendance/{log.id}",
            )
        )

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "Punch was already mapped by another operator; refresh and retry."
        ) from exc
    response = serialize_punch(log)
    response["message"] = (
        f"{log.punch_id} mapped to {employee.code} and queued for ERP sync."
    )
    return response


@router.post("/punches/{punch_id}/flag", summary="Flag or ignore an unmapped punch")
def flag_punch(
    punch_id: str,
    payload: FlagPunchRequest,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("attendance:manage")),
) -> dict[str, Any]:
    log = _get_log(db, punch_id)
    if log.status != AttendanceStatus.UNMAPPED:
        raise ConflictError("Only unmapped punches can be flagged from this queue.")

    now = as_utc(utcnow())
    resolution = (
        UnmappedResolutionAction.IGNORED
        if payload.action == "ignored"
        else UnmappedResolutionAction.FLAGGED
    )
    label = "Punch ignored" if payload.action == "ignored" else "Punch flagged for review"
    audit = append_user_audit(
        db,
        context.user,
        module="attendance",
        action="attendance.flag_resolve",
        action_label=label,
        target_resource=(
            f"{log.punch_id} · {log.unmapped_template_id or log.employee_code}"
        ),
        reason=payload.audit_reason,
    )

    log.status = AttendanceStatus.FLAGGED
    log.status_note = (
        f"{'Ignored' if payload.action == 'ignored' else 'Flagged'} from the "
        f"unmapped queue by {context.user.display_name}: {payload.audit_reason}"
    )
    log.erp_status = ErpSyncStatus.SKIPPED
    log.erp_batch_id = None
    log.erp_synced_at = None
    log.erp_message = (
        "Ignored by operator; not sent to ERP."
        if payload.action == "ignored"
        else "Flagged for review; not sent to ERP."
    )
    log.resolution_action = resolution
    log.resolution_template_id = log.unmapped_template_id or log.employee_code
    log.resolution_reason = payload.audit_reason
    log.resolved_by = context.user.display_name
    log.resolved_at = now
    log.resolution_audit_ref = audit.audit_ref
    log.audit_ref = audit.audit_ref

    db.commit()
    response = serialize_punch(log)
    response["message"] = f"{log.punch_id} {payload.action} and excluded from ERP sync."
    return response
