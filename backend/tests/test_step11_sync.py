"""Step 11B: edge sync idempotency, heartbeat telemetry and payload guards."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select, update

from app.db.models.attendance import AttendanceLog
from app.db.models.device import BiometricDevice
from app.db.session import SessionLocal

_INGEST_URL = "/api/v1/edge/ingest"
_HEARTBEAT_URL = "/api/v1/edge/heartbeat"


@pytest.fixture(autouse=True)
def _restore_seeded_state():
    """Undo ingest/heartbeat mutations so Step 9B keeps the seeded ledger."""
    with SessionLocal() as session:
        devices = [
            dict(row._mapping)
            for row in session.execute(select(BiometricDevice.__table__))
        ]
    yield
    with SessionLocal() as session:
        session.execute(
            delete(AttendanceLog).where(
                AttendanceLog.device_event_id.like("11B-EVT-%")
            )
        )
        for row in devices:
            values = {key: value for key, value in row.items() if key != "id"}
            session.execute(
                update(BiometricDevice)
                .where(BiometricDevice.id == row["id"])
                .values(**values)
            )
        session.commit()


def _punch(**overrides: object) -> dict:
    payload = {
        "deviceEventId": "11B-EVT-0001",
        "employeeCode": "EMP-1042",
        "employeeName": "Priya Nair",
        "punchType": "IN",
        "rawAtUtc": "2026-12-09T09:15:00Z",
        "correctedAtUtc": "2026-12-09T09:15:00Z",
        "sequenceNo": 7001,
    }
    payload.update(overrides)
    return payload


def test_duplicate_batch_is_idempotent(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    body = {"deviceId": "FP-05", "punches": [_punch()]}

    first = client.post(_INGEST_URL, headers=admin_headers, json=body)
    assert first.status_code == 200, first.text
    assert first.json()["accepted"] == 1
    assert first.json()["duplicates"] == 0
    assert first.json()["device"]["lastSyncAtUtc"] is not None

    replay = client.post(_INGEST_URL, headers=admin_headers, json=body)
    assert replay.status_code == 200, replay.text
    assert replay.json()["accepted"] == 0
    assert replay.json()["duplicates"] == 1
    assert replay.json()["auditRef"]


def test_duplicate_in_single_batch_is_skipped(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    body = {
        "deviceId": "FP-06",
        "punches": [
            _punch(deviceEventId="11B-EVT-0002", sequenceNo=7002),
            _punch(deviceEventId="11B-EVT-0002", sequenceNo=7002),
        ],
    }
    response = client.post(_INGEST_URL, headers=admin_headers, json=body)
    assert response.status_code == 200, response.text
    assert response.json()["accepted"] == 1
    assert response.json()["duplicates"] == 1


def test_heartbeat_updates_last_seen_and_clock_offset(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    body = {
        "deviceId": "FG-01",
        "status": "online",
        "queuedPunches": 12,
        "ntpOffsetMs": 1234,
        "rtcDriftPpm": 0.5,
        "firmwareVersion": "11b-test",
    }
    first = client.post(_HEARTBEAT_URL, headers=admin_headers, json=body)
    assert first.status_code == 200, first.text
    device = first.json()["device"]
    assert device["lastHeartbeatAtUtc"] is not None
    assert device["lastNtpSyncAtUtc"] is not None
    assert device["ntpOffsetMs"] == 1234
    assert device["rtcDriftPpm"] == 0.5
    assert device["queuedPunches"] == 12
    assert device["firmwareVersion"] == "11b-test"

    second = client.post(_HEARTBEAT_URL, headers=admin_headers, json=body)
    assert second.status_code == 200, second.text
    assert second.json()["device"]["lastHeartbeatAtUtc"] >= device["lastHeartbeatAtUtc"]


def test_heartbeat_status_change_is_audited_once(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    body = {"deviceId": "FG-03", "status": "online"}

    changed = client.post(_HEARTBEAT_URL, headers=admin_headers, json=body)
    assert changed.status_code == 200, changed.text
    assert changed.json()["device"]["status"] == "online"
    assert changed.json()["auditRef"]

    same = client.post(_HEARTBEAT_URL, headers=admin_headers, json=body)
    assert same.status_code == 200, same.text
    assert same.json()["auditRef"] is None


@pytest.mark.parametrize("path", [_INGEST_URL, _HEARTBEAT_URL])
def test_unknown_device_is_404(
    client: TestClient, admin_headers: dict[str, str], path: str
) -> None:
    body: dict = {"deviceId": "DEV-11B-NOT-FOUND"}
    if path == _INGEST_URL:
        body["punches"] = [_punch()]
    response = client.post(path, headers=admin_headers, json=body)
    assert response.status_code == 404, response.text
    assert response.json()["error"]["code"] == "not_found"


@pytest.mark.parametrize(
    "punches",
    [
        [],
        [_punch(deviceEventId="")],
        [{k: v for k, v in _punch().items() if k != "punchType"}],
        [_punch(punchType="SIDEWAYS")],
        [{k: v for k, v in _punch().items() if k != "rawAtUtc"}],
    ],
)
def test_invalid_ingest_payload_is_422(
    client: TestClient, admin_headers: dict[str, str], punches: list[dict]
) -> None:
    response = client.post(
        _INGEST_URL,
        headers=admin_headers,
        json={"deviceId": "FG-01", "punches": punches},
    )
    assert response.status_code == 422, response.text


def test_invalid_heartbeat_status_is_422(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    response = client.post(
        _HEARTBEAT_URL,
        headers=admin_headers,
        json={"deviceId": "FG-01", "status": "teleporting"},
    )
    assert response.status_code == 422, response.text
