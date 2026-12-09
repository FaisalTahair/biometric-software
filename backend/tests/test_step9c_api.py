"""Step 9C acceptance checks: Module 5 exports/ERP/connectors and Module 6 admin."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from app.core.config import settings
from app.db.session import SessionLocal
from app.services.audit_svc import verify_audit_chain


def _headers(payload: dict[str, Any]) -> dict[str, str]:
    return {"Authorization": f"Bearer {payload['token']}"}


# ---------------------------------------------------------------------------
# Module 5 — exports dataset, artifacts and download
# ---------------------------------------------------------------------------


def test_export_dataset_shape_and_read_rbac(
    client: TestClient,
    admin_headers: dict[str, str],
    auditor_headers: dict[str, str],
) -> None:
    response = client.get("/api/v1/exports", headers=admin_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {
        "history",
        "jobs",
        "tokens",
        "webhooks",
        "generatedAtUtc",
        "asOfUtc",
    }
    assert len(body["history"]) >= 8
    assert len(body["jobs"]) >= 10
    assert len(body["tokens"]) >= 3
    assert len(body["webhooks"]) >= 3

    artifact = body["history"][0]
    assert {
        "id",
        "presetId",
        "format",
        "fileName",
        "recordCount",
        "sizeBytes",
        "timeMode",
        "timeZone",
        "status",
        "downloadPath",
        "auditRef",
    } <= set(artifact)
    assert artifact["timeZone"] in {"Asia/Kolkata", "UTC"}

    # Auditor is read-only but may read the exports surface.
    read = client.get("/api/v1/exports", headers=auditor_headers)
    assert read.status_code == 200

    denied = client.post(
        "/api/v1/exports/generate",
        headers=auditor_headers,
        json={
            "presetId": "attendance_register",
            "format": "csv",
            "reason": "Auditor must not be able to generate exports.",
        },
    )
    assert denied.status_code == 403
    assert denied.json()["error"]["code"] == "forbidden"


def test_generate_export_writes_artifact_and_downloads(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    response = client.post(
        "/api/v1/exports/generate",
        headers=admin_headers,
        json={
            "presetId": "attendance_register",
            "format": "csv",
            "fromDate": "2026-12-01",
            "toDate": "2026-12-07",
            "shift": "all",
            "department": "all",
            "terminalId": "all",
            "timeMode": "ntp",
            "timeZone": "Asia/Kolkata",
            "columnMappingId": "gem_default",
            "reason": "Generate a step 9C acceptance artifact.",
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    artifact = payload["artifact"]
    assert artifact["status"] == "ready"
    assert artifact["recordCount"] > 0
    assert artifact["auditRef"].startswith("AUD-")

    path = settings.exports_dir / "artifacts" / artifact["fileName"]
    assert path.exists(), f"expected artifact file at {path}"
    content = path.read_bytes()
    assert content.startswith(b"Employee code") or b"Employee code" in content[:200]

    download = client.get(artifact["downloadPath"], headers=admin_headers)
    assert download.status_code == 200, download.text
    assert len(download.content) == len(content)

    listing = client.get(
        "/api/v1/exports/artifacts", headers=admin_headers, params={"page": 1, "pageSize": 5}
    )
    assert listing.status_code == 200
    assert listing.json()["total"] >= 1

    # Auditor cannot mutate but can download.
    auditor = _headers(
        client.post(
            "/api/v1/auth/login",
            json={"identifier": "auditor", "password": "Audit@1234"},
        ).json()
    )
    assert client.get(artifact["downloadPath"], headers=auditor).status_code == 200


def test_erp_queue_retry_and_rbac(
    client: TestClient,
    admin_headers: dict[str, str],
    operator_headers: dict[str, str],
) -> None:
    queue = client.get("/api/v1/exports/erp-queue", headers=admin_headers)
    assert queue.status_code == 200, queue.text
    assert queue.json()["total"] >= 10

    retry = client.post(
        "/api/v1/exports/erp-queue/SYN-20261207-012/retry",
        headers=admin_headers,
        json={"reason": "Retry after ERP gateway timeout in acceptance test."},
    )
    assert retry.status_code == 200, retry.text
    assert retry.json()["job"]["state"] == "pending"
    assert retry.json()["auditRef"].startswith("AUD-")

    denied = client.post(
        "/api/v1/exports/erp-queue/SYN-20261207-012/retry",
        headers=operator_headers,
        json={"reason": "Operator must not retry the ERP queue."},
    )
    assert denied.status_code == 403

    dry_run = client.post("/api/v1/exports/erp-queue/dry-run", headers=admin_headers)
    assert dry_run.status_code == 200
    assert dry_run.json()["kind"] == "erp"
    assert "checks" in dry_run.json()


def test_connector_token_lifecycle_and_dry_run(
    client: TestClient,
    admin_headers: dict[str, str],
    operator_headers: dict[str, str],
) -> None:
    created = client.post(
        "/api/v1/exports/connectors/tokens",
        headers=admin_headers,
        json={
            "label": "Step 9C acceptance token",
            "scopes": ["attendance:read", "exports:read"],
            "reason": "Create a scoped token for the acceptance test.",
        },
    )
    assert created.status_code == 200, created.text
    record = created.json()["record"]
    assert record["status"] == "active"
    assert created.json()["secret"].startswith("hrm_live_")
    assert record["maskedSecret"].endswith(created.json()["secret"][-4:])

    test = client.post(
        f"/api/v1/exports/connectors/{record['id']}/dry-run", headers=admin_headers
    )
    assert test.status_code == 200
    assert test.json()["kind"] == "token"

    revoked = client.post(
        f"/api/v1/exports/connectors/tokens/{record['id']}/revoke",
        headers=admin_headers,
        json={"reason": "Revoke the acceptance token after verification."},
    )
    assert revoked.status_code == 200, revoked.text
    assert revoked.json()["record"]["status"] == "revoked"

    denied = client.post(
        "/api/v1/exports/connectors/tokens",
        headers=operator_headers,
        json={"label": "Blocked", "scopes": ["attendance:read"], "reason": "Operator cannot mint tokens."},
    )
    assert denied.status_code == 403


# ---------------------------------------------------------------------------
# Module 6 — dataset, users and RBAC
# ---------------------------------------------------------------------------


def test_admin_dataset_shape_and_read_rbac(
    client: TestClient,
    admin_headers: dict[str, str],
    auditor_headers: dict[str, str],
) -> None:
    response = client.get("/api/v1/admin", headers=admin_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {
        "users",
        "auditLogs",
        "complianceExports",
        "releases",
        "backups",
        "generatedAtUtc",
        "asOfUtc",
    }
    assert len(body["users"]) >= 9
    assert len(body["auditLogs"]) >= 5000
    assert len(body["releases"]) >= 8
    assert len(body["backups"]) >= 6

    user = next(row for row in body["users"] if row["username"] == "admin")
    assert user["role"] == "super_admin"
    assert user["mfaEnabled"] is True

    assert client.get("/api/v1/admin", headers=auditor_headers).status_code == 200

    users = client.get("/api/v1/admin/users", headers=admin_headers, params={"pageSize": 5})
    assert users.status_code == 200
    assert users.json()["total"] >= 9
    assert len(users.json()["rows"]) == 5


def test_admin_role_change_and_status_toggle(
    client: TestClient,
    admin_headers: dict[str, str],
    auditor_headers: dict[str, str],
) -> None:
    changed = client.patch(
        "/api/v1/admin/users/usr-auditor-ext/role",
        headers=admin_headers,
        json={"role": "device_operator", "reason": "Acceptance test role reassignment."},
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["record"]["role"] == "device_operator"
    assert changed.json()["auditEntry"]["module"] == "roles"

    restored = client.patch(
        "/api/v1/admin/users/usr-auditor-ext/role",
        headers=admin_headers,
        json={"role": "auditor", "reason": "Restore the auditor role after the test."},
    )
    assert restored.status_code == 200
    assert restored.json()["record"]["role"] == "auditor"

    enabled = client.post(
        "/api/v1/admin/users/usr-ops-trainee/toggle-status",
        headers=admin_headers,
        json={"status": "active", "reason": "Re-enable the trainee for the acceptance test."},
    )
    assert enabled.status_code == 200, enabled.text
    assert enabled.json()["record"]["status"] == "active"

    disabled = client.post(
        "/api/v1/admin/users/usr-ops-trainee/toggle-status",
        headers=admin_headers,
        json={"status": "disabled", "reason": "Disable the trainee again after the test."},
    )
    assert disabled.status_code == 200
    assert disabled.json()["record"]["status"] == "disabled"

    denied = client.patch(
        "/api/v1/admin/users/usr-auditor-ext/role",
        headers=auditor_headers,
        json={"role": "super_admin", "reason": "Auditor must not escalate privileges."},
    )
    assert denied.status_code == 403


def test_admin_create_user_and_regenerate(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/v1/admin/users",
        headers=admin_headers,
        json={
            "username": "qa.operator",
            "displayName": "QA Operator",
            "email": "qa.operator@biometric.lan",
            "operatorId": "OP-9001",
            "role": "device_operator",
            "password": "Qa@123456",
            "site": "HQ Campus",
            "reason": "Create a QA operator for the acceptance test.",
        },
    )
    assert created.status_code in (200, 409), created.text
    if created.status_code == 200:
        assert created.json()["record"]["role"] == "device_operator"


def test_compliance_export_rbac_and_download(
    client: TestClient,
    admin_headers: dict[str, str],
    auditor_headers: dict[str, str],
    hr_headers: dict[str, str],
) -> None:
    # Auditor holds admin:export.
    generated = client.get(
        "/api/v1/admin/audit-logs/export",
        headers=auditor_headers,
        params={
            "format": "json",
            "module": "all",
            "reason": "Auditor compliance extract for the acceptance test.",
        },
    )
    assert generated.status_code == 200, generated.text
    record = generated.json()["record"]
    assert record["status"] == "ready"
    assert record["recordCount"] >= 5000
    assert len(record["sha256"]) == 64

    path = settings.exports_dir / "compliance" / record["fileName"]
    assert path.exists()
    assert path.read_bytes()[:1] == b"["

    download = client.get(record["downloadPath"], headers=auditor_headers)
    assert download.status_code == 200
    assert download.headers["content-type"].startswith("application/json")

    # HR has no admin:export.
    denied = client.get(
        "/api/v1/admin/audit-logs/export",
        headers=hr_headers,
        params={"format": "csv", "reason": "HR must not generate compliance exports."},
    )
    assert denied.status_code == 403


def test_updates_rollout_and_rbac(
    client: TestClient,
    admin_headers: dict[str, str],
    auditor_headers: dict[str, str],
) -> None:
    staged = client.post(
        "/api/v1/admin/updates/PKG-20261206-01/rollout",
        headers=admin_headers,
        json={"action": "stage", "reason": "Stage the console release for acceptance testing."},
    )
    assert staged.status_code == 200, staged.text
    assert staged.json()["record"]["state"] == "queued"
    assert staged.json()["auditEntry"]["module"] == "updates"

    advanced = client.post(
        "/api/v1/admin/updates/PKG-20261206-01/rollout",
        headers=admin_headers,
        json={"action": "advance", "reason": "Advance the staged console release."},
    )
    assert advanced.status_code == 200
    assert advanced.json()["record"]["state"] == "downloading"

    denied = client.post(
        "/api/v1/admin/updates/PKG-20261206-01/rollout",
        headers=auditor_headers,
        json={"action": "rollback", "reason": "Auditor must not roll back releases."},
    )
    assert denied.status_code == 403

    updates = client.get("/api/v1/admin/updates", headers=admin_headers)
    assert updates.status_code == 200
    assert updates.json()["total"] >= 8


def test_backup_snapshot_and_retention(
    client: TestClient,
    admin_headers: dict[str, str],
    auditor_headers: dict[str, str],
) -> None:
    created = client.post(
        "/api/v1/admin/backups/snapshot",
        headers=admin_headers,
        json={"reason": "Create a manual snapshot for the acceptance test."},
    )
    assert created.status_code == 200, created.text
    record = created.json()["record"]
    assert record["kind"] == "manual"
    assert record["restoreCheck"]["status"] == "pending"

    file_name = Path(record["fileName"]).name
    path = settings.backups_dir / "snapshots" / file_name
    assert path.exists(), f"expected backup file at {path}"
    assert path.stat().st_size > 0

    check = client.post(
        f"/api/v1/admin/backups/{record['id']}/restore-check",
        headers=admin_headers,
        json={"reason": "Verify the manual snapshot restore in the acceptance test."},
    )
    assert check.status_code == 200
    assert check.json()["record"]["restoreCheck"]["status"] == "verified"

    denied = client.post(
        "/api/v1/admin/backups/snapshot",
        headers=auditor_headers,
        json={"reason": "Auditor must not create backups."},
    )
    assert denied.status_code == 403

    retention = client.get("/api/v1/admin/retention", headers=admin_headers)
    assert retention.status_code == 200
    assert retention.json()["total"] == 5

    policy_id = retention.json()["rows"][0]["id"]
    patched = client.patch(
        f"/api/v1/admin/retention/{policy_id}",
        headers=admin_headers,
        json={"legalHold": True, "reason": "Apply a legal hold during the acceptance test."},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["record"]["legalHold"] is True


# ---------------------------------------------------------------------------
# Audit chain integrity across every mutation above
# ---------------------------------------------------------------------------


def test_audit_chain_remains_intact(client: TestClient) -> None:
    with SessionLocal() as session:
        report = verify_audit_chain(session)
    assert report["brokenLinks"] == 0, report
    assert report["verified"] == report["total"]
    assert report["total"] >= 5000
