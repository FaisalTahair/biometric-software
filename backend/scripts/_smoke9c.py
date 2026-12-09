from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

from app.main import app

with TestClient(app) as client:
    login = client.post("/api/v1/auth/login", json={"identifier": "admin", "password": "Admin@12345"})
    print("login", login.status_code)
    token = login.json()["token"]
    h = {"Authorization": f"Bearer {token}"}

    r = client.get("/api/v1/exports", headers=h)
    print("exports dataset", r.status_code, list(r.json().keys()) if r.status_code == 200 else r.text[:300])
    if r.status_code == 200:
        d = r.json()
        print("  history", len(d["history"]), "jobs", len(d["jobs"]), "tokens", len(d["tokens"]), "webhooks", len(d["webhooks"]))

    r = client.get("/api/v1/admin", headers=h)
    print("admin dataset", r.status_code, list(r.json().keys()) if r.status_code == 200 else r.text[:300])
    if r.status_code == 200:
        d = r.json()
        print("  users", len(d["users"]), "audit", len(d["auditLogs"]), "compliance", len(d["complianceExports"]), "releases", len(d["releases"]), "backups", len(d["backups"]))

    r = client.post(
        "/api/v1/exports/generate",
        headers=h,
        json={
            "presetId": "attendance_register",
            "format": "csv",
            "fromDate": "2026-12-01",
            "toDate": "2026-12-07",
            "reason": "Smoke test export generation for verification.",
        },
    )
    print("generate", r.status_code, (r.json().get("artifact", {}).get("id") if r.status_code == 200 else r.text[:400]))
    if r.status_code == 200:
        art = r.json()["artifact"]
        dl = client.get(art["downloadPath"], headers=h)
        print("download", dl.status_code, dl.headers.get("content-type"), len(dl.content))

    r = client.get("/api/v1/exports/artifacts?page=1&pageSize=5", headers=h)
    print("artifacts", r.status_code, r.json().get("total") if r.status_code == 200 else r.text[:200])

    r = client.post(
        "/api/v1/exports/erp-queue/SYN-20261207-012/retry",
        headers=h,
        json={"reason": "Retrying after gateway timeout smoke test."},
    )
    print("retry", r.status_code, r.json().get("job", {}).get("state") if r.status_code == 200 else r.text[:300])

    r = client.post(
        "/api/v1/exports/connectors/tokens",
        headers=h,
        json={"label": "Smoke token", "scopes": ["attendance:read"], "reason": "Smoke token creation test."},
    )
    print("token", r.status_code, (r.json().get("record", {}).get("id") if r.status_code == 200 else r.text[:300]))

    r = client.get("/api/v1/admin/audit-logs?page=1&pageSize=3", headers=h)
    print("audit", r.status_code, r.json().get("total") if r.status_code == 200 else r.text[:200])

    r = client.post(
        "/api/v1/admin/backups/snapshot",
        headers=h,
        json={"reason": "Smoke backup snapshot test."},
    )
    print("backup", r.status_code, (r.json().get("record", {}).get("id") if r.status_code == 200 else r.text[:300]))

    r = client.post(
        "/api/v1/admin/updates/PKG-20261206-01/rollout",
        headers=h,
        json={"action": "stage", "reason": "Smoke release staging test."},
    )
    print("rollout", r.status_code, (r.json().get("record", {}).get("state") if r.status_code == 200 else r.text[:300]))

    r = client.get("/api/v1/admin/retention", headers=h)
    print("retention", r.status_code, r.json().get("total") if r.status_code == 200 else r.text[:200])

    r = client.get("/api/v1/admin/audit-logs/export?format=json&module=all&reason=Smoke compliance export test.", headers=h)
    print("compliance export", r.status_code, (r.json().get("record", {}).get("id") if r.status_code == 200 else r.text[:400]))
    if r.status_code == 200:
        dp = r.json()["record"]["downloadPath"]
        dl = client.get(dp, headers=h)
        print("compliance download", dl.status_code, dl.headers.get("content-type"), len(dl.content))
