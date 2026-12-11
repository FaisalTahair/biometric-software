"""Module 5 — prescribed exports, ERP/HRMS queue and LAN API connectors.

Every route is authenticated. Read routes need ``exports:view``; mutating routes
need ``exports:create`` (Super Admin and HR only). Artifacts are written to
``var_data/exports/artifacts`` and each generation/retry/revoke is appended to the
hash-chained audit trail in the same transaction as the business change.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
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
    get_session,
    require_permission,
)
from app.core.config import settings
from app.core.enums import (
    AuditModule,
    ErpSyncStatus,
    ExportFormat,
    ExportStatus,
    ExportTimeMode,
    ExportTimeZone,
    SyncJobState,
    SyncTarget,
    TokenStatus,
    WebhookStatus,
)
from app.core.exceptions import (
    AppValidationError,
    ConflictError,
    NotFoundError,
    ServiceUnavailableError,
)
from app.core.paths import safe_artifact_path
from app.core.security import generate_token, hash_token, utcnow
from app.db.models import ApiToken, ErpSyncJob, ExportJob, WebhookEndpoint
from app.schemas.export import (
    ApiTokenCreateRequest,
    ConnectorQuery,
    ErpQueueQuery,
    ExportArtifactQuery,
    GenerateExportRequest,
    SyncRetryRequest,
    TokenRevokeRequest,
    WebhookActionRequest,
    WebhookCreateRequest,
)
from app.services.audit_svc import append_user_audit, as_utc
from app.services.erp_connector import connection_test, erp_dry_run
from app.services.export_builder import build_export, preset_name, resolve_mapping
from app.services.serializers import (
    iso_z,
    page_window,
    resolve_page,
    serialize_api_token,
    serialize_export_artifact,
    serialize_sync_job,
    serialize_webhook,
    value_of,
)

router = APIRouter()

_view = require_permission("exports:view")
_create = require_permission("exports:create")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _now() -> datetime:
    return as_utc(utcnow())


def _actor_label(user: Any) -> str:
    return f"{user.display_name} ({user.operator_id})"


def _artifacts_dir() -> Path:
    path = settings.exports_dir / "artifacts"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _load_export(db: Session, reference: str) -> ExportJob:
    job = db.get(ExportJob, reference)
    if job is None:
        job = db.scalars(select(ExportJob).where(ExportJob.id == reference)).first()
    if job is None:
        raise NotFoundError(f"Export artifact {reference!r} was not found.")
    return job


def _load_job(db: Session, reference: str) -> ErpSyncJob:
    job = db.get(ErpSyncJob, reference)
    if job is None:
        job = db.scalars(
            select(ErpSyncJob).where(
                or_(ErpSyncJob.id == reference, ErpSyncJob.batch_ref == reference)
            )
        ).first()
    if job is None:
        raise NotFoundError(f"Sync job {reference!r} was not found.")
    return job


def _next_export_id(db: Session, moment: datetime) -> str:
    count = int(db.scalar(select(func.count()).select_from(ExportJob)) or 0)
    return f"EXP-{moment:%Y%m%d}-{count + 1:03d}"


def _next_simple_id(db: Session, model: Any, prefix: str) -> str:
    count = int(db.scalar(select(func.count()).select_from(model)) or 0)
    return f"{prefix}-{count + 1:03d}"


def _export_dataset(db: Session, now: datetime) -> dict[str, Any]:
    history = db.scalars(
        select(ExportJob).order_by(ExportJob.created_at.desc())
    ).all()
    jobs = db.scalars(select(ErpSyncJob).order_by(ErpSyncJob.created_at.desc())).all()
    tokens = db.scalars(select(ApiToken).order_by(ApiToken.created_at.desc())).all()
    webhooks = db.scalars(
        select(WebhookEndpoint).order_by(WebhookEndpoint.created_at.desc())
    ).all()
    return {
        "history": [serialize_export_artifact(row) for row in history],
        "jobs": [serialize_sync_job(row) for row in jobs],
        "tokens": [serialize_api_token(row) for row in tokens],
        "webhooks": [serialize_webhook(row) for row in webhooks],
        "generatedAtUtc": iso_z(now),
        "asOfUtc": iso_z(now),
    }


def _parse_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.lower() == "all":
        return None
    try:
        parsed = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
    except ValueError as exc:
        raise AppValidationError(f"Invalid datetime: {value!r}") from exc
    return as_utc(parsed)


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


# ---------------------------------------------------------------------------
# Dataset bootstrap (frontend ``fetchExportDataset``)
# ---------------------------------------------------------------------------


@router.get("", summary="Full Module 5 dataset for the console bootstrap")
def export_dataset(
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return _export_dataset(db, _now())


# ---------------------------------------------------------------------------
# Artifacts
# ---------------------------------------------------------------------------


@router.post("/generate", summary="Render a prescribed export and store the artifact")
def generate_export(
    payload: GenerateExportRequest,
    request: Request,
    context: AuthContext = Depends(_create),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    now = _now()
    try:
        built = build_export(
            db,
            preset_id=payload.preset_id,
            fmt=payload.format,
            time_mode=payload.time_mode,
            time_zone=payload.time_zone,
            from_date=payload.from_date,
            to_date=payload.to_date,
            shift=payload.shift,
            department=payload.department,
            terminal_id=payload.terminal_id,
            column_mapping_id=payload.column_mapping_id,
            now=now,
        )
    except ValueError as exc:  # unknown preset etc.
        raise AppValidationError(str(exc)) from exc

    artifact_id = _next_export_id(db, now)
    file_name = f"{artifact_id}_{built.file_name}"
    target = safe_artifact_path(_artifacts_dir(), file_name)
    try:
        target.write_bytes(built.content)
    except OSError as exc:
        raise ServiceUnavailableError(
            "Export storage is unavailable right now; try again shortly."
        ) from exc

    mapping = resolve_mapping(payload.column_mapping_id)
    job = ExportJob(
        id=artifact_id,
        preset_id=payload.preset_id,
        preset_name=preset_name(payload.preset_id),
        format=payload.format,
        file_name=file_name,
        status=ExportStatus.READY,
        record_count=built.record_count,
        size_bytes=len(built.content),
        time_mode=payload.time_mode,
        time_zone=payload.time_zone,
        scope_summary=built.scope_summary,
        filters={
            "fromDate": payload.from_date.isoformat() if payload.from_date else None,
            "toDate": payload.to_date.isoformat() if payload.to_date else None,
            "shift": payload.shift,
            "department": payload.department,
            "terminalId": payload.terminal_id,
        },
        column_mapping_id=mapping.get("id", "gem_default"),
        column_mapping_label=mapping.get("label", "GEM baseline layout"),
        column_mapping=mapping,
        requested_by=_actor_label(context.user),
        reason=payload.audit_reason,
        sha256=hashlib.sha256(built.content).hexdigest(),
        signed=True,
        download_path=f"/api/v1/exports/artifacts/{artifact_id}/download",
        expires_at=now + timedelta(hours=24),
        error_message=None,
    )
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.EXPORTS,
        action="exports.generate",
        action_label="Export generated",
        target_resource=f"{artifact_id} · {payload.preset_id} · {value_of(payload.format)}",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    job.audit_ref = entry.audit_ref
    db.add(job)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            f"Export artifact {artifact_id} already exists; retry."
        ) from exc
    db.refresh(job)

    return {
        "artifact": serialize_export_artifact(job),
        "auditRef": entry.audit_ref,
        "message": (
            f"{job.file_name} generated with {job.record_count:,} records "
            f"({job.size_bytes:,} bytes). Signed download valid for 24 hours."
        ),
    }


@router.get("/artifacts", summary="Paginated export artifact history")
def list_artifacts(
    params: Annotated[ExportArtifactQuery, Query()],
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(ExportJob)
    count_stmt = select(func.count()).select_from(ExportJob)
    status = _enum_filter(params.status, ExportStatus, "status")
    fmt = _enum_filter(params.format, ExportFormat, "format")
    if params.query:
        needle = f"%{params.query.strip().lower()}%"
        clause = or_(
            func.lower(ExportJob.id).like(needle),
            func.lower(ExportJob.preset_name).like(needle),
            func.lower(ExportJob.file_name).like(needle),
        )
        stmt = stmt.where(clause)
        count_stmt = count_stmt.where(clause)
    if status is not None:
        stmt = stmt.where(ExportJob.status == status)
        count_stmt = count_stmt.where(ExportJob.status == status)
    if params.preset_id:
        stmt = stmt.where(ExportJob.preset_id == params.preset_id)
        count_stmt = count_stmt.where(ExportJob.preset_id == params.preset_id)
    if fmt is not None:
        stmt = stmt.where(ExportJob.format == fmt)
        count_stmt = count_stmt.where(ExportJob.format == fmt)

    total = int(db.scalar(count_stmt) or 0)
    page = resolve_page(params.page, params.page_size, total)
    rows = db.scalars(
        stmt.order_by(ExportJob.created_at.desc())
        .offset((page - 1) * params.page_size)
        .limit(params.page_size)
    ).all()
    return page_window(
        [serialize_export_artifact(row) for row in rows], total, page, params.page_size
    )


@router.get("/artifacts/{artifact_id}", summary="Export artifact detail")
def get_artifact(
    artifact_id: str,
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return serialize_export_artifact(_load_export(db, artifact_id))


def _serve_artifact(db: Session, artifact_id: str, request: Request, user: Any) -> FileResponse:
    job = _load_export(db, artifact_id)
    path = safe_artifact_path(_artifacts_dir(), job.file_name)
    if not path.exists():
        raise NotFoundError(
            "The signed artifact file is no longer present on this node. Regenerate the export."
        )
    if job.status != ExportStatus.READY:
        raise AppValidationError("This export failed to render and cannot be downloaded.")
    append_user_audit(
        db,
        user,
        module=AuditModule.EXPORTS,
        action="exports.download",
        action_label="Signed export downloaded",
        target_resource=f"{job.id} · {job.file_name}",
        reason="Signed artifact downloaded from the LAN API.",
        source_ip=client_ip(request),
    )
    db.commit()
    media = {
        "csv": "text/csv",
        "json": "application/json",
        "xml": "application/xml",
        "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }.get(value_of(job.format), "application/octet-stream")
    return FileResponse(path, media_type=media, filename=job.file_name)


@router.get("/artifacts/{artifact_id}/download", summary="Download a signed artifact")
def download_artifact(
    artifact_id: str,
    request: Request,
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> FileResponse:
    return _serve_artifact(db, artifact_id, request, context.user)


@router.get("/{artifact_id}/download", summary="Download a signed artifact (alias)")
def download_artifact_alias(
    artifact_id: str,
    request: Request,
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> FileResponse:
    return _serve_artifact(db, artifact_id, request, context.user)


# ---------------------------------------------------------------------------
# ERP / HRMS queue
# ---------------------------------------------------------------------------


@router.get("/erp-queue", summary="ERP/HRMS outbound queue")
def erp_queue(
    params: Annotated[ErpQueueQuery, Query()],
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(ErpSyncJob)
    count_stmt = select(func.count()).select_from(ErpSyncJob)
    state = _enum_filter(params.state, SyncJobState, "state")
    target = _enum_filter(params.target, SyncTarget, "target")
    if params.query:
        needle = f"%{params.query.strip().lower()}%"
        clause = or_(
            func.lower(ErpSyncJob.batch_ref).like(needle),
            func.lower(ErpSyncJob.dataset).like(needle),
            func.lower(ErpSyncJob.period_label).like(needle),
        )
        stmt = stmt.where(clause)
        count_stmt = count_stmt.where(clause)
    if state is not None:
        stmt = stmt.where(ErpSyncJob.state == state)
        count_stmt = count_stmt.where(ErpSyncJob.state == state)
    if target is not None:
        stmt = stmt.where(ErpSyncJob.target == target)
        count_stmt = count_stmt.where(ErpSyncJob.target == target)

    total = int(db.scalar(count_stmt) or 0)
    page = resolve_page(params.page, params.page_size, total)
    rows = db.scalars(
        stmt.order_by(ErpSyncJob.created_at.desc())
        .offset((page - 1) * params.page_size)
        .limit(params.page_size)
    ).all()
    summary = erp_dry_run(db.scalars(select(ErpSyncJob)).all())
    window = page_window(
        [serialize_sync_job(row) for row in rows], total, page, params.page_size
    )
    window["summary"] = {
        "total": total,
        "queuedRecords": summary["records"],
        "retryable": len(
            [r for r in rows if value_of(r.state) in (SyncJobState.FAILED.value, SyncJobState.DEAD_LETTER.value)]
        ),
    }
    return window


def _apply_retry(db: Session, job: ErpSyncJob, now: datetime) -> None:
    was_dead = value_of(job.state) == SyncJobState.DEAD_LETTER.value
    job.attempt_count = 1 if was_dead else min(job.attempt_count + 1, job.max_attempts)
    job.state = SyncJobState.PENDING
    job.failure_code = None
    job.next_retry_at = now + timedelta(minutes=5)


@router.post("/erp-queue/{job_id}/retry", summary="Retry or release a queued batch")
def retry_sync(
    job_id: str,
    payload: SyncRetryRequest,
    request: Request,
    context: AuthContext = Depends(_create),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    job = _load_job(db, job_id)
    now = _now()
    was_dead = value_of(job.state) == SyncJobState.DEAD_LETTER.value
    _apply_retry(db, job, now)
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.INTEGRATIONS,
        action="integrations.sync_retry",
        action_label="ERP sync retry queued",
        target_resource=f"{job.batch_ref} · {value_of(job.target)}",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    job.audit_ref = entry.audit_ref
    db.commit()
    db.refresh(job)
    message = (
        f"Dead-letter batch {job.batch_ref} released back to the queue "
        f"(attempt {job.attempt_count}/{job.max_attempts})."
        if was_dead
        else f"Retry queued for {job.batch_ref} (attempt {job.attempt_count}/{job.max_attempts})."
    )
    return {
        "job": serialize_sync_job(job),
        "auditRef": entry.audit_ref,
        "message": f"{message} Reason: {payload.audit_reason}",
    }


@router.post("/erp-queue/{job_id}/approve", summary="Approve a gated batch for replay")
def approve_sync(
    job_id: str,
    payload: SyncRetryRequest,
    request: Request,
    context: AuthContext = Depends(_create),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    job = _load_job(db, job_id)
    now = _now()
    job.state = SyncJobState.PENDING
    job.requires_supervisor_approval = False
    job.payroll_locked = False
    job.next_retry_at = now + timedelta(minutes=2)
    job.failure_code = None
    job.supervisor_approved_by = _actor_label(context.user)
    job.supervisor_approved_at = now
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.INTEGRATIONS,
        action="integrations.sync_approve",
        action_label="ERP batch approved for replay",
        target_resource=f"{job.batch_ref} · {value_of(job.target)}",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    job.audit_ref = entry.audit_ref
    db.commit()
    db.refresh(job)
    return {
        "job": serialize_sync_job(job),
        "auditRef": entry.audit_ref,
        "message": f"{job.batch_ref} approved and released. Delivery retries within 2 minutes.",
    }


@router.post("/erp-queue/dry-run", summary="Validate the queued ERP payloads")
def erp_dry_run_route(
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rows = db.scalars(select(ErpSyncJob)).all()
    return erp_dry_run(rows, _now())


# ---------------------------------------------------------------------------
# Connectors: tokens & webhooks
# ---------------------------------------------------------------------------


def _connector_payload(db: Session) -> dict[str, Any]:
    tokens = db.scalars(select(ApiToken).order_by(ApiToken.created_at.desc())).all()
    webhooks = db.scalars(
        select(WebhookEndpoint).order_by(WebhookEndpoint.created_at.desc())
    ).all()
    return {
        "tokens": [serialize_api_token(row) for row in tokens],
        "webhooks": [serialize_webhook(row) for row in webhooks],
    }


@router.get("/connectors", summary="Scoped API tokens and webhook endpoints")
def list_connectors(
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return _connector_payload(db)


@router.post("/connectors/tokens", summary="Generate a scoped API token")
def create_token(
    payload: ApiTokenCreateRequest,
    request: Request,
    context: AuthContext = Depends(_create),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    now = _now()
    raw = f"hrm_live_{hashlib.sha256((payload.label + str(now.timestamp())).encode()).hexdigest()}"
    token = ApiToken(
        id=_next_simple_id(db, ApiToken, "TOK"),
        label=payload.label,
        prefix="hrm_live",
        token_hash=hash_token(raw),
        masked_secret=f"hrm_live_••••••••{raw[-4:]}",
        scopes=list(payload.scopes),
        status=TokenStatus.ACTIVE,
        created_by=_actor_label(context.user),
        expires_at=as_utc(payload.expires_at_utc) if payload.expires_at_utc else None,
    )
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.INTEGRATIONS,
        action="integrations.token_create",
        action_label="API token generated",
        target_resource=f"{token.id} · {token.label}",
        reason=payload.audit_reason or "Scoped API token generated for a LAN integration.",
        source_ip=client_ip(request),
    )
    db.add(token)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("API token id collided with another request; retry.") from exc
    db.refresh(token)
    return {
        "record": serialize_api_token(token),
        "secret": raw,
        "auditRef": entry.audit_ref,
        "message": (
            f"Token “{token.label}” generated with {len(token.scopes)} scopes. "
            "Copy the secret now — it is shown once."
        ),
    }


@router.post("/connectors/tokens/{token_id}/revoke", summary="Revoke an API token")
def revoke_token(
    token_id: str,
    payload: TokenRevokeRequest,
    request: Request,
    context: AuthContext = Depends(_create),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    token = db.get(ApiToken, token_id)
    if token is None:
        raise NotFoundError(f"API token {token_id!r} was not found.")
    now = _now()
    token.status = TokenStatus.REVOKED
    token.revoked_at = now
    token.revoked_reason = payload.audit_reason
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.INTEGRATIONS,
        action="integrations.token_revoke",
        action_label="API token revoked",
        target_resource=f"{token.id} · {token.label}",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    db.commit()
    db.refresh(token)
    return {
        "record": serialize_api_token(token),
        "auditRef": entry.audit_ref,
        "message": f"Token “{token.label}” revoked. Existing calls receive 401 immediately.",
    }


@router.post("/connectors/webhooks", summary="Register an outbound webhook")
def create_webhook(
    payload: WebhookCreateRequest,
    request: Request,
    context: AuthContext = Depends(_create),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    raw = f"whsec_{hashlib.sha256((payload.url + _now().isoformat()).encode()).hexdigest()}"
    webhook = WebhookEndpoint(
        id=_next_simple_id(db, WebhookEndpoint, "WH"),
        label=payload.label,
        url=payload.url,
        events=list(payload.events),
        secret_hash=hash_token(raw),
        masked_secret=f"whsec_••••••••{raw[-4:]}",
        status=WebhookStatus.ACTIVE,
        created_by=_actor_label(context.user),
    )
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.INTEGRATIONS,
        action="integrations.webhook_create",
        action_label="Webhook endpoint registered",
        target_resource=f"{webhook.id} · {webhook.label}",
        reason=payload.audit_reason or "Webhook endpoint registered for LAN event delivery.",
        source_ip=client_ip(request),
    )
    db.add(webhook)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Webhook id collided with another request; retry.") from exc
    db.refresh(webhook)
    return {
        "record": serialize_webhook(webhook),
        "secret": raw,
        "auditRef": entry.audit_ref,
        "message": (
            f"Webhook “{webhook.label}” registered for {len(webhook.events)} events. "
            "Signing secret shown once."
        ),
    }


@router.post("/connectors/webhooks/{webhook_id}/disable", summary="Disable a webhook")
def disable_webhook(
    webhook_id: str,
    payload: WebhookActionRequest,
    request: Request,
    context: AuthContext = Depends(_create),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    webhook = db.get(WebhookEndpoint, webhook_id)
    if webhook is None:
        raise NotFoundError(f"Webhook {webhook_id!r} was not found.")
    webhook.status = WebhookStatus.DISABLED
    webhook.disabled_at = _now()
    webhook.disabled_reason = payload.audit_reason
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.INTEGRATIONS,
        action="integrations.webhook_disable",
        action_label="Webhook endpoint disabled",
        target_resource=f"{webhook.id} · {webhook.label}",
        reason=payload.audit_reason,
        source_ip=client_ip(request),
    )
    db.commit()
    db.refresh(webhook)
    return {
        "record": serialize_webhook(webhook),
        "auditRef": entry.audit_ref,
        "message": f"Webhook “{webhook.label}” disabled. No deliveries will be attempted.",
    }


@router.post("/connectors/webhooks/{webhook_id}/rotate", summary="Rotate a webhook signing secret")
def rotate_webhook(
    webhook_id: str,
    request: Request,
    context: AuthContext = Depends(_create),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    webhook = db.get(WebhookEndpoint, webhook_id)
    if webhook is None:
        raise NotFoundError(f"Webhook {webhook_id!r} was not found.")
    raw = f"whsec_{hashlib.sha256((webhook.id + _now().isoformat()).encode()).hexdigest()}"
    webhook.secret_hash = hash_token(raw)
    webhook.masked_secret = f"whsec_••••••••{raw[-4:]}"
    entry = append_user_audit(
        db,
        context.user,
        module=AuditModule.INTEGRATIONS,
        action="integrations.webhook_rotate",
        action_label="Webhook signing secret rotated",
        target_resource=f"{webhook.id} · {webhook.label}",
        reason="Webhook signing secret rotated.",
        source_ip=client_ip(request),
    )
    db.commit()
    db.refresh(webhook)
    return {
        "record": serialize_webhook(webhook),
        "secret": raw,
        "auditRef": entry.audit_ref,
        "message": f"Signing secret rotated for “{webhook.label}”. Deliveries use the new secret immediately.",
    }


@router.post("/connectors/{connector_id}/dry-run", summary="Run a connector connection test")
def connector_dry_run(
    connector_id: str,
    context: AuthContext = Depends(_view),
    db: Session = Depends(get_db),
    kind: str = Query(default="auto"),
) -> dict[str, Any]:
    if kind not in ("auto", "token", "webhook"):
        raise AppValidationError(f"Invalid connector kind: {kind!r}")
    token: ApiToken | None = None
    webhook: WebhookEndpoint | None = None
    if kind in ("auto", "token"):
        token = db.get(ApiToken, connector_id)
    if token is None and kind in ("auto", "webhook"):
        webhook = db.get(WebhookEndpoint, connector_id)
    if token is not None:
        return connection_test("token", token, _now())
    if webhook is not None:
        return connection_test("webhook", webhook, _now())
    raise NotFoundError(f"Connector {connector_id!r} was not found.")
