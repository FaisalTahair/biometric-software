"""Step 9B acceptance checks: auth, RBAC, modules 1-4 and audit integrity."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.db.models import AttendanceLog, AuditLog, ErpSyncJob
from app.db.session import SessionLocal
from app.services.audit_svc import verify_audit_chain

PASSWORD = "Admin@12345"


def _login(client: TestClient, identifier: str, password: str) -> dict[str, Any]:
    response = client.post(
        "/api/v1/auth/login",
        json={"identifier": identifier, "password": password},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _headers(payload: dict[str, Any]) -> dict[str, str]:
    return {"Authorization": f"Bearer {payload['token']}"}


def _admin(client: TestClient) -> dict[str, str]:
    return _headers(_login(client, "admin", PASSWORD))


def test_login_me_logout_and_generic_error(client: TestClient) -> None:
    bad = client.post(
        "/api/v1/auth/login",
        json={"identifier": "admin", "password": "wrong-password"},
    )
    assert bad.status_code == 401
    assert "Invalid credentials" in bad.json()["error"]["message"]

    payload = _login(client, "OP-1001", PASSWORD)
    assert payload["user"]["role"] == "super_admin"
    assert payload["user"]["displayName"] == "A. Sharma"
    assert "attendance:manage" in payload["rolePermissions"]
    assert "devices:manage" in payload["permissions"]
    assert payload["token"].startswith("sess_")
    assert payload["expiresAt"] > payload["issuedAt"]

    headers = _headers(payload)
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["user"]["username"] == "admin"
    assert me.json()["role"]["label"] == "Super Admin"

    out = client.post("/api/v1/auth/logout", headers=headers)
    assert out.status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_rbac_denies_unauthorized_roles(
    client: TestClient,
    auditor_headers: dict[str, str],
) -> None:
    queue = client.get("/api/v1/attendance/unmapped", headers=auditor_headers)
    assert queue.status_code == 200
    punch = queue.json()["rows"][0]

    denied = client.post(
        f"/api/v1/attendance/punches/{punch['id']}/map",
        headers=auditor_headers,
        json={
            "employeeId": "emp-1042",
            "reason": "Auditor should never be able to map a punch.",
        },
    )
    assert denied.status_code == 403
    assert denied.json()["error"]["code"] == "forbidden"

    operator = _headers(_login(client, "operator", "Oper@1234"))
    create = client.post(
        "/api/v1/employees",
        headers=operator,
        json={"code": "EMP-9500", "name": "Blocked User", "department": "Production"},
    )
    assert create.status_code == 403

    hr = _headers(_login(client, "hr.manager", "Hr@123456"))
    restart = client.post(
        "/api/v1/devices/FG-01/restart",
        headers=hr,
        json={"reason": "HR is not allowed to command terminals."},
    )
    assert restart.status_code == 403


def test_dashboard_summary_and_feed(client: TestClient, admin_headers: dict[str, str]) -> None:
    response = client.get("/api/v1/dashboard/summary", headers=admin_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {"kpi", "alerts", "punches", "terminals", "asOfUtc"}
    assert body["kpi"]["headcount"] == 1412
    assert body["kpi"]["totalTerminals"] == 12
    assert len(body["terminals"]) == 12
    assert body["punches"], "recent punch feed should not be empty"
    assert body["alerts"], "seeded incidents should raise alerts"

    feed = body["punches"][0]
    assert {"deviceEventId", "verification", "occurredAtUtc", "receivedVia"} <= set(feed)
    assert feed["verification"]["status"] in {
        "verified",
        "manual_override",
        "failed",
        "pending",
    }

    filtered = client.get(
        "/api/v1/dashboard/summary",
        headers=admin_headers,
        params={"terminalId": "FP-02", "limit": 5},
    )
    assert filtered.status_code == 200
    assert all(row["terminalId"] == "FP-02" for row in filtered.json()["punches"])

    pending = client.get(
        "/api/v1/dashboard/summary",
        headers=admin_headers,
        params={"status": "pending"},
    )
    assert pending.status_code == 200
    assert all(
        row["verification"]["status"] == "pending"
        for row in pending.json()["punches"]
    )


def test_employee_roster_filters_and_detail(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    first = client.get(
        "/api/v1/employees", headers=admin_headers, params={"pageSize": 5, "page": 1}
    )
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["total"] == 1412
    assert body["pageCount"] == 283
    assert len(body["rows"]) == 5
    assert body["summary"]["total"] == 1412
    assert body["summary"]["terminalRowsTotal"] > 0

    production = client.get(
        "/api/v1/employees",
        headers=admin_headers,
        params={"department": "Production", "pageSize": 20},
    )
    assert production.status_code == 200
    assert all(row["department"] == "Production" for row in production.json()["rows"])

    search = client.get(
        "/api/v1/employees",
        headers=admin_headers,
        params={"query": "EMP-1042"},
    )
    assert search.status_code == 200
    assert search.json()["total"] >= 1
    assert search.json()["rows"][0]["code"] == "EMP-1042"

    inactive = client.get(
        "/api/v1/employees",
        headers=admin_headers,
        params={"status": "inactive", "pageSize": 10},
    )
    assert inactive.status_code == 200
    assert all(row["status"] == "inactive" for row in inactive.json()["rows"])

    detail = client.get("/api/v1/employees/EMP-1042", headers=admin_headers)
    assert detail.status_code == 200
    employee = detail.json()
    assert employee["code"] == "EMP-1042"
    assert len(employee["terminalSync"]) > 0
    assert employee["face"]["kind"] == "face"
    assert "auditTrail" in employee


def test_employee_create_update_and_template_push(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    create = client.post(
        "/api/v1/employees",
        headers=admin_headers,
        json={
            "code": "EMP-9001",
            "name": "Step Nine B",
            "department": "Quality Assurance",
            "designation": "QA Inspector",
            "shift": "C",
            "status": "active",
            "email": "step9b@biometric.lan",
            "phone": "+91 90000 00001",
            "joinedOn": "2026-12-08",
            "biometricMode": "face_fingerprint",
            "reason": "New joiner approved by the HR manager.",
        },
    )
    assert create.status_code == 201, create.text
    created = create.json()
    assert created["code"] == "EMP-9001"
    assert created["face"]["status"] == "not_enrolled"
    assert created["auditRef"]
    assert created["auditTrail"]

    duplicate = client.post(
        "/api/v1/employees",
        headers=admin_headers,
        json={"code": "EMP-9001", "name": "Duplicate", "department": "Stores"},
    )
    assert duplicate.status_code == 409

    patch = client.patch(
        "/api/v1/employees/EMP-9001",
        headers=admin_headers,
        json={"designation": "Senior QA Inspector", "shift": "B"},
    )
    assert patch.status_code == 200, patch.text
    updated = patch.json()
    assert updated["designation"] == "Senior QA Inspector"
    assert updated["shift"] == "B"
    assert updated["auditRef"] != created["auditRef"]

    # Pick a seeded employee with an enrolled face template.
    roster = client.get(
        "/api/v1/employees", headers=admin_headers, params={"pageSize": 200}
    )
    assert roster.status_code == 200
    candidates = [
        row for row in roster.json()["rows"] if row["face"]["enrolled"]
    ]
    assert candidates
    target = candidates[0]

    push = client.post(
        f"/api/v1/employees/{target['id']}/push-templates",
        headers=admin_headers,
        json={
            "modalities": ["face"],
            "reason": "Re-push face template after terminal maintenance.",
        },
    )
    assert push.status_code == 200, push.text
    pushed = push.json()
    assert pushed["face"]["status"] == "pending_push"
    assert pushed["queuedTerminals"] > 0
    assert all(
        row["status"] == "pending_push"
        for row in pushed["terminalSync"]
        if row["kind"] == "face"
    )

    too_short = client.post(
        f"/api/v1/employees/{target['id']}/push-templates",
        headers=admin_headers,
        json={"modalities": ["face"], "reason": "short"},
    )
    assert too_short.status_code == 422


def test_attendance_pagination_filters_and_detail(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    page_one = client.get(
        "/api/v1/attendance/punches",
        headers=admin_headers,
        params={"pageSize": 5, "page": 1},
    )
    assert page_one.status_code == 200, page_one.text
    body = page_one.json()
    assert body["total"] == 84
    assert body["pageCount"] == 17
    assert len(body["rows"]) == 5
    assert body["from"] == 1 and body["to"] == 5

    page_two = client.get(
        "/api/v1/attendance/punches",
        headers=admin_headers,
        params={"pageSize": 5, "page": 2},
    )
    assert page_two.status_code == 200
    assert {
        row["id"] for row in page_two.json()["rows"]
    }.isdisjoint({row["id"] for row in body["rows"]})

    terminal = client.get(
        "/api/v1/attendance/punches",
        headers=admin_headers,
        params={"terminalId": "FG-03", "pageSize": 50},
    )
    assert terminal.status_code == 200
    assert terminal.json()["total"] > 0
    assert all(row["terminalId"] == "FG-03" for row in terminal.json()["rows"])

    unmapped = client.get(
        "/api/v1/attendance/punches",
        headers=admin_headers,
        params={"status": "unmapped", "pageSize": 50},
    )
    assert unmapped.status_code == 200
    assert unmapped.json()["total"] > 0
    assert all(row["status"] == "unmapped" for row in unmapped.json()["rows"])

    today = client.get(
        "/api/v1/attendance/punches",
        headers=admin_headers,
        params={"fromDate": "2026-12-07", "toDate": "2026-12-07", "pageSize": 50},
    )
    assert today.status_code == 200
    assert today.json()["total"] > 0
    assert all(row["businessDate"] == "2026-12-07" for row in today.json()["rows"])

    combined = client.get(
        "/api/v1/attendance/punches",
        headers=admin_headers,
        params={"mode": "fingerprint", "shift": "B", "pageSize": 50},
    )
    assert combined.status_code == 200
    assert all(
        row["mode"] == "fingerprint" and row["shift"] == "B"
        for row in combined.json()["rows"]
    )

    search = client.get(
        "/api/v1/attendance/punches",
        headers=admin_headers,
        params={"search": "Priya Nair", "pageSize": 50},
    )
    assert search.status_code == 200
    assert search.json()["total"] > 0
    assert all("Priya Nair" in row["employeeName"] for row in search.json()["rows"])

    sample = body["rows"][0]
    detail = client.get(
        f"/api/v1/attendance/punches/{sample['punchId']}", headers=admin_headers
    )
    assert detail.status_code == 200
    assert detail.json()["id"] == sample["id"]


def test_unmapped_queue_map_and_flag(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    queue = client.get("/api/v1/attendance/unmapped", headers=admin_headers)
    assert queue.status_code == 200
    body = queue.json()
    assert body["total"] >= 2
    waits = [row["waitMinutes"] for row in body["rows"]]
    # Oldest-first FIFO: the longest wait is at the top of the queue.
    assert waits == sorted(waits, reverse=True)
    assert body["oldestWaitMinutes"] == waits[0]
    assert all(row["waitMinutes"] >= 0 for row in body["rows"])

    roster = client.get(
        "/api/v1/employees", headers=admin_headers, params={"pageSize": 1}
    )
    employee = roster.json()["rows"][0]

    first = body["rows"][0]
    mapped = client.post(
        f"/api/v1/attendance/punches/{first['id']}/map",
        headers=admin_headers,
        json={
            "employeeId": employee["id"],
            "reason": "Manual maker-checker mapping after template review.",
        },
    )
    assert mapped.status_code == 200, mapped.text
    mapped_body = mapped.json()
    assert mapped_body["status"] == "verified"
    assert mapped_body["employeeId"] == employee["id"]
    assert mapped_body["erp"]["status"] == "queued"
    assert mapped_body["resolution"]["action"] == "mapped"
    assert mapped_body["auditRef"]

    with SessionLocal() as session:
        job = session.scalars(
            select(ErpSyncJob).where(
                ErpSyncJob.batch_ref == f"ERP-MAP-{first['id']}"
            )
        ).first()
        assert job is not None
        assert job.record_count == 1

    repeat = client.post(
        f"/api/v1/attendance/punches/{first['id']}/map",
        headers=admin_headers,
        json={
            "employeeId": employee["id"],
            "reason": "Repeating the map must be rejected as a conflict.",
        },
    )
    assert repeat.status_code == 409

    second = body["rows"][1]
    flagged = client.post(
        f"/api/v1/attendance/punches/{second['id']}/flag",
        headers=admin_headers,
        json={
            "action": "flagged",
            "reason": "Punch remains outside the shift window after review.",
        },
    )
    assert flagged.status_code == 200, flagged.text
    flagged_body = flagged.json()
    assert flagged_body["status"] == "flagged"
    assert flagged_body["erp"]["status"] == "skipped"
    assert flagged_body["resolution"]["action"] == "flagged"

    short_reason = client.post(
        f"/api/v1/attendance/punches/{second['id']}/flag",
        headers=admin_headers,
        json={"action": "ignored", "reason": "too short"},
    )
    assert short_reason.status_code == 422


def test_device_fleet_filters_and_commands(
    client: TestClient, admin_headers: dict[str, str], hr_headers: dict[str, str]
) -> None:
    fleet = client.get(
        "/api/v1/devices", headers=admin_headers, params={"pageSize": 8, "page": 1}
    )
    assert fleet.status_code == 200, fleet.text
    body = fleet.json()
    assert body["total"] == 12
    assert body["summary"]["total"] == 12
    assert body["summary"]["templateCapacity"] > 0
    # Unhealthy terminals sort first.
    assert body["rows"][0]["status"] == "offline"

    zone = client.get(
        "/api/v1/devices",
        headers=admin_headers,
        params={"zone": "Gate 1", "pageSize": 20},
    )
    assert zone.status_code == 200
    assert zone.json()["total"] > 0
    assert all(row["zone"] == "Gate 1" for row in zone.json()["rows"])

    detail = client.get("/api/v1/devices/FG-01", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["id"] == "FG-01"
    assert "auditTrail" in detail.json()

    ntp = client.post(
        "/api/v1/devices/FG-01/sync-ntp",
        headers=admin_headers,
        json={"reason": "Terminal clock exceeded the drift tolerance."},
    )
    assert ntp.status_code == 200, ntp.text
    ntp_body = ntp.json()
    assert ntp_body["queued"] is False
    assert ntp_body["device"]["ntpOffsetMs"] == 0
    assert ntp_body["device"]["lastNtpSyncAtUtc"]

    push = client.post(
        "/api/v1/devices/FG-02/push-config",
        headers=admin_headers,
        json={"reason": "Push the refreshed roster baseline to the terminal."},
    )
    assert push.status_code == 200, push.text
    pushed = push.json()["device"]
    assert pushed["templates"]["face"] == pushed["templateTargets"]["face"]

    restart = client.post(
        "/api/v1/devices/FP-02/restart",
        headers=admin_headers,
        json={"reason": "Scheduled maintenance restart for the drifting unit."},
    )
    assert restart.status_code == 200, restart.text
    restarted = restart.json()["device"]
    assert restarted["uptimeSeconds"] == 0
    assert restarted["status"] == "online"

    offline = client.post(
        "/api/v1/devices/FG-03/sync-ntp",
        headers=admin_headers,
        json={"reason": "Queue a sync for the offline HR block terminal."},
    )
    assert offline.status_code == 200, offline.text
    offline_body = offline.json()
    assert offline_body["queued"] is True
    assert offline_body["device"]["pendingCommands"] >= 1

    denied = client.post(
        "/api/v1/devices/FG-01/restart",
        headers=hr_headers,
        json={"reason": "HR role must not command the terminal fleet."},
    )
    assert denied.status_code == 403


def test_usb_import_is_idempotent(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    def row(
        row_id: str,
        code: str,
        name: str,
        sequence: int,
        offset_minutes: int,
        flag: str = "ok",
    ) -> dict[str, Any]:
        raw = datetime(2026, 12, 7, 9, 0, tzinfo=timezone.utc) + timedelta(
            minutes=offset_minutes
        )
        return {
            "id": row_id,
            "employeeCode": code,
            "employeeName": name,
            "punchType": "IN" if offset_minutes % 2 == 0 else "OUT",
            "rawAtUtc": raw.isoformat().replace("+00:00", "Z"),
            "correctedAtUtc": (raw - timedelta(seconds=2))
            .isoformat()
            .replace("+00:00", "Z"),
            "flag": flag,
            "sequenceNo": sequence,
        }

    payload = {
        "deviceId": "FG-03",
        "fileName": "FG-03_OFFLINE_20261207.csv",
        "sizeBytes": 4096,
        "checksum": "a" * 64,
        "exportedAtUtc": "2026-12-07T09:35:00Z",
        "reason": "Offline USB bundle returned from the field engineer.",
        "rows": [
            row("FG03-usb-001", "EMP-1042", "Priya Nair", 900_000_001, 1),
            row("FG03-usb-002", "EMP-1088", "Rakesh Kumar", 900_000_002, 2),
            row("FG03-usb-003", "EMP-1120", "Ananya Deshmukh", 900_000_003, 3, "duplicate"),
            row("FG03-usb-004", "EMP-1156", "Suresh Menon", 900_000_004, 4, "outlier"),
        ],
    }

    first = client.post(
        "/api/v1/devices/usb-import", headers=admin_headers, json=payload
    )
    assert first.status_code == 200, first.text
    first_body = first.json()
    assert first_body["accepted"] == 2
    assert first_body["duplicates"] == 1
    assert first_body["rejected"] == 1
    assert first_body["auditRef"]

    second = client.post(
        "/api/v1/devices/usb-import", headers=admin_headers, json=payload
    )
    assert second.status_code == 200, second.text
    second_body = second.json()
    assert second_body["accepted"] == 0
    assert second_body["duplicates"] == 3
    assert second_body["rejected"] == 1

    with SessionLocal() as session:
        count = session.scalar(
            select(func.count())
            .select_from(AttendanceLog)
            .where(
                AttendanceLog.device_id == "FG-03",
                AttendanceLog.punch_id.ilike("PCH-USB-%"),
            )
        )
        assert count == 2


def test_forgot_and_reset_password(client: TestClient) -> None:
    unknown = client.post(
        "/api/v1/auth/forgot-password",
        json={"identifier": "nobody@nowhere.invalid"},
    )
    assert unknown.status_code == 200
    assert unknown.json()["resetToken"] is None

    forgot = client.post(
        "/api/v1/auth/forgot-password",
        json={"identifier": "admin.backup"},
    )
    assert forgot.status_code == 200, forgot.text
    token = forgot.json()["resetToken"]
    assert token and token.startswith("rst_")

    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": token, "newPassword": "NewBackup@2026"},
    )
    assert reset.status_code == 200, reset.text

    old = client.post(
        "/api/v1/auth/login",
        json={"identifier": "admin.backup", "password": "Demo@12345"},
    )
    assert old.status_code == 401

    fresh = _login(client, "admin.backup", "NewBackup@2026")
    assert fresh["user"]["role"] == "super_admin"


def test_audit_chain_integrity(client: TestClient) -> None:
    # The final login above is a real write; ensure it landed too.
    assert client.post(
        "/api/v1/auth/login",
        json={"identifier": "auditor", "password": "Audit@1234"},
    ).status_code == 200

    with SessionLocal() as session:
        report = verify_audit_chain(session)
        assert report["brokenLinks"] == 0, report
        assert report["total"] > 5128
        assert report["verified"] == report["total"]

        actions = {
            row
            for row in session.scalars(select(AuditLog.action)).all()
        }
        assert {
            "auth.login",
            "attendance.unmapped_map",
            "attendance.flag_resolve",
            "employees.create",
            "employees.update",
            "employees.template_push",
            "devices.ntp_sync",
            "devices.template_push",
            "devices.restart",
            "devices.usb_import",
        } <= actions
        assert any(action.endswith(".denied") for action in actions)
