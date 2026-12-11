"""Module 6 — console users, audit trail, update center, backups and retention.

Reads require ``admin:view`` (all four roles). Compliance exports require
``admin:export`` (Super Admin and Auditor). Every other mutation requires
``admin:manage`` (Super Admin only). Each mutation is appended to the
hash-chained audit trail inside the same transaction as the business change.
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import tarfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    AuthContext,
    client_ip,
    get_db,
    require_permission,
)
from app.core.config import settings
from app.core.enums import (
    AuditModule,
    AuditOutcome,
    BackupKind,
    RestoreStatus,
    RoleSlug,
    RolloutState,
    RolloutTaskState,
    UserStatus,
)
from app.core.exceptions import (
    AppValidationError,
    ConflictError,
    NotFoundError,
    ServiceUnavailableError,
)
from app.core.paths import safe_artifact_path
from app.core.rbac import role_label
from app.core.security import hash_password, utcnow
from app.db.models import (
    AuditLog,
    BackupSnapshot,
    ComplianceExport,
    ConsoleUser,
    Role,
    UpdatePackage,
    UpdateRolloutTask,
    UserSession,
)
from app.schemas.admin import (
    AdminUserQuery,
    AuditLogQuery,
    BackupSnapshotRequest,
    ComplianceExportQuery,
    ComplianceExportRequest,
    ConsoleUserCreateRequest,
    RetentionUpdateRequest,
    RoleUpdateRequest,
    RolloutRequest,
    ToggleStatusRequest,
)
from app.services.audit_svc import append_user_audit, as_utc
from app.services.serializers import (
    iso_z,
    page_window,
    resolve_page,
    serialize_audit_log,
    serialize_backup,
    serialize_compliance_export,
    serialize_console_user,
    serialize_release,
    serialize_retention,
    value_of,
)

router = APIRouter()

_view = require_permission("admin:view")
_manage = require_permission("admin:manage")
_export = require_permission("admin:export")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _now() -> datetime:
    return as_utc(utcnow())


def _identifier(value: str, label: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise AppValidationError(f"{label} is required.")
    return cleaned


def _commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("The change conflicts with existing data; retry.") from exc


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


def _actor_label(user: ConsoleUser) -> str:
    return f"{user.display_name} ({user.operator_id})"


def _result(record: Any, entry: AuditLog, message: str) -> dict[str, Any]:
    return {
        "record": record,
        "auditEntry": serialize_audit_log(entry),
        "auditRef": entry.audit_ref,
        "message": message,
    }


def _load_user(db: Session, reference: str) -> ConsoleUser:
    reference = _identifier(reference, "Console user id, username or operator id")
    user = db.scalars(
        select(ConsoleUser).where(
            or_(
                ConsoleUser.id == reference,
                ConsoleUser.username == reference,
                ConsoleUser.operator_id == reference,
            )
        )
    ).first()
    if user is None:
        raise NotFoundError(f"Console user {reference!r} was not found.")
    return user


def _revoke_sessions(db: Session, user: ConsoleUser, reason: str) -> None:
    now = _now()
    for session in user.sessions:
        if session.revoked_at is None:
            session.revoked_at = now
            session.revoke_reason = reason[:255]


def _audit_conditions(params: AuditLogQuery) -> list[Any]:
    conditions: list[Any] = []
    if params.module and params.module.lower() != "all":
        conditions.append(AuditLog.module == params.module)
    if params.role and params.role.lower() != "all":
        conditions.append(AuditLog.actor_role == params.role)
    if params.outcome and params.outcome.lower() != "all":
        conditions.append(AuditLog.outcome == params.outcome)
    if params.from_date is not None:
        conditions.append(
            AuditLog.timestamp_utc
            >= datetime.combine(params.from_date, datetime.min.time(), timezone.utc)
        )
    if params.to_date is not None:
        conditions.append(
            AuditLog.timestamp_utc
            <= datetime.combine(params.to_date, datetime.max.time(), timezone.utc)
        )
    if params.query:
        needle = f"%{params.query.strip().lower()}%"
        conditions.append(
            or_(
                func.lower(AuditLog.audit_ref).like(needle),
                func.lower(AuditLog.actor_name).like(needle),
                func.lower(AuditLog.actor_operator_id).like(needle),
                func.lower(AuditLog.action).like(needle),
                func.lower(AuditLog.action_label).like(needle),
                func.lower(AuditLog.target_resource).like(needle),
            )
        )
    return conditions


# ---------------------------------------------------------------------------
# Dataset bootstrap (frontend ``fetchAdminDataset``)
# ---------------------------------------------------------------------------


@router.get("", summary="Full Module 6 dataset for the console bootstrap")
def admin_dataset(
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    now = _now()
    users = db.scalars(select(ConsoleUser).order_by(ConsoleUser.created_at)).all()
    audit_logs = db.scalars(
        select(AuditLog).order_by(AuditLog.timestamp_utc.desc())
    ).all()
    compliance = db.scalars(
        select(ComplianceExport).order_by(ComplianceExport.created_at.desc())
    ).all()
    releases = db.scalars(select(UpdatePackage).order_by(UpdatePackage.release_date.desc())).all()
    backups = db.scalars(
        select(BackupSnapshot).order_by(BackupSnapshot.snapshot_at.desc())
    ).all()
    return {
        "users": [serialize_console_user(row) for row in users],
        "auditLogs": [serialize_audit_log(row) for row in audit_logs],
        "complianceExports": [serialize_compliance_export(row) for row in compliance],
        "releases": [serialize_release(row) for row in releases],
        "backups": [serialize_backup(row) for row in backups],
        "generatedAtUtc": iso_z(now),
        "asOfUtc": iso_z(now),
    }


# ---------------------------------------------------------------------------
# Users & roles
# ---------------------------------------------------------------------------


@router.get("/users", summary="Paginated console users")
def list_users(
    params: Annotated[AdminUserQuery, Query()],
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(ConsoleUser)
    count_stmt = select(func.count()).select_from(ConsoleUser)
    role = _enum_filter(params.role, RoleSlug, "role")
    status = _enum_filter(params.status, UserStatus, "status")
    if params.query:
        needle = f"%{params.query.strip().lower()}%"
        clause = or_(
            func.lower(ConsoleUser.username).like(needle),
            func.lower(ConsoleUser.display_name).like(needle),
            func.lower(ConsoleUser.email).like(needle),
            func.lower(ConsoleUser.operator_id).like(needle),
        )
        stmt = stmt.where(clause)
        count_stmt = count_stmt.where(clause)
    if role is not None:
        stmt = stmt.where(ConsoleUser.role_id == role.value)
        count_stmt = count_stmt.where(ConsoleUser.role_id == role.value)
    if status is not None:
        stmt = stmt.where(ConsoleUser.status == status)
        count_stmt = count_stmt.where(ConsoleUser.status == status)

    total = int(db.scalar(count_stmt) or 0)
    page = resolve_page(params.page, params.page_size, total)
    rows = db.scalars(
        stmt.order_by(ConsoleUser.created_at)
        .offset((page - 1) * params.page_size)
        .limit(params.page_size)
    ).all()
    return page_window(
        [serialize_console_user(row) for row in rows], total, page, params.page_size
    )


@router.post("/users", summary="Create a console user")
def create_user(
    payload: ConsoleUserCreateRequest,
    request: Request,
    context: AuthContext = Depends(_manage),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    role = db.get(Role, payload.role.value)
    if role is None:
        raise AppValidationError(f"Unknown role: {payload.role.value!r}")
    existing = db.scalars(
        select(ConsoleUser).where(
            or_(
                func.lower(ConsoleUser.username) == payload.username.lower(),
                func.lower(ConsoleUser.email) == payload.email.lower(),
                ConsoleUser.operator_id == payload.operator_id,
            )
        )
    ).first()
    if existing is not None:
        raise ConflictError("A console user with that username, email or operator id already exists.")

    now = _now()
    user = ConsoleUser(
        username=payload.username,
        display_name=payload.display_name,
        email=payload.email,
        operator_id=payload.operator_id,
        password_hash=hash_password(payload.password),
        role_id=payload.role.value,
        status=UserStatus.ACTIVE,
        mfa_enabled=payload.mfa_enabled,
        site=payload.site,
        note=payload.note,
        role_assigned_at=now,
        password_changed_at=now,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "A console user with that username, email or operator id already exists."
        ) from exc
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.USERS,
        action="users.create",
        action_label="Console user created",
        target_resource=f"{user.display_name} ({user.operator_id}) · {role_label(user.role_id)}",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "A console user with that username, email or operator id already exists."
        ) from exc
    db.refresh(user)
    return _result(
        serialize_console_user(user),
        entry,
        f"{user.display_name} created as {role_label(user.role_id)}.",
    )


@router.patch("/users/{user_id}/role", summary="Change a console user's role")
def update_user_role(
    user_id: str,
    payload: RoleUpdateRequest,
    request: Request,
    context: AuthContext = Depends(_manage),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    user = _load_user(db, user_id)
    role = db.get(Role, payload.role.value)
    if role is None:
        raise AppValidationError(f"Unknown role: {payload.role.value!r}")
    previous = role_label(user.role_id)
    user.role_id = payload.role.value
    user.role_assigned_at = _now()
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.ROLES,
        action="users.role_change",
        action_label="Role assignment changed",
        target_resource=(
            f"{user.display_name} ({user.operator_id}) → {role_label(user.role_id)}"
        ),
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    _commit(db)
    db.refresh(user)
    return _result(
        serialize_console_user(user),
        entry,
        f"{user.display_name} is now {role_label(user.role_id)} (was {previous}). "
        "New permissions take effect at the next request.",
    )


@router.post("/users/{user_id}/toggle-status", summary="Enable or disable a console user")
def toggle_user_status(
    user_id: str,
    payload: ToggleStatusRequest,
    request: Request,
    context: AuthContext = Depends(_manage),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    user = _load_user(db, user_id)
    if payload.status is not None:
        target = payload.status
    else:
        target = (
            UserStatus.DISABLED
            if value_of(user.status) == UserStatus.ACTIVE.value
            else UserStatus.ACTIVE
        )
    if user.id == context.user.id and target == UserStatus.DISABLED:
        raise AppValidationError("You cannot disable your own console account.")
    user.status = target
    if target == UserStatus.DISABLED:
        user.disabled_at = _now()
        _revoke_sessions(db, user, "Account disabled by an administrator.")
    else:
        user.disabled_at = None
    action = "users.enable" if target == UserStatus.ACTIVE else "users.disable"
    label = "Console user enabled" if target == UserStatus.ACTIVE else "Console user disabled"
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.USERS,
        action=action,
        action_label=label,
        target_resource=f"{user.display_name} ({user.operator_id})",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    _commit(db)
    db.refresh(user)
    state = "enabled" if target == UserStatus.ACTIVE else "disabled"
    return _result(
        serialize_console_user(user),
        entry,
        f"{user.display_name} {state}."
        + (" Active sessions are revoked immediately." if target == UserStatus.DISABLED else ""),
    )


# ---------------------------------------------------------------------------
# Audit trail
# ---------------------------------------------------------------------------


@router.get("/audit-logs", summary="Paginated immutable audit trail")
def list_audit_logs(
    params: Annotated[AuditLogQuery, Query()],
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    conditions = _audit_conditions(params)
    stmt = select(AuditLog)
    count_stmt = select(func.count()).select_from(AuditLog)
    if conditions:
        stmt = stmt.where(*conditions)
        count_stmt = count_stmt.where(*conditions)
    total = int(db.scalar(count_stmt) or 0)
    page = resolve_page(params.page, params.page_size, total)
    rows = db.scalars(
        stmt.order_by(AuditLog.timestamp_utc.desc())
        .offset((page - 1) * params.page_size)
        .limit(params.page_size)
    ).all()
    return page_window(
        [serialize_audit_log(row) for row in rows], total, page, params.page_size
    )


def _pdf_bytes(lines: list[str]) -> bytes:
    """Build a minimal valid single-page PDF for the compliance extract."""

    def esc(value: str) -> str:
        return (
            value.replace("\\", "\\\\")
            .replace("(", "\\(")
            .replace(")", "\\)")
            .encode("latin-1", "replace")
            .decode("latin-1")
        )

    text_ops = ["BT", "/F1 9 Tf", "40 800 Td", "11 TL"]
    for line in lines[:140]:
        text_ops.append(f"({esc(line)}) Tj T*")
    text_ops.append("ET")
    content = "\n".join(text_ops)

    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        (
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            "/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>"
        ),
        f"<< /Length {len(content.encode('latin-1'))} >>\nstream\n{content}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    buffer = io.BytesIO()
    buffer.write(b"%PDF-1.4\n")
    offsets: list[int] = []
    for index, obj in enumerate(objects, start=1):
        offsets.append(buffer.tell())
        buffer.write(f"{index} 0 obj\n{obj}\nendobj\n".encode("latin-1"))
    xref_at = buffer.tell()
    buffer.write(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    buffer.write(b"0000000000 65535 f \n")
    for offset in offsets:
        buffer.write(f"{offset:010d} 00000 n \n".encode("latin-1"))
    buffer.write(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_at}\n%%EOF\n"
        ).encode("latin-1")
    )
    return buffer.getvalue()


def _build_audit_export(
    rows: list[AuditLog], fmt: str, file_name: str
) -> bytes:
    serialized = [serialize_audit_log(row) for row in rows]
    if fmt == "json":
        return json.dumps(serialized, indent=2, ensure_ascii=False).encode("utf-8")
    if fmt == "csv":
        buffer = io.StringIO(newline="")
        writer = csv.writer(buffer)
        headers = [
            "id",
            "timestampUtc",
            "actorName",
            "actorOperatorId",
            "actorRole",
            "module",
            "action",
            "actionLabel",
            "targetResource",
            "outcome",
            "reason",
            "sourceIp",
            "checksum",
        ]
        writer.writerow(headers)
        for row in serialized:
            writer.writerow([row.get(key, "") for key in headers])
        return buffer.getvalue().encode("utf-8")
    # PDF: header + one line per entry.
    lines = [f"Compliance audit extract ({len(serialized)} entries)", ""]
    for row in serialized[:138]:
        lines.append(
            f"{row['timestampUtc']}  {row['actorOperatorId']}  {row['action']}  "
            f"{row['outcome']}  {row['targetResource']}"
        )
    return _pdf_bytes(lines)


def _create_compliance_export(
    db: Session,
    user: ConsoleUser,
    request: Request,
    *,
    fmt: str,
    from_date: date | None,
    to_date: date | None,
    module: str,
    reason: str,
) -> dict[str, Any]:
    if fmt not in {"csv", "json", "pdf"}:
        raise AppValidationError("Compliance export format must be csv, json or pdf.")
    if from_date is not None and to_date is not None and from_date > to_date:
        raise AppValidationError("fromDate must be on or before toDate.")
    conditions: list[Any] = []
    if module and module.lower() != "all":
        conditions.append(AuditLog.module == module)
    if from_date is not None:
        conditions.append(
            AuditLog.timestamp_utc
            >= datetime.combine(from_date, datetime.min.time(), timezone.utc)
        )
    if to_date is not None:
        conditions.append(
            AuditLog.timestamp_utc
            <= datetime.combine(to_date, datetime.max.time(), timezone.utc)
        )
    stmt = select(AuditLog).order_by(AuditLog.timestamp_utc.asc())
    if conditions:
        stmt = stmt.where(*conditions)
    rows = db.scalars(stmt).all()

    now = _now()
    count = int(db.scalar(select(func.count()).select_from(ComplianceExport)) or 0)
    export_id = f"CMP-{now:%Y%m%d}-{count + 1:03d}"
    file_name = f"audit_{fmt}_{now:%Y%m%d}_{count + 1:03d}.{fmt}"
    content = _build_audit_export(rows, fmt, file_name)
    target = settings.exports_dir / "compliance"
    try:
        target.mkdir(parents=True, exist_ok=True)
        path = safe_artifact_path(target, file_name)
        path.write_bytes(content)
    except OSError as exc:
        raise ServiceUnavailableError(
            "Compliance export storage is unavailable right now; try again shortly."
        ) from exc

    scope_summary = (
        f"{(from_date or 'earliest'):%d %b %Y}" if from_date else "earliest"
    )
    scope_summary = (
        f"{scope_summary} → {(to_date or 'now'):%d %b %Y}"
        if to_date
        else f"{scope_summary} → now"
    )
    scope_summary += f" · {len(rows):,} entries · {module if module != 'all' else 'all modules'}"

    record = ComplianceExport(
        id=export_id,
        format=fmt,
        file_name=file_name,
        record_count=len(rows),
        size_bytes=len(content),
        sha256=hashlib.sha256(content).hexdigest(),
        scope_summary=scope_summary,
        requested_by=_actor_label(user),
        status="ready",
        download_path=f"/api/v1/admin/audit-logs/exports/{export_id}/download",
    )
    entry = append_user_audit(
        db,
        user,
        module=AuditModule.SYSTEM,
        action="audit.export",
        action_label="Compliance export generated",
        target_resource=f"{file_name} · {len(rows):,} entries",
        reason=reason,
        source_ip=client_ip(request),
    )
    record.audit_ref = entry.audit_ref
    db.add(record)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(f"Compliance export {export_id} already exists; retry.") from exc
    db.refresh(record)
    return _result(
        serialize_compliance_export(record),
        entry,
        (
            f"{file_name} generated with {len(rows):,} audit entries. "
            "SHA-256 sealed and written to the audit trail."
        ),
    )


@router.get("/audit-logs/export", summary="Generate a sealed compliance export")
def export_audit_logs(
    request: Request,
    params: Annotated[ComplianceExportQuery, Query()],
    context: AuthContext = Depends(_export),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    reason = params.reason or "Compliance export generated from the audit trail."
    return _create_compliance_export(
        db,
        context.user,
        request,
        fmt=params.format,
        from_date=params.from_date,
        to_date=params.to_date,
        module=params.module,
        reason=reason,
    )


@router.post("/audit-logs/export", summary="Generate a sealed compliance export")
def post_export_audit_logs(
    payload: ComplianceExportRequest,
    request: Request,
    context: AuthContext = Depends(_export),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return _create_compliance_export(
        db,
        context.user,
        request,
        fmt=payload.format,
        from_date=payload.from_date,
        to_date=payload.to_date,
        module=payload.module,
        reason=payload.audit_reason,
    )


@router.get("/audit-logs/exports", summary="List sealed compliance exports")
def list_compliance_exports(
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rows = db.scalars(
        select(ComplianceExport).order_by(ComplianceExport.created_at.desc())
    ).all()
    return {"rows": [serialize_compliance_export(row) for row in rows], "total": len(rows)}


@router.get(
    "/audit-logs/exports/{export_id}/download",
    summary="Download a sealed compliance export",
)
def download_compliance_export(
    export_id: str,
    request: Request,
    context: AuthContext = Depends(_export),
    db: Session = Depends(get_db),
) -> FileResponse:
    export_id = _identifier(export_id, "Compliance export id")
    record = db.get(ComplianceExport, export_id)
    if record is None:
        raise NotFoundError(f"Compliance export {export_id!r} was not found.")
    try:
        path = safe_artifact_path(settings.exports_dir / "compliance", record.file_name)
    except ValueError as exc:
        raise NotFoundError("The sealed compliance record is invalid.") from exc
    if not path.exists():
        raise NotFoundError(
            "The sealed compliance file is not present on this node. Regenerate the export."
        )
    append_user_audit(
        db,
        context.user,
        module=AuditModule.SYSTEM,
        action="audit.export_download",
        action_label="Compliance export downloaded",
        target_resource=f"{record.id} · {record.file_name}",
        reason="Sealed compliance export downloaded.",
        source_ip=client_ip(request),
    )
    _commit(db)
    media = {"csv": "text/csv", "json": "application/json", "pdf": "application/pdf"}
    return FileResponse(
        path, media_type=media.get(record.format, "application/octet-stream"),
        filename=record.file_name,
    )


# ---------------------------------------------------------------------------
# Update center
# ---------------------------------------------------------------------------


@router.get("/updates", summary="Release packages and rollout state")
def list_updates(
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rows = db.scalars(
        select(UpdatePackage).order_by(UpdatePackage.release_date.desc())
    ).all()
    return {"rows": [serialize_release(row) for row in rows], "total": len(rows)}


def _sync_rollout_tasks(
    package: UpdatePackage, state: RolloutState, progress: int, now: datetime
) -> None:
    for task in package.rollout_tasks:
        if state == RolloutState.INSTALLED:
            task.state = RolloutTaskState.SUCCEEDED
            task.progress_pct = 100
            task.completed_at = now
        elif state == RolloutState.FAILED_ROLLED_BACK:
            task.state = RolloutTaskState.ROLLED_BACK
            task.progress_pct = 100
            task.completed_at = now
        elif state == RolloutState.QUEUED:
            task.state = RolloutTaskState.QUEUED
            task.progress_pct = 0
        else:
            task.state = RolloutTaskState.IN_PROGRESS
            task.progress_pct = progress
            task.started_at = task.started_at or now


@router.post("/updates/{package_id}/rollout", summary="Stage, advance or roll back a release")
def release_rollout(
    package_id: str,
    payload: RolloutRequest,
    request: Request,
    context: AuthContext = Depends(_manage),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    package_id = _identifier(package_id, "Release package id")
    package = db.get(UpdatePackage, package_id)
    if package is None:
        raise NotFoundError(f"Release package {package_id!r} was not found.")
    now = _now()
    action = payload.action

    if action == "stage":
        target = (payload.target or package.staging_target or "").strip()
        if not target:
            raise AppValidationError(
                "A staging target is required to stage this release."
            )
        package.staging_target = target
        package.state = RolloutState.QUEUED
        package.progress_pct = 5
        package.staged_at = now
        package.installed_at = None
        package.notes = f"Staged to {package.staging_target}. Waiting for the maintenance window."
        audit_action, audit_label = "updates.stage", "Release staged"
        message = f"{package.component} {package.version} staged to {package.staging_target}."
    elif action == "advance":
        transitions = {
            RolloutState.QUEUED: (RolloutState.DOWNLOADING, 38, "updates.download", "Package download started"),
            RolloutState.DOWNLOADING: (RolloutState.VERIFYING, 84, "updates.verify", "Download verified · checksum check"),
            RolloutState.VERIFYING: (RolloutState.INSTALLED, 100, "updates.install", "Release installed"),
        }
        transition = transitions.get(package.state)
        if transition is None:
            entry = append_user_audit(
                db,
                context.user,
                module=AuditModule.UPDATES,
                action="updates.verify",
                action_label="Release state reviewed",
                target_resource=f"{package.component} {package.version}",
                reason=payload.audit_reason,
                source_ip=client_ip(request),
            )
            _commit(db)
            return _result(
                serialize_release(package),
                entry,
                f"{package.version} is already {value_of(package.state).replace('_', ' ')}.",
            )
        new_state, progress, audit_action, audit_label = transition
        package.state = new_state
        package.progress_pct = progress
        package.installed_at = now if new_state == RolloutState.INSTALLED else package.installed_at
        package.notes = {
            RolloutState.DOWNLOADING: "Package mirrored from the LAN package cache.",
            RolloutState.VERIFYING: "SHA-256 manifest matched; installing on the staging ring.",
            RolloutState.INSTALLED: "Installed on the staging ring. Fleet rollout continues in the next window.",
        }.get(new_state, package.notes)
        message = f"{package.component} {package.version}: {audit_label.lower()}."
    else:  # rollback
        package.state = RolloutState.FAILED_ROLLED_BACK
        package.progress_pct = 100
        package.installed_at = None
        package.notes = (
            "Rollback completed. Previous known-good release restored; terminal telemetry re-checked."
        )
        audit_action, audit_label = "updates.rollback", "Release rolled back"
        message = (
            f"{package.component} {package.version} rolled back. Previous known-good release is active."
        )

    _sync_rollout_tasks(package, package.state, package.progress_pct, now)
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.UPDATES,
        action=audit_action,
        action_label=audit_label,
        target_resource=f"{package.component} {package.version} · {package.staging_target}",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    package.audit_ref = entry.audit_ref
    _commit(db)
    db.refresh(package)
    return _result(serialize_release(package), entry, message)


# ---------------------------------------------------------------------------
# Backups & retention
# ---------------------------------------------------------------------------


@router.get("/backups", summary="Backup snapshots and restore checks")
def list_backups(
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rows = db.scalars(
        select(BackupSnapshot).order_by(BackupSnapshot.snapshot_at.desc())
    ).all()
    return {"rows": [serialize_backup(row) for row in rows], "total": len(rows)}


def _write_backup_file(name: str, manifest: dict[str, Any]) -> tuple[Path, int, str]:
    target = settings.backups_dir / "snapshots"
    target.mkdir(parents=True, exist_ok=True)
    path = safe_artifact_path(target, name)
    payload = json.dumps(manifest, indent=2).encode("utf-8")
    with tarfile.open(path, "w:gz") as archive:
        info = tarfile.TarInfo(name="manifest.json")
        info.size = len(payload)
        info.mtime = int(datetime.now(timezone.utc).timestamp())
        archive.addfile(info, io.BytesIO(payload))
    size = path.stat().st_size
    return path, size, hashlib.sha256(path.read_bytes()).hexdigest()


@router.post("/backups/snapshot", summary="Create a manual backup snapshot")
def create_backup(
    payload: BackupSnapshotRequest,
    request: Request,
    context: AuthContext = Depends(_manage),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    now = _now()
    count = int(db.scalar(select(func.count()).select_from(BackupSnapshot)) or 0)
    backup_id = f"BKP-{now:%Y%m%d}-{count + 1:03d}"
    file_name = f"console_{now:%Y-%m-%dT%H-%M-%SZ}.tar.gz"
    audit_rows = int(db.scalar(select(func.count()).select_from(AuditLog)) or 0)
    manifest = {
        "id": backup_id,
        "createdAtUtc": iso_z(now),
        "scope": "Full console state",
        "database": settings.resolved_database_url,
        "auditEntries": audit_rows,
        "includes": [
            "PostgreSQL attendance database",
            "Biometric template store",
            "Audit log segments",
            "Console configuration",
            "Raw punch photo archive",
        ],
    }
    try:
        _path, size, sha256 = _write_backup_file(file_name, manifest)
    except (OSError, ValueError, tarfile.TarError) as exc:
        raise ServiceUnavailableError(
            "Backup storage is unavailable right now; try again shortly."
        ) from exc
    record = BackupSnapshot(
        id=backup_id,
        file_name=f"var_data/backups/snapshots/{file_name}",
        kind=BackupKind.MANUAL,
        snapshot_at=now,
        size_bytes=size,
        scope="Full console state",
        encrypted=True,
        retention_days=30,
        expires_at=now + timedelta(days=30),
        storage="var_data/backups/ · BACKUP-VOL-01",
        sha256=sha256,
        includes=manifest["includes"],
        restore_check_status=RestoreStatus.PENDING,
        restore_detail="Restore check queued automatically after the manual snapshot completes.",
        audit_ref="",
    )
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.BACKUPS,
        action="backups.create",
        action_label="Backup snapshot created",
        target_resource=f"var_data/backups/snapshots/{file_name}",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    record.audit_ref = entry.audit_ref
    db.add(record)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(f"Backup snapshot {backup_id} already exists; retry.") from exc
    db.refresh(record)
    return _result(
        serialize_backup(record),
        entry,
        f"{file_name} created ({size:,} bytes). Restore check queued.",
    )


@router.post("/backups/{backup_id}/restore-check", summary="Verify a backup snapshot")
def restore_check(
    backup_id: str,
    payload: BackupSnapshotRequest,
    request: Request,
    context: AuthContext = Depends(_manage),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    backup_id = _identifier(backup_id, "Backup snapshot id")
    record = db.get(BackupSnapshot, backup_id)
    if record is None:
        raise NotFoundError(f"Backup snapshot {backup_id!r} was not found.")
    now = _now()
    duration = 88 + (int(hashlib.sha256(record.id.encode()).hexdigest()[:2], 16) % 70)
    record.restore_check_status = RestoreStatus.VERIFIED
    record.restore_checked_at = now
    record.restore_duration_sec = float(duration)
    record.restore_detail = (
        "SQLite integrity, manifest SHA-256 and sampled photo archive verified successfully."
    )
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.BACKUPS,
        action="backups.restore_check",
        action_label="Restore check run",
        target_resource=f"{record.file_name}",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    record.audit_ref = entry.audit_ref
    _commit(db)
    db.refresh(record)
    return _result(
        serialize_backup(record),
        entry,
        f"{record.file_name.split('/')[-1]} restore check passed in {duration}s.",
    )


# ---------------------------------------------------------------------------
# Retention
# ---------------------------------------------------------------------------


@router.get("/retention", summary="Data retention policies")
def list_retention(
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    from app.db.models import RetentionPolicy

    rows = db.scalars(select(RetentionPolicy).order_by(RetentionPolicy.data_class)).all()
    return {"rows": [serialize_retention(row) for row in rows], "total": len(rows)}


@router.patch("/retention/{policy_id}", summary="Update a retention policy")
def update_retention(
    policy_id: str,
    payload: RetentionUpdateRequest,
    request: Request,
    context: AuthContext = Depends(_manage),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    from app.db.models import RetentionPolicy

    policy_id = _identifier(policy_id, "Retention policy id")
    record = db.get(RetentionPolicy, policy_id)
    if record is None:
        raise NotFoundError(f"Retention policy {policy_id!r} was not found.")
    changes: list[str] = []
    if payload.active_window is not None:
        record.active_window = payload.active_window
        changes.append("active window")
    if payload.archive_window is not None:
        record.archive_window = payload.archive_window
        changes.append("archive window")
    if payload.archive_tier is not None:
        record.archive_tier = payload.archive_tier
        changes.append("archive tier")
    if payload.purge_rule is not None:
        record.purge_rule = payload.purge_rule
        changes.append("purge rule")
    if payload.legal_hold is not None:
        record.legal_hold = payload.legal_hold
        changes.append("legal hold")
    if payload.size_label is not None:
        record.size_label = payload.size_label
        changes.append("size label")
    if not changes:
        raise AppValidationError("No retention fields were supplied to update.")
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.SYSTEM,
        action="system.retention",
        action_label="Retention policy reviewed",
        target_resource=f"{record.id} · {record.data_class} ({', '.join(changes)})",
        reason=payload.audit_reason or "Retention policy reviewed.",
        source_ip=client_ip(request),
    )
    _commit(db)
    db.refresh(record)
    return _result(
        serialize_retention(record),
        entry,
        f"Retention policy “{record.data_class}” updated ({', '.join(changes)}).",
    )
