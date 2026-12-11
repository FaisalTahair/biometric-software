"""Employee master, biometric enrolment and terminal template sync endpoints."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.api.deps import AuthContext, get_db, require_permission
from app.core.enums import (
    BiometricMode,
    EmployeeStatus,
    EnrollmentMode,
    ShiftCode,
    TemplateKind,
    TemplateStatus,
)
from app.core.exceptions import AppValidationError, ConflictError, NotFoundError
from app.core.security import utcnow
from app.db.models import (
    BiometricDevice,
    BiometricTemplate,
    Employee,
    EmployeeTerminalSync,
)
from app.schemas.employee import (
    EmployeeCreate,
    EmployeeQuery,
    EmployeeUpdate,
    TemplatePushRequest,
)
from app.services.audit_svc import append_user_audit, as_utc
from app.services.serializers import (
    employee_audit_trail,
    page_window,
    resolve_page,
    serialize_employee,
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


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.lower() == "all":
        return None
    return cleaned


def _load_employee(db: Session, reference: str) -> Employee:
    employee = db.scalars(
        select(Employee)
        .where(
            or_(
                Employee.id == reference,
                Employee.code == reference,
                Employee.email == reference,
            )
        )
        .options(
            selectinload(Employee.templates),
            selectinload(Employee.terminal_syncs),
        )
    ).first()
    if employee is None:
        raise NotFoundError(f"Employee {reference!r} was not found.")
    return employee


def _employee_summary(db: Session) -> dict[str, Any]:
    total = int(db.scalar(select(func.count()).select_from(Employee)) or 0)
    active = int(
        db.scalar(
            select(func.count())
            .select_from(Employee)
            .where(Employee.status == EmployeeStatus.ACTIVE)
        )
        or 0
    )
    face_enrolled = int(
        db.scalar(
            select(func.count())
            .select_from(BiometricTemplate)
            .where(
                BiometricTemplate.kind == TemplateKind.FACE,
                BiometricTemplate.enrolled.is_(True),
            )
        )
        or 0
    )
    fingerprint_enrolled = int(
        db.scalar(
            select(func.count())
            .select_from(BiometricTemplate)
            .where(
                BiometricTemplate.kind == TemplateKind.FINGERPRINT,
                BiometricTemplate.enrolled.is_(True),
            )
        )
        or 0
    )
    fully_enrolled = int(
        db.scalar(
            select(func.count())
            .select_from(Employee)
            .where(
                Employee.templates.any(
                    and_(
                        BiometricTemplate.kind == TemplateKind.FACE,
                        BiometricTemplate.enrolled.is_(True),
                    )
                ),
                Employee.templates.any(
                    and_(
                        BiometricTemplate.kind == TemplateKind.FINGERPRINT,
                        BiometricTemplate.enrolled.is_(True),
                    )
                ),
            )
        )
        or 0
    )

    def template_status_count(status: TemplateStatus) -> int:
        return int(
            db.scalar(
                select(func.count())
                .select_from(BiometricTemplate)
                .where(BiometricTemplate.status == status)
            )
            or 0
        )

    def terminal_status_count(status: TemplateStatus) -> int:
        return int(
            db.scalar(
                select(func.count())
                .select_from(EmployeeTerminalSync)
                .where(EmployeeTerminalSync.status == status)
            )
            or 0
        )

    terminal_total = int(
        db.scalar(select(func.count()).select_from(EmployeeTerminalSync)) or 0
    )
    terminal_synced = terminal_status_count(TemplateStatus.SYNCED)
    terminal_pending = terminal_status_count(TemplateStatus.PENDING_PUSH)
    terminal_failed = terminal_status_count(TemplateStatus.FAILED)

    return {
        "total": total,
        "active": active,
        "inactive": total - active,
        "faceEnrolled": face_enrolled,
        "fingerprintEnrolled": fingerprint_enrolled,
        "fullyEnrolled": fully_enrolled,
        "templatesSynced": template_status_count(TemplateStatus.SYNCED),
        "templatesPending": template_status_count(TemplateStatus.PENDING_PUSH),
        "templatesFailed": template_status_count(TemplateStatus.FAILED),
        "templatesNotEnrolled": template_status_count(
            TemplateStatus.NOT_ENROLLED
        ),
        "terminalRowsTotal": terminal_total,
        "terminalRowsSynced": terminal_synced,
        "terminalRowsPending": terminal_pending,
        "terminalRowsFailed": terminal_failed,
        "syncPct": (
            round((terminal_synced / terminal_total) * 100, 1)
            if terminal_total
            else 0.0
        ),
    }


@router.get("", summary="Searchable employee roster")
def list_employees(
    params: Annotated[EmployeeQuery, Query()],
    db: Session = Depends(get_db),
    _: AuthContext = Depends(require_permission("employees:view")),
) -> dict[str, Any]:
    shift = _enum_filter(params.shift, ShiftCode, "shift")
    status = _enum_filter(params.status, EmployeeStatus, "status")
    sync = _enum_filter(params.sync, TemplateStatus, "sync state")
    department = _clean(params.department)

    conditions: list[Any] = []
    if department:
        conditions.append(Employee.department == department)
    if shift is not None:
        conditions.append(Employee.shift == shift)
    if status is not None:
        conditions.append(Employee.status == status)
    if sync is not None:
        conditions.append(
            or_(
                Employee.templates.any(BiometricTemplate.status == sync),
                Employee.terminal_syncs.any(EmployeeTerminalSync.status == sync),
            )
        )

    search = params.query.strip()
    if search:
        like = f"%{search}%"
        conditions.append(
            or_(
                Employee.name.ilike(like),
                Employee.code.ilike(like),
                Employee.id.ilike(like),
                Employee.department.ilike(like),
                Employee.designation.ilike(like),
                Employee.email.ilike(like),
                Employee.phone.ilike(like),
            )
        )

    count_stmt = select(Employee.id)
    if conditions:
        count_stmt = count_stmt.where(*conditions)
    total = int(db.scalar(select(func.count()).select_from(count_stmt.subquery())) or 0)
    page = resolve_page(params.page, params.page_size, total)

    data_stmt = select(Employee).options(
        selectinload(Employee.templates),
        selectinload(Employee.terminal_syncs),
    )
    if conditions:
        data_stmt = data_stmt.where(*conditions)
    rows = db.scalars(
        data_stmt.order_by(func.lower(Employee.name).asc(), Employee.id.asc())
        .offset((page - 1) * params.page_size)
        .limit(params.page_size)
    ).all()

    payload = page_window(
        (serialize_employee(row) for row in rows),
        total,
        page,
        params.page_size,
    )
    payload["summary"] = _employee_summary(db)
    return payload


@router.get("/{employee_id}", summary="Employee detail with terminal template status")
def get_employee(
    employee_id: str,
    db: Session = Depends(get_db),
    _: AuthContext = Depends(require_permission("employees:view")),
) -> dict[str, Any]:
    employee = _load_employee(db, employee_id)
    return serialize_employee(
        employee,
        audit_trail=employee_audit_trail(db, employee),
    )


@router.post("", status_code=201, summary="Create an employee master record")
def create_employee(
    payload: EmployeeCreate,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("employees:manage")),
) -> dict[str, Any]:
    existing = db.scalars(
        select(Employee).where(Employee.code == payload.code)
    ).first()
    if existing is not None:
        raise ConflictError(f"Employee code {payload.code!r} already exists.")

    now = as_utc(utcnow())
    employee = Employee(
        code=payload.code,
        name=payload.name,
        department=payload.department,
        designation=payload.designation,
        shift=payload.shift,
        status=payload.status,
        email=payload.email,
        phone=payload.phone,
        joined_on=payload.joined_on,
        biometric_mode=payload.biometric_mode,
        last_updated_at=now,
        audit_ref="",
    )
    db.add(employee)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            f"Employee code {payload.code!r} conflicts with an existing record."
        ) from exc

    for kind in (TemplateKind.FACE, TemplateKind.FINGERPRINT):
        db.add(
            BiometricTemplate(
                employee_id=employee.id,
                kind=kind,
                status=TemplateStatus.NOT_ENROLLED,
                enrolled=False,
                template_count=0,
            )
        )

    if payload.biometric_mode == EnrollmentMode.FACE:
        kinds = (TemplateKind.FACE,)
    elif payload.biometric_mode == EnrollmentMode.FINGER:
        kinds = (TemplateKind.FINGERPRINT,)
    else:
        kinds = (TemplateKind.FACE, TemplateKind.FINGERPRINT)

    for kind in kinds:
        mode = (
            BiometricMode.FACE
            if kind == TemplateKind.FACE
            else BiometricMode.FINGERPRINT
        )
        terminals = db.scalars(
            select(BiometricDevice)
            .where(BiometricDevice.mode == mode)
            .order_by(BiometricDevice.id)
        ).all()
        for terminal in terminals:
            db.add(
                EmployeeTerminalSync(
                    employee_id=employee.id,
                    terminal_id=terminal.id,
                    kind=kind,
                    status=TemplateStatus.NOT_ENROLLED,
                )
            )

    audit = append_user_audit(
        db,
        context.user,
        module="employees",
        action="employees.create",
        action_label="Employee created",
        target_resource=f"{employee.code} · {employee.name} · {employee.department}",
        reason=payload.audit_reason,
    )
    employee.audit_ref = audit.audit_ref
    db.commit()

    saved = _load_employee(db, employee.id)
    return serialize_employee(
        saved,
        audit_trail=employee_audit_trail(db, saved),
    )


@router.patch("/{employee_id}", summary="Update an employee profile")
def update_employee(
    employee_id: str,
    payload: EmployeeUpdate,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("employees:manage")),
) -> dict[str, Any]:
    employee = _load_employee(db, employee_id)
    changes: list[str] = []

    for field in ("name", "department", "designation", "shift", "status", "email", "phone"):
        if field not in payload.model_fields_set:
            continue
        value = getattr(payload, field)
        if value is None:
            continue
        current = getattr(employee, field)
        if value == current:
            continue
        setattr(employee, field, value)
        rendered = value.value if hasattr(value, "value") else value
        changes.append(f"{field} → {rendered}")

    if not changes:
        return serialize_employee(
            employee,
            audit_trail=employee_audit_trail(db, employee),
        )

    now = as_utc(utcnow())
    employee.last_updated_at = now
    audit = append_user_audit(
        db,
        context.user,
        module="employees",
        action="employees.update",
        action_label="Employee profile updated",
        target_resource=f"{employee.code} · {employee.name} · {employee.department}",
        reason=payload.audit_reason or f"Profile updated: {'; '.join(changes)}.",
    )
    employee.audit_ref = audit.audit_ref
    db.commit()

    saved = _load_employee(db, employee.id)
    return serialize_employee(
        saved,
        audit_trail=employee_audit_trail(db, saved),
    )


@router.post("/{employee_id}/push-templates", summary="Queue template sync across terminals")
def push_templates(
    employee_id: str,
    payload: TemplatePushRequest,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("employees:manage")),
) -> dict[str, Any]:
    employee = _load_employee(db, employee_id)
    now = as_utc(utcnow())

    templates = {
        template.kind: template
        for template in employee.templates
        if template.kind in payload.modalities and template.enrolled
    }
    if not templates:
        raise ConflictError(
            "None of the selected biometric modalities are enrolled for this employee."
        )

    enrolled_modalities = set(templates)
    affected_terminals = 0
    for row in employee.terminal_syncs:
        if row.kind in enrolled_modalities:
            row.status = TemplateStatus.PENDING_PUSH
            row.queued_at = now
            row.last_error = None
            affected_terminals += 1

    for kind, template in templates.items():
        template.status = TemplateStatus.PENDING_PUSH
        template.last_push_at = now
        template.last_error = None

    employee.last_updated_at = now
    labels = " + ".join(
        "Face" if kind == TemplateKind.FACE else "Fingerprint"
        for kind in sorted(enrolled_modalities, key=lambda item: item.value)
    )
    audit = append_user_audit(
        db,
        context.user,
        module="employees",
        action="employees.template_push",
        action_label="Template push queued",
        target_resource=f"{employee.code} · {employee.name}",
        reason=payload.audit_reason,
    )
    employee.audit_ref = audit.audit_ref
    db.commit()

    saved = _load_employee(db, employee.id)
    response = serialize_employee(
        saved,
        audit_trail=employee_audit_trail(db, saved),
    )
    response["queuedTerminals"] = affected_terminals
    response["message"] = (
        f"{labels} template push queued to {affected_terminals} terminals for "
        f"{employee.code}."
    )
    return response
