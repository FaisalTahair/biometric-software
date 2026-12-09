# Off-Device LAN Web Console — Backend Foundation

FastAPI + SQLAlchemy 2.0 + Alembic backend for Bid No. `GEM/2026/B/7906140`.
This package contains **Step 9A** (configuration, runtime isolation, the full
database schema for the six console modules, demo seeding and a health endpoint)
and **Step 9B** (bearer-session auth, RBAC enforcement and the Module 1–4 REST
contracts matching `frontend/src/api`). It does not modify `frontend/`; domain
enums mirror the frontend API contracts.

## Requirements

- Python 3.12+ (verified on Python 3.14)
- No external services for local development — SQLite and the local filesystem
  are sufficient.
- PostgreSQL is supported by setting `DATABASE_URL` (and installing
  `pip install -e ".[postgres]"`).

## Setup

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -U pip
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

Copy `../.env.example` to `../.env` only if you need to override a default.
Without a `.env`, the API uses SQLite at `var_data/db/biometric_lan.db`.

## Database lifecycle

Startup runs `alembic upgrade head` and ensures the four system roles; there is no
`create_all` path. Migrations live in `migrations/versions/`.

```powershell
# apply migrations only
.venv\Scripts\python.exe -m alembic upgrade head

# seed the full deterministic demo dataset (wipes demo rows first)
.venv\Scripts\python.exe scripts\seed_demo.py --seed

# wipe demo/business rows, preserving RBAC roles
.venv\Scripts\python.exe scripts\seed_demo.py --reset
```

The seed mirrors the frontend fixtures: 9 console users, 12 terminals, 1,412
employees, biometric templates and per-terminal sync state, a week of punches,
8 exports, 10 ERP/HRMS jobs, scoped tokens/webhooks, 8 update packages with
rollout tasks, 6 backup snapshots, 5 retention policies and a 5,128-entry
hash-chained audit trail.

Demo sign-ins: `admin / Admin@12345`, `hr.manager / Hr@123456`,
`operator / Oper@1234`, `auditor / Audit@1234`.

## Run

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

`GET /api/v1/health` returns `200` while the database and `var_data/` storage are
usable. The payload reports database latency and the applied migration revision,
writability/free space for every runtime directory, system time in UTC and IST,
and a best-effort SNTP offset against `NTP_SERVER`. An unreachable NTP server
marks the payload `degraded` but keeps the HTTP status at `200`; `503` is only
returned when the database or runtime storage is unusable.

## Module 1–4 API

All business endpoints require `Authorization: Bearer <token>` from
`POST /api/v1/auth/login`. The login identifier may be a username, email address
or operator ID. Mutations append an immutable hash-chained audit entry and the
reason-bearing commands require a trimmed `reason`/`audit_reason` of at least 10
characters:

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| Dashboard | `GET /dashboard/summary` — KPI tiles, alerts, recent punches and terminal state |
| Attendance | `GET /attendance/punches` (IST date range, terminal, shift, mode, status, search + paging), `GET /attendance/punches/{id}`, `GET /attendance/unmapped`, `POST /attendance/punches/{id}/map`, `POST /attendance/punches/{id}/flag` |
| Employees | `GET /employees`, `GET /employees/{id}`, `POST /employees`, `PATCH /employees/{id}`, `POST /employees/{id}/push-templates` |
| Devices | `GET /devices`, `GET /devices/{id}`, `POST /devices/{id}/sync-ntp`, `POST /devices/{id}/push-config`, `POST /devices/{id}/restart`, `POST /devices/usb-import` |

RBAC is enforced with the four bid roles (`super_admin`,
`hr_attendance_manager`, `device_operator`, `auditor`). Denied attempts are
recorded as `*.denied` audit events before the `403` response. USB imports are
idempotent on `(device_id, sequence_no)`, and offline terminal commands are
queued by incrementing `pending_commands` instead of being rejected.

### Tests

The acceptance suite runs against a throw-away SQLite database and `var_data/`
tree, so it never touches the operator's demo ledger:

```powershell
.venv\Scripts\python.exe -m pytest tests -q
```

It covers login/logout/reset, RBAC `403`s, pagination and filters, unmapped
mapping/flagging, employee creation and template push, device commands, USB
replay deduplication and full audit-chain verification.

## Runtime isolation

Everything mutable is resolved under `var_data/` (override with
`VAR_DATA_DIR`). The tree is created on every startup:

```
var_data/
  db/                 SQLite database (default)
  photos/punch/       punch photos
  exports/artifacts/  generated exports
  updates/packages/   staged update packages
  backups/snapshots/  encrypted backup snapshots
  keys/               local signing secret (mode 0600 where supported)
  logs/app/           application logs
```

## Schema map

| Module | Tables |
| --- | --- |
| Console users & RBAC | `roles`, `console_users`, `user_sessions`, `password_reset_tokens` |
| Employees | `employees`, `biometric_templates`, `employee_terminal_sync` |
| Terminals | `biometric_devices` |
| Attendance | `attendance_logs` — unique `(device_id, sequence_no)` idempotency, raw + NTP timestamps, unmapped/flagged/verified states, resolution notes |
| Exports & integrations | `export_jobs`, `erp_sync_jobs`, `api_tokens`, `webhook_endpoints` |
| Governance | `audit_logs` (append-only, hash-chained), `update_packages`, `update_rollout_tasks`, `backup_snapshots`, `retention_policies` |

## Layout

```
app/core/       settings, enums, RBAC, security, exceptions
app/db/         declarative base, session factory, migrations bootstrap
app/db/models/  one module per domain area
app/services/   seed data, audit chain, API serializers, health probes
app/api/        deps, v1 router, auth/dashboard/attendance/employees/devices
migrations/     Alembic environment and initial schema
scripts/        standalone demo seed/reset utility
tests/          Step 9B acceptance suite (isolated database)
```
