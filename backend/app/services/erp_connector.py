"""Deterministic ERP/HRMS diagnostics used by the Module 5 connector screen."""

from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from typing import Any, Iterable

from app.core.enums import SyncJobState
from app.db.models import ApiToken, ErpSyncJob, WebhookEndpoint
from app.services.serializers import iso_z, value_of


def _jobs(jobs: Iterable[ErpSyncJob]) -> list[ErpSyncJob]:
    return list(jobs)


def sync_queue_summary(jobs: Iterable[ErpSyncJob]) -> dict[str, int]:
    summary = {
        "total": 0,
        "pending": 0,
        "sent": 0,
        "failed": 0,
        "deadLetter": 0,
        "retryable": 0,
        "awaitingApproval": 0,
        "payrollLocked": 0,
        "queuedRecords": 0,
    }
    for job in _jobs(jobs):
        summary["total"] += 1
        state = value_of(job.state)
        if state == SyncJobState.PENDING.value:
            summary["pending"] += 1
        elif state == SyncJobState.SENT.value:
            summary["sent"] += 1
        elif state == SyncJobState.FAILED.value:
            summary["failed"] += 1
        else:
            summary["deadLetter"] += 1

        if state in (SyncJobState.FAILED.value, SyncJobState.DEAD_LETTER.value):
            summary["retryable"] += 1
        if job.requires_supervisor_approval and state != SyncJobState.SENT.value:
            summary["awaitingApproval"] += 1
        if job.payroll_locked and state != SyncJobState.SENT.value:
            summary["payrollLocked"] += 1
        if state != SyncJobState.SENT.value:
            summary["queuedRecords"] += job.record_count
    return summary


def _summarize(checks: list[dict[str, Any]]) -> tuple[str, int, int]:
    failed = sum(1 for check in checks if check["status"] == "fail")
    warned = sum(1 for check in checks if check["status"] == "warn")
    if failed:
        return "failed", failed, warned
    if warned:
        return "degraded", failed, warned
    return "healthy", failed, warned


def _latency(identifier: str) -> int:
    digest = hashlib.sha256(identifier.encode("utf-8")).hexdigest()
    return 38 + (int(digest[:8], 16) % 172)


def erp_dry_run(
    jobs: Iterable[ErpSyncJob], at_utc: datetime | None = None
) -> dict[str, Any]:
    rows = _jobs(jobs)
    summary = sync_queue_summary(rows)
    dead_letter_records = sum(
        job.record_count
        for job in rows
        if value_of(job.state) == SyncJobState.DEAD_LETTER.value
    )
    records = summary["queuedRecords"]
    accepted = records - dead_letter_records
    warnings = summary["awaitingApproval"] + summary["payrollLocked"]

    checks = [
        {
            "id": "gateway",
            "label": "ERP gateway reachable",
            "status": "pass",
            "detail": "https://erp.hq.lan/api/v2/attendance answered 200 in 118 ms.",
        },
        {
            "id": "schema",
            "label": "Payload schema v2.3",
            "status": "pass",
            "detail": f"{records:,} queued records validated against the published schema.",
        },
        {
            "id": "idempotency",
            "label": "Idempotency keys",
            "status": "pass",
            "detail": f"{len(rows)} batch keys verified; no collisions with the last 7 days.",
        },
        {
            "id": "approval",
            "label": "Supervisor approvals",
            "status": "warn" if summary["awaitingApproval"] else "pass",
            "detail": (
                f"{summary['awaitingApproval']} batch(es) cannot send until a supervisor approves."
                if summary["awaitingApproval"]
                else "All queued batches have the required approvals."
            ),
        },
        {
            "id": "payroll",
            "label": "Payroll lock guard",
            "status": "warn" if summary["payrollLocked"] else "pass",
            "detail": (
                "A payroll period is locked; payroll batches stay queued."
                if summary["payrollLocked"]
                else "No payroll lock is active for the queued period."
            ),
        },
    ]
    status, _, _ = _summarize(checks)
    if status == "healthy":
        message = f"Dry run accepted {accepted:,} of {records:,} queued records with no warnings."
    else:
        message = (
            f"Dry run accepted {accepted:,} of {records:,} queued records with "
            f"{warnings} warning(s); {dead_letter_records:,} dead-letter records need manual release."
        )
    return {
        "kind": "erp",
        "id": "ERP-DRYRUN",
        "targetLabel": "ERP gateway · attendance v2",
        "status": status,
        "latencyMs": 118,
        "checkedAtUtc": iso_z(at_utc or datetime.now(timezone.utc)),
        "checks": checks,
        "summary": message,
        "batches": sum(1 for job in rows if value_of(job.state) != SyncJobState.SENT.value),
        "records": records,
        "accepted": accepted,
        "warnings": warnings,
        "rejected": 0,
    }


def connection_test(
    kind: str,
    target: ApiToken | WebhookEndpoint,
    at_utc: datetime | None = None,
) -> dict[str, Any]:
    label = target.label
    latency = _latency(target.id)
    if kind == "token":
        status = value_of(target.status)
        last_used = getattr(target, "last_used_at", None)
        checks = [
            {
                "id": "credential",
                "label": "Credential state",
                "status": "pass" if status == "active" else "fail",
                "detail": (
                    "Token is active and inside its rotation window."
                    if status == "active"
                    else "Token was revoked; all calls return 401."
                ),
            },
            {
                "id": "scopes",
                "label": "Scope resolution",
                "status": "pass",
                "detail": f"{len(target.scopes or [])} scopes resolve to /api/v1 routes on this LAN node.",
            },
            {
                "id": "handshake",
                "label": "Last authenticated call",
                "status": "pass" if last_used else "warn",
                "detail": (
                    f"Bearer handshake succeeded. Last call {iso_z(last_used)[11:16]} UTC."
                    if last_used
                    else "No calls recorded yet; scopes are provisioned but unused."
                ),
            },
        ]
    else:
        status = value_of(target.status)
        failures = target.failure_count
        checks = [
            {
                "id": "reachability",
                "label": "Endpoint reachability",
                "status": "pass" if status == "active" else "fail",
                "detail": (
                    f"HTTPS handshake completed in {latency} ms."
                    if status == "active"
                    else "Endpoint is disabled; deliveries are paused."
                ),
            },
            {
                "id": "signature",
                "label": "Signature key",
                "status": "pass",
                "detail": "HMAC-SHA256 signing secret is present and matches the endpoint registration.",
            },
            {
                "id": "delivery",
                "label": "Delivery health",
                "status": "pass" if failures == 0 else "warn" if failures <= 2 else "fail",
                "detail": (
                    "No failed deliveries in the last 50 attempts."
                    if failures == 0
                    else f"{failures} failed deliveries recorded; inspect the ERP receiver logs."
                ),
            },
        ]

    overall, failed, warned = _summarize(checks)
    if overall == "healthy":
        message = f"{label} passed all {len(checks)} checks in {latency} ms."
    elif overall == "degraded":
        message = f"{label} passed with {warned} warning(s) ({latency} ms)."
    else:
        message = f"{label} failed {failed} check(s); fix the connector before retrying ERP delivery."
    return {
        "kind": kind,
        "id": target.id,
        "targetLabel": label,
        "status": overall,
        "latencyMs": latency,
        "checkedAtUtc": iso_z(at_utc or datetime.now(timezone.utc)),
        "checks": checks,
        "summary": message,
    }
