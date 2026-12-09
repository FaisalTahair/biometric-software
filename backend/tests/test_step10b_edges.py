"""Step 10B edge cases: authentication, identifiers, traversal and duplicates."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.exceptions import ValidationError
from app.core.paths import safe_artifact_path

_EXPORT_BODY = {
    "presetId": "attendance_register",
    "format": "csv",
    "timeMode": "ntp",
    "timeZone": "Asia/Kolkata",
    "reason": "Edge-case test export.",
}


def test_requests_without_a_token_are_401(client: TestClient) -> None:
    for path in ("/api/v1/exports", "/api/v1/admin"):
        response = client.get(path)
        assert response.status_code == 401, response.text
        assert response.json()["error"]["code"] == "unauthorized"


def test_forbidden_mutations_are_403(
    client: TestClient,
    auditor_headers: dict[str, str],
    operator_headers: dict[str, str],
) -> None:
    denied = client.post("/api/v1/exports/generate", headers=auditor_headers, json=_EXPORT_BODY)
    assert denied.status_code == 403
    assert denied.json()["error"]["code"] == "forbidden"

    denied = client.post(
        "/api/v1/admin/backups/snapshot",
        headers=operator_headers,
        json={"reason": "Operator must not create snapshots."},
    )
    assert denied.status_code == 403


def test_unknown_identifiers_are_404(
    client: TestClient,
    admin_headers: dict[str, str],
    auditor_headers: dict[str, str],
) -> None:
    assert (
        client.get("/api/v1/exports/artifacts/EXP-99999999-999", headers=admin_headers).status_code
        == 404
    )
    assert (
        client.get(
            "/api/v1/admin/audit-logs/exports/CMP-99999999-999/download",
            headers=auditor_headers,
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/v1/admin/backups/BKP-99999999-999/restore-check",
            headers=admin_headers,
            json={"reason": "Unknown backup."},
        ).status_code
        == 404
    )
    assert (
        client.patch(
            "/api/v1/admin/users/usr-does-not-exist/role",
            headers=admin_headers,
            json={"role": "device_operator", "reason": "Unknown user."},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/v1/exports/erp-queue/SYN-DOES-NOT-EXIST/retry",
            headers=admin_headers,
            json={"reason": "Unknown sync job."},
        ).status_code
        == 404
    )


def test_traversal_identifiers_are_rejected(client: TestClient, admin_headers: dict[str, str]) -> None:
    response = client.get(
        "/api/v1/exports/artifacts/..%5C..%5Cetc%5Cpasswd/download",
        headers=admin_headers,
    )
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


@pytest.mark.parametrize(
    "name",
    ["../escape.csv", "a/../../escape.csv", "/etc/passwd"],
)
def test_safe_artifact_path_rejects_escapes(tmp_path: Path, name: str) -> None:
    with pytest.raises(ValidationError):
        safe_artifact_path(tmp_path, name)


def test_safe_artifact_path_allows_plain_names(tmp_path: Path) -> None:
    assert safe_artifact_path(tmp_path, "artifact.csv") == (tmp_path / "artifact.csv").resolve()


def test_duplicate_user_is_409_and_snapshots_are_distinct(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    payload = {
        "username": "edge.operator",
        "displayName": "Edge Operator",
        "email": "edge.operator@biometric.lan",
        "operatorId": "OP-9100",
        "role": "device_operator",
        "password": "Edge@123456",
        "reason": "Edge-case duplicate user test.",
    }
    first = client.post("/api/v1/admin/users", headers=admin_headers, json=payload)
    assert first.status_code == 200, first.text

    duplicate = client.post("/api/v1/admin/users", headers=admin_headers, json=payload)
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "conflict"

    one = client.post(
        "/api/v1/admin/backups/snapshot", headers=admin_headers, json={"reason": "Edge snapshot one."}
    )
    two = client.post(
        "/api/v1/admin/backups/snapshot", headers=admin_headers, json={"reason": "Edge snapshot two."}
    )
    assert one.status_code == 200 and two.status_code == 200
    assert one.json()["record"]["id"] != two.json()["record"]["id"]


def test_retry_is_idempotent_for_the_same_batch(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    for _ in range(2):
        response = client.post(
            "/api/v1/exports/erp-queue/SYN-20261207-012/retry",
            headers=admin_headers,
            json={"reason": "Idempotent retry edge-case test."},
        )
        assert response.status_code == 200, response.text
        assert response.json()["job"]["state"] == "pending"
