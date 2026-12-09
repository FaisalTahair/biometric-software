"""Isolated Step 9B API test environment.

Environment variables are set before the application package is imported so the
suite runs against a throw-away ``var_data/`` tree and SQLite database rather
than the operator's demo ledger.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest

_TEMP_ROOT = Path(tempfile.mkdtemp(prefix="biometric-step9b-"))
_VAR_DATA = _TEMP_ROOT / "var_data"
_DB_PATH = _VAR_DATA / "db" / "step9b.db"
_DB_PATH.parent.mkdir(parents=True, exist_ok=True)

os.environ["VAR_DATA_DIR"] = str(_VAR_DATA)
os.environ["DATABASE_URL"] = f"sqlite+pysqlite:///{_DB_PATH.as_posix()}"
os.environ["APP_ENV"] = "test"
os.environ["NTP_CHECK_ENABLED"] = "false"
os.environ["PASSWORD_HASH_ITERATIONS"] = "10000"
os.environ["ACCESS_TOKEN_EXPIRE_MINUTES"] = "120"

from fastapi.testclient import TestClient  # noqa: E402

from app.db.session import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.services.seed import seed_demo_data  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        with SessionLocal() as session:
            seed_demo_data(session)
        yield test_client


def login(client: TestClient, identifier: str, password: str) -> dict:
    response = client.post(
        "/api/v1/auth/login",
        json={"identifier": identifier, "password": password},
    )
    assert response.status_code == 200, response.text
    return response.json()


def bearer(payload: dict) -> dict[str, str]:
    return {"Authorization": f"Bearer {payload['token']}"}


@pytest.fixture
def admin_headers(client: TestClient) -> dict[str, str]:
    return bearer(login(client, "admin", "Admin@12345"))


@pytest.fixture
def auditor_headers(client: TestClient) -> dict[str, str]:
    return bearer(login(client, "auditor", "Audit@1234"))


@pytest.fixture
def operator_headers(client: TestClient) -> dict[str, str]:
    return bearer(login(client, "operator", "Oper@1234"))


@pytest.fixture
def hr_headers(client: TestClient) -> dict[str, str]:
    return bearer(login(client, "hr.manager", "Hr@123456"))
