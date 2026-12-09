"""Deterministic demo data and safe demo reset.

The seed mirrors ``frontend/src/api/*`` in shape and scale: 9 console users, 12
terminals, a 1,412-employee roster, template sync state, a week of punches,
export history, ERP/HRMS queue entries, scoped tokens/webhooks, releases,
backups, retention policy and a chained audit trail.
"""

from __future__ import annotations

import hashlib
import random
from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.enums import (
    AttendanceMethod,
    AttendanceSource,
    AttendanceStatus,
    BackupKind,
    BiometricMode,
    DeviceStatus,
    EmployeeStatus,
    EnrollmentMode,
    ErpSyncStatus,
    ExportFormat,
    ExportStatus,
    ExportTimeMode,
    ExportTimeZone,
    PunchDirection,
    ReleaseComponent,
    RestoreStatus,
    RoleSlug,
    RolloutState,
    RolloutTaskState,
    ShiftCode,
    SignatureStatus,
    SyncJobState,
    SyncTarget,
    TemplateKind,
    TemplateStatus,
    TokenStatus,
    UnmappedResolutionAction,
    UserStatus,
    WebhookStatus,
)
from app.core.rbac import ROLE_DEFINITIONS
from app.core.security import hash_password, hash_token
from app.db.base import new_id
from app.db.init import ensure_reference_roles
from app.db.models import (
    ApiToken,
    AttendanceLog,
    AuditLog,
    BackupSnapshot,
    BiometricDevice,
    BiometricTemplate,
    ComplianceExport,
    ConsoleUser,
    Employee,
    EmployeeTerminalSync,
    ErpSyncJob,
    ExportJob,
    PasswordResetToken,
    RetentionPolicy,
    UpdatePackage,
    UpdateRolloutTask,
    UserSession,
    WebhookEndpoint,
)

# ---------------------------------------------------------------------------
# Constants / time helpers
# ---------------------------------------------------------------------------

DEMO_NOW = datetime(2026, 12, 7, 9, 45, tzinfo=timezone.utc)
IST = timezone(timedelta(hours=5, minutes=30))
DEMO_PASSWORD = "Demo@12345"
TEMPLATE_CAPACITY = 5000
FACE_ROSTER_TEMPLATES = 1379
FINGERPRINT_ROSTER_TEMPLATES = 1192
TOTAL_EMPLOYEES = 1412

DEPARTMENTS = (
    "Production",
    "Quality Assurance",
    "Stores",
    "Maintenance",
    "Human Resources",
    "Security",
    "Finance",
    "IT & Systems",
    "Logistics",
    "Administration",
)

DESIGNATIONS = {
    "Production": ("Line Operator", "Shift Supervisor", "Production Engineer"),
    "Quality Assurance": ("QA Inspector", "QA Engineer", "Quality Supervisor"),
    "Stores": ("Store Keeper", "Inventory Clerk", "Stores Supervisor"),
    "Maintenance": ("Maintenance Technician", "Electrician", "Mechanical Engineer"),
    "Human Resources": ("HR Executive", "Payroll Officer", "HR Manager"),
    "Security": ("Security Guard", "Security Supervisor", "Gate Marshal"),
    "Finance": ("Accounts Executive", "Accountant", "Finance Manager"),
    "IT & Systems": ("IT Support Engineer", "Network Engineer", "Systems Administrator"),
    "Logistics": ("Dispatch Clerk", "Logistics Coordinator", "Warehouse Supervisor"),
    "Administration": ("Admin Executive", "Front Desk Officer", "Facility Coordinator"),
}

FIRST_NAMES = (
    "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Reyansh", "Muhammad", "Sai",
    "Arnav", "Ayaan", "Krishna", "Ishaan", "Shaurya", "Atharv", "Advik", "Pranav",
    "Dhruv", "Kabir", "Ritvik", "Anirudh", "Aarush", "Dev", "Rudra", "Yash",
    "Rohan", "Karan", "Siddharth", "Aman", "Naveen", "Manoj", "Sanjay", "Ajay",
    "Vijay", "Ravi", "Sunil", "Anil", "Rajesh", "Suresh", "Prakash", "Vinod",
    "Pooja", "Anjali", "Neha", "Priya", "Kavita", "Sneha", "Divya", "Aisha",
    "Ritu", "Meera", "Tanvi", "Riya", "Shreya", "Nisha", "Anita", "Swati", "Deepa",
)

LAST_NAMES = (
    "Sharma", "Verma", "Patel", "Nair", "Menon", "Iyer", "Rao", "Kumar", "Singh",
    "Gupta", "Joshi", "Deshmukh", "Sheikh", "Kulkarni", "Agarwal", "Chawla",
    "Yadav", "Qureshi", "Pillai", "Krishnan", "Khan", "Bose", "Das", "Roy",
    "Mehra", "Bhalla", "Kapoor", "Malhotra", "Sethi", "Banerjee", "Ghosh",
    "Reddy", "Naidu", "Chowdhury", "Dutta", "Saxena", "Trivedi", "Bhatt",
    "Shetty", "Hegde",
)


def _dt(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _minutes_before(value: datetime, minutes: float) -> datetime:
    return value - timedelta(minutes=minutes)


def _days_before(value: datetime, days: float) -> datetime:
    return value - timedelta(days=days)


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


# ---------------------------------------------------------------------------
# Reference data
# ---------------------------------------------------------------------------

USER_SEEDS: tuple[dict[str, Any], ...] = (
    {
        "id": "usr-super-admin", "username": "admin", "password": "Admin@12345",
        "display_name": "A. Sharma", "email": "admin@biometric.lan",
        "operator_id": "OP-1001", "role": RoleSlug.SUPER_ADMIN, "status": UserStatus.ACTIVE,
        "mfa": True, "created": "2025-03-18T04:20:00Z", "last_login": 18,
        "role_assigned": "2025-03-18T04:20:00Z", "password_changed": "2026-11-02T06:10:00Z",
        "note": "Primary console owner; holds break-glass recovery key.",
    },
    {
        "id": "usr-super-backup", "username": "admin.backup", "password": DEMO_PASSWORD,
        "display_name": "N. Rao", "email": "n.rao@biometric.lan",
        "operator_id": "OP-1002", "role": RoleSlug.SUPER_ADMIN, "status": UserStatus.ACTIVE,
        "mfa": True, "created": "2025-03-18T05:05:00Z", "last_login": 2880,
        "role_assigned": "2025-03-18T05:05:00Z", "password_changed": "2026-09-21T11:30:00Z",
        "note": "Secondary administrator for change windows.",
    },
    {
        "id": "usr-hr-manager", "username": "hr.manager", "password": "Hr@123456",
        "display_name": "P. Nair", "email": "hr@biometric.lan",
        "operator_id": "OP-1042", "role": RoleSlug.HR_ATTENDANCE_MANAGER,
        "status": UserStatus.ACTIVE, "mfa": True, "created": "2025-04-02T06:40:00Z",
        "last_login": 52, "role_assigned": "2025-04-02T06:40:00Z",
        "password_changed": "2026-10-12T08:15:00Z",
        "note": "Owns payroll cutoff approvals and attendance corrections.",
    },
    {
        "id": "usr-hr-payroll", "username": "hr.payroll", "password": DEMO_PASSWORD,
        "display_name": "S. Venkatesh", "email": "s.venkatesh@biometric.lan",
        "operator_id": "OP-1068", "role": RoleSlug.HR_ATTENDANCE_MANAGER,
        "status": UserStatus.ACTIVE, "mfa": False, "created": "2025-06-11T09:10:00Z",
        "last_login": 1440, "role_assigned": "2025-06-11T09:10:00Z",
        "password_changed": "2026-08-30T05:45:00Z",
        "note": "Payroll liaison; MFA enrolment pending this quarter.",
    },
    {
        "id": "usr-device-operator", "username": "operator", "password": "Oper@1234",
        "display_name": "R. Kumar", "email": "ops@biometric.lan",
        "operator_id": "OP-2015", "role": RoleSlug.DEVICE_OPERATOR,
        "status": UserStatus.ACTIVE, "mfa": True, "created": "2025-04-14T03:30:00Z",
        "last_login": 7, "role_assigned": "2025-04-14T03:30:00Z",
        "password_changed": "2026-07-19T10:05:00Z",
        "note": "Day-shift fleet owner for gates and production lines.",
    },
    {
        "id": "usr-ops-night", "username": "ops.night", "password": DEMO_PASSWORD,
        "display_name": "K. Das", "email": "k.das@biometric.lan",
        "operator_id": "OP-2033", "role": RoleSlug.DEVICE_OPERATOR,
        "status": UserStatus.ACTIVE, "mfa": True, "created": "2025-09-02T12:20:00Z",
        "last_login": 190, "role_assigned": "2025-09-02T12:20:00Z",
        "password_changed": "2026-11-18T15:40:00Z",
        "note": "Night-shift terminal checks and USB ingest.",
    },
    {
        "id": "usr-ops-trainee", "username": "ops.trainee", "password": DEMO_PASSWORD,
        "display_name": "T. Joseph", "email": "t.joseph@biometric.lan",
        "operator_id": "OP-2077", "role": RoleSlug.DEVICE_OPERATOR,
        "status": UserStatus.DISABLED, "mfa": False, "created": "2026-08-01T06:00:00Z",
        "last_login": 26 * 1440, "role_assigned": "2026-08-01T06:00:00Z",
        "password_changed": "2026-08-01T06:00:00Z",
        "note": "Disabled after the training rotation ended.",
    },
    {
        "id": "usr-auditor", "username": "auditor", "password": "Audit@1234",
        "display_name": "M. Iyer", "email": "audit@biometric.lan",
        "operator_id": "OP-3007", "role": RoleSlug.AUDITOR, "status": UserStatus.ACTIVE,
        "mfa": True, "created": "2025-05-20T07:45:00Z", "last_login": 1440,
        "role_assigned": "2025-05-20T07:45:00Z", "password_changed": "2026-06-05T09:20:00Z",
        "note": "Internal audit and statutory compliance evidence owner.",
    },
    {
        "id": "usr-auditor-ext", "username": "auditor.ext", "password": DEMO_PASSWORD,
        "display_name": "L. Fernandes", "email": "l.fernandes@audit-partner.in",
        "operator_id": "OP-3012", "role": RoleSlug.AUDITOR, "status": UserStatus.DISABLED,
        "mfa": True, "created": "2026-02-10T08:30:00Z", "last_login": 74 * 1440,
        "role_assigned": "2026-02-10T08:30:00Z", "password_changed": "2026-02-10T08:30:00Z",
        "site": "External · VPN",
        "note": "External auditor; access closed after the FY26 audit.",
    },
)

TERMINALS: tuple[dict[str, Any], ...] = (
    {"id": "FG-01", "name": "Main Gate Face", "location": "Gate 1 · HQ Campus", "mode": BiometricMode.FACE, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:41Z", "offset": 6},
    {"id": "FG-02", "name": "Reception Face", "location": "Block A · Lobby", "mode": BiometricMode.FACE, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:38Z", "offset": -4},
    {"id": "FG-03", "name": "HR Block Face", "location": "Block C · HR", "mode": BiometricMode.FACE, "status": DeviceStatus.OFFLINE, "heartbeat": "2026-12-07T09:17:12Z", "offset": 11},
    {"id": "FG-04", "name": "Exit Gate Face", "location": "Gate 1 · Exit", "mode": BiometricMode.FACE, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:33Z", "offset": 3},
    {"id": "FG-05", "name": "Visitor Gate Face", "location": "Gate 2 · Visitors", "mode": BiometricMode.FACE, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:29Z", "offset": 8},
    {"id": "FG-06", "name": "Cafeteria Face", "location": "Block B · Cafeteria", "mode": BiometricMode.FACE, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:31Z", "offset": 5},
    {"id": "FP-01", "name": "Line A Fingerprint", "location": "Production · Line A", "mode": BiometricMode.FINGERPRINT, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:44Z", "offset": 9},
    {"id": "FP-02", "name": "Line B Fingerprint", "location": "Production · Line B", "mode": BiometricMode.FINGERPRINT, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:36Z", "offset": 2140},
    {"id": "FP-03", "name": "Stores Fingerprint", "location": "Stores · Gate 2", "mode": BiometricMode.FINGERPRINT, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:40Z", "offset": -18},
    {"id": "FP-04", "name": "Workshop Fingerprint", "location": "Workshop · Bay 3", "mode": BiometricMode.FINGERPRINT, "status": DeviceStatus.OFFLINE, "heartbeat": "2026-12-07T08:53:18Z", "offset": 4},
    {"id": "FP-05", "name": "QA Lab Fingerprint", "location": "Block D · QA Lab", "mode": BiometricMode.FINGERPRINT, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:27Z", "offset": 2},
    {"id": "FP-06", "name": "Security Desk Fingerprint", "location": "Gate 1 · Security", "mode": BiometricMode.FINGERPRINT, "status": DeviceStatus.ONLINE, "heartbeat": "2026-12-07T09:35:35Z", "offset": 7},
)

DEVICE_SEEDS: tuple[dict[str, Any], ...] = (
    {"id": "FG-01", "zone": "Gate 1", "model": "VisionFace V5", "serial": "VF5-24-1101", "ip": "10.20.4.101", "mac": "3C:A1:8F:04:61:01", "fw": "3.8.2", "app": "2.4.1", "deficit": 0, "attendance": 6482, "audit": 412, "uptime": 1_084_320, "queued": 0, "drift": 18, "ntp_lag": 12, "push_lag": 6},
    {"id": "FG-02", "zone": "Block A", "model": "VisionFace V5", "serial": "VF5-24-1102", "ip": "10.20.4.102", "mac": "3C:A1:8F:04:61:02", "fw": "3.8.2", "app": "2.4.1", "deficit": 13, "attendance": 5214, "audit": 388, "uptime": 902_400, "queued": 0, "drift": 22, "ntp_lag": 24, "push_lag": 9},
    {"id": "FG-03", "zone": "Block C", "model": "VisionFace V4", "serial": "VF4-23-0871", "ip": "10.20.4.103", "mac": "3C:A1:8F:04:61:03", "fw": "3.7.9", "app": "2.3.4", "deficit": 0, "attendance": 4860, "audit": 356, "uptime": 1_042_240, "queued": 42, "drift": 34, "ntp_lag": 2880, "push_lag": 31},
    {"id": "FG-04", "zone": "Gate 1", "model": "VisionFace V5", "serial": "VF5-24-1104", "ip": "10.20.4.104", "mac": "3C:A1:8F:04:61:04", "fw": "3.8.2", "app": "2.4.1", "deficit": 0, "attendance": 7102, "audit": 421, "uptime": 1_240_560, "queued": 0, "drift": 16, "ntp_lag": 9, "push_lag": 5},
    {"id": "FG-05", "zone": "Gate 2", "model": "VisionFace V5", "serial": "VF5-24-1105", "ip": "10.20.4.105", "mac": "3C:A1:8F:04:61:05", "fw": "3.8.2", "app": "2.4.1", "deficit": 0, "attendance": 2318, "audit": 214, "uptime": 604_800, "queued": 0, "drift": 20, "ntp_lag": 18, "push_lag": 12},
    {"id": "FG-06", "zone": "Block B", "model": "VisionFace V5", "serial": "VF5-24-1106", "ip": "10.20.4.106", "mac": "3C:A1:8F:04:61:06", "fw": "3.8.2", "app": "2.4.1", "deficit": 0, "attendance": 8904, "audit": 468, "uptime": 1_512_000, "queued": 0, "drift": 15, "ntp_lag": 7, "push_lag": 4},
    {"id": "FP-01", "zone": "Production", "model": "BioPrint T3", "serial": "BT3-24-2101", "ip": "10.20.4.107", "mac": "3C:A1:8F:04:72:01", "fw": "2.9.4", "app": "2.4.1", "deficit": 0, "attendance": 9842, "audit": 492, "uptime": 1_335_360, "queued": 0, "drift": 26, "ntp_lag": 11, "push_lag": 7},
    {"id": "FP-02", "zone": "Production", "model": "BioPrint T3", "serial": "BT3-24-2102", "ip": "10.20.4.108", "mac": "3C:A1:8F:04:72:02", "fw": "2.9.4", "app": "2.4.1", "deficit": 0, "attendance": 6731, "audit": 402, "uptime": 998_400, "queued": 0, "drift": 84, "ntp_lag": 3240, "push_lag": 22, "degraded": True},
    {"id": "FP-03", "zone": "Stores", "model": "BioPrint T3", "serial": "BT3-24-2103", "ip": "10.20.4.109", "mac": "3C:A1:8F:04:72:03", "fw": "2.9.4", "app": "2.4.1", "deficit": 24, "attendance": 5902, "audit": 366, "uptime": 1_101_600, "queued": 0, "drift": 29, "ntp_lag": 16, "push_lag": 10},
    {"id": "FP-04", "zone": "Workshop", "model": "BioPrint T2", "serial": "BT2-23-0977", "ip": "10.20.4.110", "mac": "3C:A1:8F:04:72:04", "fw": "2.8.9", "app": "2.3.4", "deficit": 88, "attendance": 3411, "audit": 298, "uptime": 864_000, "queued": 18, "drift": 41, "ntp_lag": 10_080, "push_lag": 52},
    {"id": "FP-05", "zone": "Block D", "model": "BioPrint T3", "serial": "BT3-24-2105", "ip": "10.20.4.111", "mac": "3C:A1:8F:04:72:05", "fw": "2.9.4", "app": "2.4.1", "deficit": 0, "attendance": 1963, "audit": 187, "uptime": 501_120, "queued": 0, "drift": 17, "ntp_lag": 22, "push_lag": 14},
    {"id": "FP-06", "zone": "Gate 1", "model": "BioPrint T3", "serial": "BT3-24-2106", "ip": "10.20.4.112", "mac": "3C:A1:8F:04:72:06", "fw": "2.9.4", "app": "2.4.1", "deficit": 0, "attendance": 4287, "audit": 341, "uptime": 1_187_040, "queued": 0, "drift": 19, "ntp_lag": 8, "push_lag": 6},
)

ATTENDANCE_EMPLOYEES: tuple[dict[str, Any], ...] = (
    {"id": "emp-1042", "code": "EMP-1042", "name": "Priya Nair", "department": "Production"},
    {"id": "emp-1088", "code": "EMP-1088", "name": "Rakesh Kumar", "department": "Production"},
    {"id": "emp-1120", "code": "EMP-1120", "name": "Ananya Deshmukh", "department": "Quality Assurance"},
    {"id": "emp-1156", "code": "EMP-1156", "name": "Suresh Menon", "department": "Stores"},
    {"id": "emp-1203", "code": "EMP-1203", "name": "Farhan Sheikh", "department": "Maintenance"},
    {"id": "emp-1219", "code": "EMP-1219", "name": "Kavita Joshi", "department": "Human Resources"},
    {"id": "emp-1244", "code": "EMP-1244", "name": "Vikram Rao", "department": "Security"},
    {"id": "emp-1277", "code": "EMP-1277", "name": "Neha Verma", "department": "Production"},
    {"id": "emp-1301", "code": "EMP-1301", "name": "Arjun Pillai", "department": "Production"},
    {"id": "emp-1330", "code": "EMP-1330", "name": "Meera Krishnan", "department": "Quality Assurance"},
    {"id": "emp-1355", "code": "EMP-1355", "name": "Sandeep Yadav", "department": "Stores"},
    {"id": "emp-1362", "code": "EMP-1362", "name": "Ritu Agarwal", "department": "Production"},
    {"id": "emp-1388", "code": "EMP-1388", "name": "Imran Qureshi", "department": "Maintenance"},
    {"id": "emp-1401", "code": "EMP-1401", "name": "Deepak Chawla", "department": "Production"},
    {"id": "emp-1407", "code": "EMP-1407", "name": "Sneha Kulkarni", "department": "Quality Assurance"},
    {"id": "emp-1412", "code": "EMP-1412", "name": "Harish Patel", "department": "Stores"},
    {"id": "emp-1420", "code": "EMP-1420", "name": "Aisha Khan", "department": "Human Resources"},
    {"id": "emp-1425", "code": "EMP-1425", "name": "Nikhil Jain", "department": "Maintenance"},
    {"id": "emp-1433", "code": "EMP-1433", "name": "Divya Iyer", "department": "Production"},
    {"id": "emp-1440", "code": "EMP-1440", "name": "Rahul Bose", "department": "Security"},
)

AUDIT_ACTIONS: tuple[tuple[str, str, str, bool], ...] = (
    ("auth.login", "Successful sign-in", "auth", False),
    ("auth.failed_login", "Rejected sign-in attempt", "auth", False),
    ("auth.password_change", "Password changed", "auth", True),
    ("users.create", "Console user created", "users", True),
    ("users.update", "Console user profile updated", "users", True),
    ("users.role_change", "Role assignment changed", "roles", True),
    ("attendance.correct", "Punch corrected", "attendance", True),
    ("attendance.approve", "Punch approved", "attendance", False),
    ("attendance.flag_resolve", "Flag resolved", "attendance", True),
    ("attendance.unmapped_map", "Unmapped punch linked", "attendance", True),
    ("employees.enroll", "Biometric enrolment", "employees", True),
    ("devices.ntp_sync", "NTP resynchronisation", "devices", False),
    ("devices.template_push", "Template push", "devices", False),
    ("devices.restart", "Terminal restart", "devices", False),
    ("exports.generate", "Export generated", "exports", False),
    ("exports.download", "Signed export downloaded", "exports", False),
    ("integrations.token_revoke", "API token revoked", "integrations", True),
    ("integrations.webhook_update", "Webhook endpoint changed", "integrations", True),
    ("updates.stage", "Release staged", "updates", True),
    ("updates.install", "Release installed", "updates", True),
    ("updates.rollback", "Release rolled back", "updates", True),
    ("backups.create", "Backup snapshot created", "backups", True),
    ("backups.restore_check", "Restore check run", "backups", True),
    ("audit.export", "Compliance export generated", "system", True),
    ("system.retention", "Retention policy reviewed", "system", True),
)

REASONS = (
    "Quarterly access review — role aligned to least-privilege policy.",
    "Payroll cutoff correction approved by the HR manager.",
    "Clock drift exceeded the 500 ms tolerance; NTP resync required.",
    "Compliance evidence request from internal audit.",
    "Vendor package verified against the published SHA-256 manifest.",
    "Pre-update safety snapshot before the console rollout.",
    "Supervisor requested re-verification after a rule-engine flag.",
    "Employee separation received; access must be revoked today.",
    "Routine maintenance window approved by the site administrator.",
    "Statutory inspection sample required a signed audit extract.",
)


# ---------------------------------------------------------------------------
# Reset
# ---------------------------------------------------------------------------

def wipe_demo_data(session: Session) -> dict[str, int]:
    """Delete every demo/test row in FK-safe order, preserving RBAC roles."""

    ordered_models = (
        PasswordResetToken,
        UserSession,
        AttendanceLog,
        EmployeeTerminalSync,
        BiometricTemplate,
        Employee,
        BiometricDevice,
        ExportJob,
        ComplianceExport,
        ErpSyncJob,
        ApiToken,
        WebhookEndpoint,
        UpdateRolloutTask,
        UpdatePackage,
        BackupSnapshot,
        RetentionPolicy,
        AuditLog,
        ConsoleUser,
    )
    counts: dict[str, int] = {}
    for model in ordered_models:
        result = session.execute(delete(model))
        counts[model.__tablename__] = int(result.rowcount or 0)
    session.commit()
    return counts


# ---------------------------------------------------------------------------
# Seed: users
# ---------------------------------------------------------------------------

def _seed_users(session: Session) -> tuple[int, int]:
    now = DEMO_NOW
    role_ids = {definition.slug.value for definition in ROLE_DEFINITIONS}
    rows: list[dict[str, Any]] = []
    for seed in USER_SEEDS:
        role_id = seed["role"].value if isinstance(seed["role"], RoleSlug) else str(seed["role"])
        if role_id not in role_ids:
            raise RuntimeError(f"Unknown role {role_id!r} in demo seed")
        created = _dt(seed["created"])
        rows.append(
            {
                "id": seed["id"],
                "username": seed["username"],
                "display_name": seed["display_name"],
                "email": seed["email"],
                "operator_id": seed["operator_id"],
                "password_hash": hash_password(seed["password"]),
                "role_id": role_id,
                "status": seed["status"].value,
                "mfa_enabled": seed["mfa"],
                "site": seed.get("site", "HQ Campus"),
                "note": seed["note"],
                "last_login_at": _minutes_before(now, seed["last_login"]),
                "role_assigned_at": _dt(seed["role_assigned"]),
                "password_changed_at": _dt(seed["password_changed"]),
                "disabled_at": None if seed["status"] == UserStatus.ACTIVE else _minutes_before(now, 30),
                "created_at": created,
                "updated_at": created,
            }
        )
    session.bulk_insert_mappings(ConsoleUser, rows)
    session.flush()

    # One live admin session and one consumed password reset demonstrate the
    # session/token tables without exposing a usable production credential.
    session.add(
        UserSession(
            id="sess-demo-admin",
            user_id="usr-super-admin",
            token_hash=hash_token("demo-session-admin"),
            issued_at=_minutes_before(now, 18),
            expires_at=now + timedelta(hours=8),
            last_seen_at=_minutes_before(now, 2),
            source_ip="10.20.4.20",
            user_agent="Demo LAN console",
        )
    )
    session.add(
        PasswordResetToken(
            id="prt-demo-hr",
            user_id="usr-hr-manager",
            token_hash=hash_token("demo-reset-hr"),
            created_at=_days_before(now, 3),
            expires_at=_days_before(now, 2),
            used_at=_days_before(now, 3) + timedelta(minutes=9),
            requested_ip="10.20.4.22",
        )
    )
    session.commit()
    return len(rows), 2


# ---------------------------------------------------------------------------
# Seed: devices
# ---------------------------------------------------------------------------

def _seed_devices(session: Session) -> int:
    terminals_by_id = {terminal["id"]: terminal for terminal in TERMINALS}
    rows: list[dict[str, Any]] = []
    for index, seed in enumerate(DEVICE_SEEDS):
        terminal = terminals_by_id[seed["id"]]
        mode = terminal["mode"]
        target = FACE_ROSTER_TEMPLATES if mode == BiometricMode.FACE else FINGERPRINT_ROSTER_TEMPLATES
        templates_mode = max(0, target - seed["deficit"])
        status = (
            DeviceStatus.OFFLINE
            if terminal["status"] == DeviceStatus.OFFLINE
            else DeviceStatus.DEGRADED
            if seed.get("degraded")
            else DeviceStatus.ONLINE
        )
        heartbeat = _dt(terminal["heartbeat"])
        created = _days_before(heartbeat, 120)
        rows.append(
            {
                "id": seed["id"],
                "name": terminal["name"],
                "mode": mode.value,
                "zone": seed["zone"],
                "location": terminal["location"],
                "model": seed["model"],
                "serial": seed["serial"],
                "ip_address": seed["ip"],
                "mac_address": seed["mac"],
                "status": status.value,
                "last_heartbeat_at": heartbeat,
                "last_sync_at": heartbeat,
                "last_template_push_at": _minutes_before(heartbeat, seed["push_lag"] * 60),
                "last_ntp_sync_at": _minutes_before(heartbeat, seed["ntp_lag"]),
                "last_restart_at": None,
                "last_usb_import_at": None,
                "uptime_seconds": seed["uptime"],
                "queued_punches": seed["queued"],
                "firmware_version": seed["fw"],
                "app_version": seed["app"],
                "raw_clock_offset_ms": terminal["offset"] + seed["drift"],
                "ntp_offset_ms": terminal["offset"],
                "rtc_drift_ppm": seed["drift"],
                "ntp_server": "10.20.4.1",
                "template_capacity_face": TEMPLATE_CAPACITY,
                "template_capacity_fingerprint": TEMPLATE_CAPACITY,
                "templates_face": templates_mode if mode == BiometricMode.FACE else 0,
                "templates_fingerprint": templates_mode if mode == BiometricMode.FINGERPRINT else 0,
                "template_target_face": target if mode == BiometricMode.FACE else 0,
                "template_target_fingerprint": target if mode == BiometricMode.FINGERPRINT else 0,
                "attendance_log_capacity": 150_000,
                "attendance_log_count": seed["attendance"],
                "audit_log_capacity": 5000,
                "audit_log_count": seed["audit"],
                "pending_commands": 0,
                "audit_ref": f"AUD-20261207-D{index + 1:03d}",
                "notes": None,
                "created_at": created,
                "updated_at": heartbeat,
            }
        )
    session.bulk_insert_mappings(BiometricDevice, rows)
    session.commit()
    return len(rows)


# ---------------------------------------------------------------------------
# Seed: employees + templates + terminal sync
# ---------------------------------------------------------------------------

def _email_for(name: str) -> str:
    return f"{name.lower().replace(' ', '.')}@meridian.example"


def _phone_for(seed: int) -> str:
    digits = str(10_000_000 + ((seed * 7_919) % 89_999_999)).zfill(8)
    return f"+91 98{digits[:8]}"


def _joined_on(seed: int) -> date:
    year = 2017 + (seed % 9)
    month = 1 + ((seed * 5) % 12)
    day = 1 + ((seed * 11) % 27)
    return date(year, month, day)


def _roll_intent(rng: random.Random, probability: float) -> TemplateStatus:
    if rng.random() > probability:
        return TemplateStatus.NOT_ENROLLED
    roll = rng.random()
    return TemplateStatus.SYNCED if roll < 0.9 else TemplateStatus.PENDING_PUSH if roll < 0.96 else TemplateStatus.FAILED


def _build_employee_seeds() -> list[dict[str, Any]]:
    seeds: list[dict[str, Any]] = []
    shifts = (ShiftCode.A, ShiftCode.B, ShiftCode.C)

    for index, employee in enumerate(ATTENDANCE_EMPLOYEES):
        dept = employee["department"]
        designations = DESIGNATIONS.get(dept, ("Staff Member",))
        seeds.append(
            {
                "index": index,
                "id": employee["id"],
                "code": employee["code"],
                "name": employee["name"],
                "department": dept,
                "designation": designations[index % len(designations)],
                "shift": shifts[index % 3],
                "status": EmployeeStatus.ACTIVE,
                "email": _email_for(employee["name"]),
                "phone": _phone_for(0x1000 + index),
                "joined_on": _joined_on(0x1000 + index),
                "seed": 0xE001 + index * 131,
                "face_intent": TemplateStatus.PENDING_PUSH if index % 11 == 5 else TemplateStatus.SYNCED,
                "finger_intent": TemplateStatus.FAILED if index % 13 == 7 else TemplateStatus.PENDING_PUSH if index % 17 == 9 else TemplateStatus.SYNCED,
            }
        )

    used = {seed["name"] for seed in seeds}
    pool = len(FIRST_NAMES) * len(LAST_NAMES)
    cursor = 0
    generated = 0
    needed = TOTAL_EMPLOYEES - len(seeds)
    while generated < needed and cursor <= pool * 2:
        position = (cursor * 37) % pool
        first = FIRST_NAMES[position % len(FIRST_NAMES)]
        last = LAST_NAMES[position // len(FIRST_NAMES)]
        name = f"{first} {last}"
        cursor += 1
        if name in used:
            continue
        used.add(name)
        index = len(seeds)
        rng = random.Random(0x5000 + generated * 97)
        department = DEPARTMENTS[int(rng.random() * len(DEPARTMENTS))]
        designations = DESIGNATIONS[department]
        generated += 1
        seeds.append(
            {
                "index": index,
                "id": f"emp-{2000 + generated}",
                "code": f"EMP-{2000 + generated}",
                "name": name,
                "department": department,
                "designation": designations[int(rng.random() * len(designations))],
                "shift": shifts[int(rng.random() * 3)],
                "status": EmployeeStatus.ACTIVE if rng.random() < 0.93 else EmployeeStatus.INACTIVE,
                "email": _email_for(name),
                "phone": _phone_for(generated + 1),
                "joined_on": _joined_on(generated + 7),
                "seed": 0xA000 + generated * 61,
                "face_intent": _roll_intent(rng, 0.97),
                "finger_intent": _roll_intent(rng, 0.85),
            }
        )
    return seeds


def _terminal_rows_for_kind(
    employee: dict[str, Any],
    kind: TemplateKind,
    intent: TemplateStatus,
    rng: random.Random,
) -> tuple[list[dict[str, Any]], TemplateStatus]:
    terminal_ids = [terminal["id"] for terminal in TERMINALS if terminal["mode"].value == kind.value]
    if intent == TemplateStatus.NOT_ENROLLED:
        return [], TemplateStatus.NOT_ENROLLED

    rows: list[dict[str, Any]] = []
    statuses: list[TemplateStatus] = []
    for index, terminal_id in enumerate(terminal_ids):
        if intent == TemplateStatus.FAILED and index == 0:
            status = TemplateStatus.FAILED
        elif intent == TemplateStatus.SYNCED:
            status = TemplateStatus.SYNCED
        elif intent == TemplateStatus.PENDING_PUSH:
            status = TemplateStatus.PENDING_PUSH if rng.random() < 0.6 else TemplateStatus.SYNCED
        else:
            roll = rng.random()
            status = TemplateStatus.FAILED if roll < 0.25 else TemplateStatus.PENDING_PUSH if roll < 0.55 else TemplateStatus.SYNCED
        statuses.append(status)
        synced_at = (
            _days_before(DEMO_NOW, (employee["seed"] % 9) + index % 3)
            - timedelta(minutes=35 + index * 8)
            if status == TemplateStatus.SYNCED
            else None
        )
        queued_at = (
            _minutes_before(DEMO_NOW, 55 + index * 11)
            if status == TemplateStatus.PENDING_PUSH
            else None
        )
        last_error = (
            f"Template digest rejected by {terminal_id} (checksum mismatch)."
            if status == TemplateStatus.FAILED
            else None
        )
        rows.append(
            {
                "id": f"ts-{employee['code']}-{kind.value}-{terminal_id}".lower(),
                "employee_id": employee["id"],
                "terminal_id": terminal_id,
                "kind": kind.value,
                "status": status.value,
                "synced_at": synced_at,
                "queued_at": queued_at,
                "last_error": last_error,
                "created_at": _days_before(DEMO_NOW, 60),
                "updated_at": synced_at or queued_at or _days_before(DEMO_NOW, 1),
            }
        )

    summary = (
        TemplateStatus.FAILED
        if TemplateStatus.FAILED in statuses
        else TemplateStatus.PENDING_PUSH
        if TemplateStatus.PENDING_PUSH in statuses
        else TemplateStatus.SYNCED
    )
    return rows, summary


def _seed_employees(session: Session) -> tuple[int, int, int, list[dict[str, Any]]]:
    employee_seeds = _build_employee_seeds()
    employee_rows: list[dict[str, Any]] = []
    template_rows: list[dict[str, Any]] = []
    sync_rows: list[dict[str, Any]] = []

    for employee in employee_seeds:
        rng = random.Random(employee["seed"])
        created = _days_before(DEMO_NOW, 420 - (employee["seed"] % 300))
        enrolled_at = _days_before(DEMO_NOW, 60 + (employee["seed"] % 420)) - timedelta(minutes=15)
        last_push = _days_before(DEMO_NOW, employee["seed"] % 12) - timedelta(minutes=45)

        face_rows, face_status = _terminal_rows_for_kind(
            employee, TemplateKind.FACE, employee["face_intent"], random.Random(employee["seed"] + 1)
        )
        finger_rows, finger_status = _terminal_rows_for_kind(
            employee, TemplateKind.FINGERPRINT, employee["finger_intent"], random.Random(employee["seed"] + 2)
        )
        sync_rows.extend(face_rows)
        sync_rows.extend(finger_rows)

        face_enrolled = face_status != TemplateStatus.NOT_ENROLLED
        finger_enrolled = finger_status != TemplateStatus.NOT_ENROLLED
        enrollment = (
            EnrollmentMode.FACE_FINGER
            if face_enrolled and finger_enrolled
            else EnrollmentMode.FACE
            if face_enrolled
            else EnrollmentMode.FINGER
            if finger_enrolled
            else EnrollmentMode.FACE_FINGER
        )

        employee_rows.append(
            {
                "id": employee["id"],
                "code": employee["code"],
                "name": employee["name"],
                "department": employee["department"],
                "designation": employee["designation"],
                "shift": employee["shift"].value,
                "status": employee["status"].value,
                "email": employee["email"],
                "phone": employee["phone"],
                "joined_on": employee["joined_on"],
                "biometric_mode": enrollment.value,
                "last_updated_at": _days_before(DEMO_NOW, employee["index"] % 9) - timedelta(minutes=60 + employee["index"] * 23),
                "audit_ref": f"AUD-20261207-{employee['code'].replace('EMP-', '')}",
                "created_at": created,
                "updated_at": _days_before(DEMO_NOW, employee["index"] % 9),
            }
        )

        for kind, status, enrolled, terminal_status_rows in (
            (TemplateKind.FACE, face_status, face_enrolled, face_rows),
            (TemplateKind.FINGERPRINT, finger_status, finger_enrolled, finger_rows),
        ):
            quality = (
                None
                if not enrolled
                else round((92 if kind == TemplateKind.FACE else 78) + rng.random() * (7.8 if kind == TemplateKind.FACE else 21), 1)
            )
            failed_row = next((row for row in terminal_status_rows if row["status"] == TemplateStatus.FAILED.value), None)
            template_rows.append(
                {
                    "id": f"tpl-{employee['code']}-{kind.value}".lower(),
                    "employee_id": employee["id"],
                    "kind": kind.value,
                    "template_id": f"{'FACE' if kind == TemplateKind.FACE else 'FP'}-{employee['code'].replace('EMP-', '')}-01" if enrolled else None,
                    "status": status.value,
                    "enrolled": enrolled,
                    "template_count": (1 + (1 if rng.random() < 0.18 else 0)) if enrolled and kind == TemplateKind.FACE else (2 + int(rng.random() * 9)) if enrolled else 0,
                    "quality": quality,
                    "enrolled_at": enrolled_at if enrolled else None,
                    "last_push_at": last_push if enrolled else None,
                    "last_error": (failed_row or {}).get("last_error"),
                    "created_at": created,
                    "updated_at": last_push or created,
                }
            )

    _bulk_insert(session, Employee, employee_rows)
    _bulk_insert(session, BiometricTemplate, template_rows)
    _bulk_insert(session, EmployeeTerminalSync, sync_rows)
    return len(employee_rows), len(template_rows), len(sync_rows), employee_seeds


def _bulk_insert(session: Session, model: Any, rows: list[dict[str, Any]], chunk: int = 750) -> None:
    for start in range(0, len(rows), chunk):
        session.bulk_insert_mappings(model, rows[start : start + chunk])
        session.commit()


# ---------------------------------------------------------------------------
# Seed: attendance
# ---------------------------------------------------------------------------

def _seed_attendance(session: Session) -> int:
    rng = random.Random(0x5EED2026)
    face_terminals = [terminal for terminal in TERMINALS if terminal["mode"] == BiometricMode.FACE]
    print_terminals = [terminal for terminal in TERMINALS if terminal["mode"] == BiometricMode.FINGERPRINT]
    per_day = (22, 14, 12, 10, 10, 9, 7)
    rows: list[dict[str, Any]] = []
    serial = 0

    for day_index, count in enumerate(per_day):
        day = 7 - day_index
        is_today = day == 7
        for _ in range(count):
            shift_roll = rng.random()
            if is_today:
                shift = ShiftCode.A if rng.random() < 0.55 else ShiftCode.B
            else:
                shift = ShiftCode.A if shift_roll < 0.42 else ShiftCode.B if shift_roll < 0.86 else ShiftCode.C

            if shift == ShiftCode.A:
                hour = 6 + int(rng.random() * 8)
            elif shift == ShiftCode.B:
                hour = 14 + (1 if is_today and rng.random() < 0.45 else 0 if is_today else int(rng.random() * 8))
            else:
                hour = 22 + int(rng.random() * 2) if rng.random() < 0.5 else int(rng.random() * 5)
            minute = int(rng.random() * 60)
            if is_today and hour >= 15:
                hour = 15
                minute = min(minute, 12)
            second = int(rng.random() * 60)

            occurred = datetime(2026, 12, day, tzinfo=timezone.utc) + timedelta(
                hours=hour - 5, minutes=minute - 30, seconds=second
            )
            business_date = occurred.astimezone(IST).date()
            mmdd = business_date.strftime("%m%d")

            mode = BiometricMode.FACE if rng.random() < 0.55 else BiometricMode.FINGERPRINT
            terminal = (face_terminals if mode == BiometricMode.FACE else print_terminals)[
                int(rng.random() * (6))
            ]
            clock_offset = 2140 if terminal["id"] == "FP-02" else round((rng.random() - 0.5) * 40)
            is_unmapped = serial % 15 == 4
            status_roll = rng.random()
            status = (
                AttendanceStatus.UNMAPPED
                if is_unmapped
                else AttendanceStatus.VERIFIED
                if status_roll < 0.8
                else AttendanceStatus.PENDING
                if status_roll < 0.91
                else AttendanceStatus.FLAGGED
            )
            employee = ATTENDANCE_EMPLOYEES[int(rng.random() * len(ATTENDANCE_EMPLOYEES))]
            match_score = (
                round(96 + rng.random() * 3.7, 1)
                if status == AttendanceStatus.VERIFIED
                else round(55 + rng.random() * 33, 1)
                if status == AttendanceStatus.FLAGGED
                else None
            )
            method = (
                AttendanceMethod.NONE
                if status == AttendanceStatus.PENDING
                else AttendanceMethod.ONE_TO_N
                if mode == BiometricMode.FACE
                else AttendanceMethod.ONE_TO_ONE
            )
            template_id = f"TPL-{8842 + serial // 15}"
            corrected = occurred - timedelta(milliseconds=clock_offset)
            received = occurred + timedelta(milliseconds=280 + rng.random() * 900)

            if status == AttendanceStatus.UNMAPPED:
                erp_status, erp_batch, erp_synced, erp_message = (
                    ErpSyncStatus.SKIPPED, None, None, "Blocked: template is not mapped to an employee."
                )
            elif status == AttendanceStatus.FLAGGED:
                erp_status, erp_batch, erp_synced, erp_message = (
                    ErpSyncStatus.SKIPPED, None, None, "Excluded from ERP until the flag is resolved."
                )
            elif serial % 29 == 11:
                erp_status, erp_batch, erp_synced, erp_message = (
                    ErpSyncStatus.FAILED, f"ERP-{mmdd}-0{1 + serial % 4}", None,
                    "ERP rejected the batch: duplicate punch reference.",
                )
            elif status == AttendanceStatus.PENDING or (DEMO_NOW - occurred).total_seconds() < 20 * 60:
                erp_status, erp_batch, erp_synced, erp_message = (
                    ErpSyncStatus.QUEUED, f"ERP-{mmdd}-0{1 + serial % 4}", None, None,
                )
            else:
                erp_status, erp_batch, erp_synced, erp_message = (
                    ErpSyncStatus.SYNCED,
                    f"ERP-{mmdd}-0{1 + serial % 4}",
                    occurred + timedelta(minutes=4 + rng.random() * 16),
                    None,
                )

            occurrences = 2 + int(rng.random() * 5)
            rows.append(
                {
                    "id": f"att-{serial + 1:03d}",
                    "punch_id": f"PCH-{mmdd}-{1000 + serial}",
                    "device_event_id": f"{terminal['id'].replace('-', '')}-{mmdd}-{4000 + serial}",
                    "device_id": terminal["id"],
                    "sequence_no": serial + 1,
                    "employee_id": None if status == AttendanceStatus.UNMAPPED else employee["id"],
                    "employee_code": template_id if status == AttendanceStatus.UNMAPPED else employee["code"],
                    "employee_name": "Unmapped template" if status == AttendanceStatus.UNMAPPED else employee["name"],
                    "department": "—" if status == AttendanceStatus.UNMAPPED else employee["department"],
                    "mode": mode.value,
                    "punch_type": (PunchDirection.IN if rng.random() < 0.5 else PunchDirection.OUT).value,
                    "shift": shift.value,
                    "business_date": business_date,
                    "raw_occurred_at_utc": occurred,
                    "occurred_at_utc": corrected,
                    "ntp_time_utc": corrected,
                    "received_at_utc": received,
                    "clock_offset_ms": clock_offset,
                    "time_zone": "Asia/Kolkata",
                    "status": status.value,
                    "status_note": (
                        "Awaiting server-side verification."
                        if status == AttendanceStatus.PENDING
                        else "Rule engine flagged overlapping punches within 2 minutes."
                        if status == AttendanceStatus.FLAGGED
                        else "Template is not linked to an active employee record."
                        if status == AttendanceStatus.UNMAPPED
                        else None
                    ),
                    "match_score": match_score,
                    "method": method.value,
                    "photo_ref": f"punch_photos/{business_date:%Y/%m/%d}/{terminal['id']}/{serial + 1:04d}.jpg",
                    "audit_ref": f"AUD-{business_date:%Y%m%d}-{1000 + serial}",
                    "source": (
                        AttendanceSource.LIVE_STREAM.value
                        if (DEMO_NOW - occurred).total_seconds() < 15 * 60
                        else AttendanceSource.EDGE_SYNC.value
                    ),
                    "erp_status": erp_status.value,
                    "erp_batch_id": erp_batch,
                    "erp_synced_at": erp_synced,
                    "erp_message": erp_message,
                    "unmapped_template_id": template_id if status == AttendanceStatus.UNMAPPED else None,
                    "unmapped_first_seen_at": occurred - timedelta(minutes=occurrences * 47) if status == AttendanceStatus.UNMAPPED else None,
                    "unmapped_occurrences": occurrences if status == AttendanceStatus.UNMAPPED else 0,
                    "resolution_action": None,
                    "resolution_template_id": None,
                    "resolution_reason": None,
                    "resolved_by": None,
                    "resolved_at": None,
                    "resolution_employee_id": None,
                    "resolution_audit_ref": None,
                    "created_at": received,
                    "updated_at": received,
                }
            )
            serial += 1

    _bulk_insert(session, AttendanceLog, rows)
    return len(rows)


# ---------------------------------------------------------------------------
# Seed: exports and ERP queue
# ---------------------------------------------------------------------------

def _export_job(
    job_id: str,
    preset: str,
    preset_name: str,
    fmt: ExportFormat,
    record_count: int,
    size_bytes: int,
    requested_by: str,
    created_at: datetime,
    reason: str,
    scope: str,
    status: ExportStatus = ExportStatus.READY,
    error: str | None = None,
) -> dict[str, Any]:
    time_mode = ExportTimeMode.NTP
    time_zone = ExportTimeZone.IST
    file_name = f"{preset}_{created_at:%Y%m%d}_{time_mode.value}_{'ist'}.{fmt.value}"
    return {
        "id": job_id,
        "preset_id": preset,
        "preset_name": preset_name,
        "format": fmt.value,
        "file_name": file_name,
        "status": status.value,
        "record_count": record_count,
        "size_bytes": size_bytes,
        "time_mode": time_mode.value,
        "time_zone": time_zone.value,
        "scope_summary": scope,
        "filters": {
            "fromDate": "2026-12-01", "toDate": "2026-12-07", "shift": "all",
            "department": "all", "terminalId": "all", "timeMode": "ntp",
            "timeZone": "Asia/Kolkata", "columnMappingId": "gem_default",
        },
        "column_mapping_id": "gem_default",
        "column_mapping_label": "GEM baseline layout",
        "column_mapping": {"delimiter": ",", "headerCase": "AS_IS", "lineEnding": "CRLF"},
        "requested_by": requested_by,
        "reason": reason,
        "sha256": _sha(f"export:{job_id}"),
        "signed": True,
        "download_path": f"/api/v1/exports/{job_id}/download",
        "expires_at": created_at + timedelta(hours=24),
        "error_message": error,
        "audit_ref": f"AUD-{created_at:%Y%m%d}-E{job_id[-3:]}",
        "created_at": created_at,
        "updated_at": created_at,
    }


def _seed_exports(session: Session) -> int:
    rows = [
        _export_job("EXP-20261207-007", "payroll_input", "Payroll input", ExportFormat.XLSX, 63, 10_480, "A. Sharma (OP-1001)", _minutes_before(DEMO_NOW, 35), "Payroll W1 revision with overtime column mapping v1.4.", "01–07 Dec · All shifts · All departments · All terminals"),
        _export_job("EXP-20261207-006", "attendance_register", "Attendance register", ExportFormat.CSV, 84, 12_688, "P. Nair (OP-1042)", _minutes_before(DEMO_NOW, 60), "Weekly attendance reconciliation before the payroll cutoff.", "01–07 Dec · All shifts · All departments · All terminals"),
        _export_job("EXP-20261207-005", "payroll_input", "Payroll input", ExportFormat.XLSX, 61, 10_042, "A. Sharma (OP-1001)", _minutes_before(DEMO_NOW, 180), "Payroll W1 draft for Finance review.", "01–06 Dec · All shifts · All departments · All terminals"),
        _export_job("EXP-20261207-004", "erp_punch_feed", "ERP punch feed", ExportFormat.JSON, 57, 15_588, "Edge scheduler", _minutes_before(DEMO_NOW, 300), "Scheduled ERP punch feed (automated, 15-minute cadence).", "06 Dec · Shift C · All departments · All terminals"),
        _export_job("EXP-20261206-003", "statutory_audit", "Statutory audit extract", ExportFormat.XML, 76, 22_635, "P. Nair (OP-1042)", _minutes_before(DEMO_NOW, 22 * 60), "Statutory audit sample for the labour inspection file.", "01–06 Dec · All shifts · All departments · All terminals"),
        _export_job("EXP-20261206-002", "attendance_register", "Attendance register", ExportFormat.CSV, 76, 11_476, "A. Sharma (OP-1001)", _minutes_before(DEMO_NOW, 28 * 60), "Nightly register export for the operations review.", "01–06 Dec · All shifts · All departments · All terminals"),
        _export_job("EXP-20261205-001", "payroll_input", "Payroll input", ExportFormat.XLSX, 54, 8_912, "P. Nair (OP-1042)", _minutes_before(DEMO_NOW, 50 * 60), "Payroll W1 advance review for Finance.", "01–05 Dec · All shifts · All departments · All terminals"),
        _export_job("EXP-20261207-008", "payroll_input", "Payroll input", ExportFormat.XLSX, 0, 0, "A. Sharma (OP-1001)", _minutes_before(DEMO_NOW, 55), "Payroll W1 revision with overtime column mapping v1.4.", "01–07 Dec · All shifts · All departments · All terminals", ExportStatus.FAILED, "Column map “payroll_v1.4” was not found on the edge renderer."),
    ]
    _bulk_insert(session, ExportJob, rows)
    return len(rows)


def _seed_compliance_exports(session: Session) -> int:
    rows = [
        {
            "id": "CMP-20261207-004",
            "format": "json",
            "file_name": "audit_json_20261207_004.json",
            "record_count": 238,
            "size_bytes": 238 * 524,
            "sha256": _sha("compliance:CMP-20261207-004"),
            "scope_summary": "01–07 Dec 2026 · all modules · successful + failed",
            "requested_by": "A. Sharma (OP-1001)",
            "status": "ready",
            "audit_ref": "AUD-20261207-C004",
            "download_path": "/api/v1/admin/audit-logs/exports/CMP-20261207-004/download",
            "created_at": _minutes_before(DEMO_NOW, 50),
            "updated_at": _minutes_before(DEMO_NOW, 50),
        },
        {
            "id": "CMP-20261205-003",
            "format": "csv",
            "file_name": "audit_csv_20261205_003.csv",
            "record_count": 1204,
            "size_bytes": 1204 * 188,
            "sha256": _sha("compliance:CMP-20261205-003"),
            "scope_summary": "24 Nov–05 Dec 2026 · users, roles, exports",
            "requested_by": "M. Iyer (OP-3007)",
            "status": "ready",
            "audit_ref": "AUD-20261205-C003",
            "download_path": "/api/v1/admin/audit-logs/exports/CMP-20261205-003/download",
            "created_at": _days_before(DEMO_NOW, 2),
            "updated_at": _days_before(DEMO_NOW, 2),
        },
        {
            "id": "CMP-20261130-002",
            "format": "pdf",
            "file_name": "audit_pdf_20261130_002.pdf",
            "record_count": 3860,
            "size_bytes": 3860 * 342,
            "sha256": _sha("compliance:CMP-20261130-002"),
            "scope_summary": "01 Nov–30 Nov 2026 · full compliance pack",
            "requested_by": "A. Sharma (OP-1001)",
            "status": "ready",
            "audit_ref": "AUD-20261130-C002",
            "download_path": "/api/v1/admin/audit-logs/exports/CMP-20261130-002/download",
            "created_at": _days_before(DEMO_NOW, 7),
            "updated_at": _days_before(DEMO_NOW, 7),
        },
    ]
    _bulk_insert(session, ComplianceExport, rows)
    return len(rows)


def _sync_job(
    sequence: int,
    target: SyncTarget,
    dataset: str,
    period: str,
    record_count: int,
    state: SyncJobState,
    attempts: int,
    minutes_ago: int,
    *,
    failure_code: str | None = None,
    failure_message: str | None = None,
    approval: bool = False,
    payroll_locked: bool = False,
) -> dict[str, Any]:
    created = _minutes_before(DEMO_NOW, minutes_ago)
    last_attempt = None if state == SyncJobState.PENDING else _minutes_before(DEMO_NOW, max(2, minutes_ago - 6))
    next_retry = None
    if state in (SyncJobState.FAILED, SyncJobState.DEAD_LETTER):
        next_retry = DEMO_NOW + timedelta(minutes=5 if state == SyncJobState.FAILED else 0)
    return {
        "id": f"SYN-20261207-{sequence:03d}",
        "batch_ref": f"{target.value.upper()}-1207-{sequence:02d}",
        "target": target.value,
        "dataset": dataset,
        "period_label": period,
        "record_count": record_count,
        "state": state.value,
        "attempt_count": attempts,
        "max_attempts": 5,
        "last_attempt_at": last_attempt,
        "next_retry_at": next_retry,
        "failure_code": failure_code,
        "failure_message": failure_message,
        "requires_supervisor_approval": approval,
        "supervisor_approved_by": None,
        "supervisor_approved_at": None,
        "payroll_locked": payroll_locked,
        "payroll_period": "2026-12" if target == SyncTarget.PAYROLL else None,
        "payload_ref": f"var_data/exports/artifacts/{target.value}_{sequence:03d}.json",
        "audit_ref": f"AUD-20261207-R{sequence:03d}",
        "created_at": created,
        "updated_at": last_attempt or created,
    }


def _seed_sync_jobs(session: Session) -> int:
    rows = [
        _sync_job(14, SyncTarget.ERP, "Attendance punch feed", "07 Dec · Shift B window", 42, SyncJobState.PENDING, 0, 4),
        _sync_job(13, SyncTarget.HRMS, "Payroll input", "Dec 2026 · Week 1", 128, SyncJobState.SENT, 1, 18),
        _sync_job(12, SyncTarget.ERP, "Attendance punch feed", "07 Dec · Shift A", 61, SyncJobState.FAILED, 2, 26, failure_code="ERP_TIMEOUT", failure_message="ERP gateway timed out after 30 s while acknowledging the batch. Safe to retry — idempotency key is preserved."),
        _sync_job(11, SyncTarget.PAYROLL, "Payroll input", "Dec 2026 · Week 1", 214, SyncJobState.DEAD_LETTER, 5, 62, failure_code="PAYROLL_PERIOD_LOCKED", failure_message="Payroll period 2026-12 is locked in the HRMS. Release requires supervisor approval.", approval=True, payroll_locked=True),
        _sync_job(10, SyncTarget.HRMS, "Employee master delta", "07 Dec · Nightly", 12, SyncJobState.SENT, 1, 74),
        _sync_job(9, SyncTarget.ERP, "Attendance punch feed", "06 Dec · Shift C", 57, SyncJobState.SENT, 1, 108),
        _sync_job(8, SyncTarget.PAYROLL, "Payroll input", "Dec 2026 · Week 1", 208, SyncJobState.FAILED, 1, 132, failure_code="SCHEMA_MISMATCH", failure_message="HRMS rejected the payroll column approved_ot_hours. Supervisor approval is required.", approval=True),
        _sync_job(7, SyncTarget.HRMS, "Leave ledger", "06 Dec · Nightly", 9, SyncJobState.SENT, 1, 150),
        _sync_job(6, SyncTarget.ERP, "Attendance punch feed", "06 Dec · Shift B", 48, SyncJobState.DEAD_LETTER, 5, 176, failure_code="AUTH_REVOKED", failure_message="Connector credential was revoked while the batch was in flight."),
        _sync_job(5, SyncTarget.PAYROLL, "Payroll input", "Dec 2026 · Week 1", 199, SyncJobState.SENT, 1, 200),
    ]
    _bulk_insert(session, ErpSyncJob, rows)
    return len(rows)


# ---------------------------------------------------------------------------
# Seed: tokens, webhooks
# ---------------------------------------------------------------------------

def _seed_integrations(session: Session) -> tuple[int, int]:
    token_rows = [
        {"id": "TOK-001", "label": "Payroll bridge (HRMS)", "prefix": "hrm_live", "token_hash": hash_token("demo-token-001"), "masked_secret": "hrm_live_••••••••7f3a", "scopes": ["attendance:read", "exports:read"], "status": TokenStatus.ACTIVE.value, "created_by": "usr-super-admin", "last_used_at": _minutes_before(DEMO_NOW, 23), "expires_at": _dt("2027-03-14T06:20:00Z"), "revoked_at": None, "revoked_reason": None, "created_at": _dt("2026-09-14T06:20:00Z"), "updated_at": _dt("2026-09-14T06:20:00Z")},
        {"id": "TOK-002", "label": "ERP attendance connector", "prefix": "hrm_live", "token_hash": hash_token("demo-token-002"), "masked_secret": "hrm_live_••••••••c1d8", "scopes": ["attendance:read", "devices:read"], "status": TokenStatus.ACTIVE.value, "created_by": "usr-device-operator", "last_used_at": _minutes_before(DEMO_NOW, 300), "expires_at": None, "revoked_at": None, "revoked_reason": None, "created_at": _dt("2026-10-02T11:05:00Z"), "updated_at": _dt("2026-10-02T11:05:00Z")},
        {"id": "TOK-003", "label": "Legacy T&A sync", "prefix": "hrm_live", "token_hash": hash_token("demo-token-003"), "masked_secret": "hrm_live_••••••••44aa", "scopes": ["attendance:read"], "status": TokenStatus.REVOKED.value, "created_by": "usr-super-admin", "last_used_at": _minutes_before(DEMO_NOW, 168 * 60), "expires_at": _dt("2026-11-30T00:00:00Z"), "revoked_at": _dt("2026-11-02T07:15:00Z"), "revoked_reason": "Replaced by the ERP attendance connector.", "created_at": _dt("2026-06-30T09:40:00Z"), "updated_at": _dt("2026-11-02T07:15:00Z")},
    ]
    webhook_rows = [
        {"id": "WH-001", "label": "ERP attendance sink", "url": "https://erp.hq.lan/hooks/attendance", "events": ["export.ready", "sync.failed"], "secret_hash": hash_token("demo-webhook-001"), "masked_secret": "whsec_••••••••9b2e", "status": WebhookStatus.ACTIVE.value, "failure_count": 0, "last_delivery_at": _minutes_before(DEMO_NOW, 48), "disabled_at": None, "disabled_reason": None, "created_by": "usr-super-admin", "created_at": _dt("2026-08-11T10:15:00Z"), "updated_at": _dt("2026-08-11T10:15:00Z")},
        {"id": "WH-002", "label": "HRMS payroll notifier", "url": "https://hrms.hq.lan/hooks/payroll", "events": ["sync.failed", "sync.dead_letter"], "secret_hash": hash_token("demo-webhook-002"), "masked_secret": "whsec_••••••••6a71", "status": WebhookStatus.ACTIVE.value, "failure_count": 1, "last_delivery_at": _minutes_before(DEMO_NOW, 62), "disabled_at": None, "disabled_reason": None, "created_by": "usr-hr-manager", "created_at": _dt("2026-09-19T05:30:00Z"), "updated_at": _dt("2026-09-19T05:30:00Z")},
        {"id": "WH-003", "label": "SIEM audit stream", "url": "https://siem.hq.lan/ingest/attendance", "events": ["export.ready", "punch.flagged"], "secret_hash": hash_token("demo-webhook-003"), "masked_secret": "whsec_••••••••0d4c", "status": WebhookStatus.DISABLED.value, "failure_count": 4, "last_delivery_at": _minutes_before(DEMO_NOW, 96 * 60), "disabled_at": _dt("2026-11-01T12:00:00Z"), "disabled_reason": "SIEM maintenance window.", "created_by": "usr-super-admin", "created_at": _dt("2026-07-04T13:45:00Z"), "updated_at": _dt("2026-11-01T12:00:00Z")},
    ]
    _bulk_insert(session, ApiToken, token_rows)
    _bulk_insert(session, WebhookEndpoint, webhook_rows)
    return len(token_rows), len(webhook_rows)


# ---------------------------------------------------------------------------
# Seed: updates, rollouts, backups, retention
# ---------------------------------------------------------------------------

def _seed_updates(session: Session) -> tuple[int, int]:
    packages = [
        ("PKG-20261206-01", ReleaseComponent.CONSOLE, "0.2.1", date(2026, 12, 6), "HQ LAN console node (1)", ["Adds scoped API-token rotation reminders.", "Improves 1366×768 table density and keyboard focus order.", "Fixes audit export pagination at the 5,000-entry boundary."], "console-0.2.1", 26_214_400, SignatureStatus.VERIFIED, "Vendor release key · RSA-4096", "Canary · console node only", RolloutState.AVAILABLE, 0, True, None, None, None, "Signed package verified locally; ready for the change window."),
        ("PKG-20261207-02", ReleaseComponent.EDGE_AGENT, "2.4.2", date(2026, 12, 7), "All terminals (12)", ["Reduces heartbeat payload size by 18%.", "Hardens USB bundle checksum handling.", "Adds store-and-forward retry for offline queues."], "edge-2.4.2", 8_912_896, SignatureStatus.VERIFIED, "Vendor release key · RSA-4096", "Ring 1 · Gate terminals (6)", RolloutState.QUEUED, 5, False, _minutes_before(DEMO_NOW, 42), None, "AUD-20261207-5102", "Staged for the 14:30 maintenance window."),
        ("PKG-20261207-03", ReleaseComponent.FACE_FIRMWARE, "3.8.3", date(2026, 12, 5), "Face terminals (6)", ["Improves liveness detection under cafeteria lighting.", "Fixes a rare template-cache lock at 1,192 templates.", "Adds signed NTP server pinning."], "face-3.8.3", 42_467_328, SignatureStatus.VERIFIED, "Vendor release key · RSA-4096", "Ring 2 · Block A/B (4 terminals)", RolloutState.DOWNLOADING, 38, True, _minutes_before(DEMO_NOW, 120), None, "AUD-20261207-5098", "Downloading from the LAN package mirror."),
        ("PKG-20261207-04", ReleaseComponent.FINGERPRINT_FIRMWARE, "2.9.5", date(2026, 12, 4), "Fingerprint terminals (6)", ["Speeds up 1:N matching by 9% on the FP-04 hardware.", "Adds anti-spoof scoring for dry-finger captures.", "Fixes an off-by-one in the enrolment quality score."], "fp-2.9.5", 18_874_368, SignatureStatus.VERIFIED, "Vendor release key · RSA-4096", "Ring 3 · Stores / QA / Security (6)", RolloutState.VERIFYING, 84, True, _minutes_before(DEMO_NOW, 300), None, "AUD-20261207-5081", "Verifying SHA-256 against the vendor manifest."),
        ("PKG-20261128-05", ReleaseComponent.EDGE_AGENT, "2.4.1", date(2026, 11, 24), "All terminals (12)", ["Adds offline command queue visibility.", "Fixes template push accounting on reconnects."], "edge-2.4.1", 8_650_752, SignatureStatus.VERIFIED, "Vendor release key · RSA-4096", "Full fleet", RolloutState.INSTALLED, 100, False, _days_before(DEMO_NOW, 9), _days_before(DEMO_NOW, 9), "AUD-20261128-4310", "Installed fleet-wide; 10 of 12 terminals acknowledged."),
        ("PKG-20261120-06", ReleaseComponent.FACE_FIRMWARE, "3.8.2", date(2026, 11, 15), "Face terminals (6)", ["Improves face capture in low-light gate lanes.", "Fixes template capacity reporting."], "face-3.8.2", 41_943_040, SignatureStatus.VERIFIED, "Vendor release key · RSA-4096", "Full face fleet", RolloutState.INSTALLED, 100, True, _days_before(DEMO_NOW, 17), _days_before(DEMO_NOW, 17), "AUD-20261120-3980", "FG-03 remains on 3.7.9 pending a hardware service visit."),
        ("PKG-20261115-07", ReleaseComponent.FINGERPRINT_FIRMWARE, "2.9.4", date(2026, 11, 10), "Fingerprint terminals (6)", ["Adds template compression for large enrolments.", "Stabilises the FP-02 optical sensor driver."], "fp-2.9.4", 18_350_080, SignatureStatus.VERIFIED, "Vendor release key · RSA-4096", "Full fingerprint fleet", RolloutState.INSTALLED, 100, True, _days_before(DEMO_NOW, 22), _days_before(DEMO_NOW, 22), "AUD-20261115-3642", "FP-04 remains on 2.8.9 pending sensor replacement."),
        ("PKG-20261102-08", ReleaseComponent.EDGE_AGENT, "2.3.9", date(2026, 10, 28), "All terminals (12)", ["Experimental heartbeat batching.", "Adds diagnostic counters for offline queues."], "edge-2.3.9", 8_388_608, SignatureStatus.FAILED, "Signature mismatch · rejected", "Ring 1 · Gate terminals (6)", RolloutState.FAILED_ROLLED_BACK, 100, False, _days_before(DEMO_NOW, 35), None, "AUD-20261102-2841", "Heartbeat regression on three terminals; automatic rollback to 2.3.4 completed."),
    ]
    package_rows: list[dict[str, Any]] = []
    task_rows: list[dict[str, Any]] = []
    for pid, component, version, release_date, target_scope, changelog, sha_seed, size, signature, signed_by, staging, state, progress, restart, staged_at, installed_at, audit_ref, notes in packages:
        package_rows.append(
            {
                "id": pid, "component": component.value, "version": version, "release_date": release_date,
                "target_scope": target_scope, "changelog": changelog, "sha256": _sha(sha_seed),
                "size_bytes": size, "signature": signature.value, "signed_by": signed_by,
                "staging_target": staging, "state": state.value, "progress_pct": progress,
                "requires_restart": restart, "staged_at": staged_at, "installed_at": installed_at,
                "audit_ref": audit_ref, "notes": notes,
                "created_at": _days_before(DEMO_NOW, 40), "updated_at": installed_at or staged_at or _days_before(DEMO_NOW, 2),
            }
        )
        if state == RolloutState.AVAILABLE:
            continue
        if component == ReleaseComponent.CONSOLE:
            targets = [("console", "hq-console")]
        elif component == ReleaseComponent.EDGE_AGENT:
            targets = [("device", terminal["id"]) for terminal in TERMINALS]
        else:
            mode = BiometricMode.FACE if component == ReleaseComponent.FACE_FIRMWARE else BiometricMode.FINGERPRINT
            targets = [("device", terminal["id"]) for terminal in TERMINALS if terminal["mode"] == mode]
        for target_type, target_id in targets:
            if state == RolloutState.INSTALLED:
                task_state, task_progress, completed = RolloutTaskState.SUCCEEDED, 100, installed_at
            elif state == RolloutState.FAILED_ROLLED_BACK:
                task_state, task_progress, completed = RolloutTaskState.ROLLED_BACK, 100, _days_before(DEMO_NOW, 35)
            elif state == RolloutState.QUEUED:
                task_state, task_progress, completed = RolloutTaskState.QUEUED, 0, None
            else:
                task_state, task_progress, completed = RolloutTaskState.IN_PROGRESS, progress, None
            task_rows.append(
                {
                    "id": f"task-{pid}-{target_id}".lower(),
                    "package_id": pid, "target_type": target_type, "target_id": target_id,
                    "state": task_state.value, "progress_pct": task_progress,
                    "message": notes, "started_at": staged_at, "completed_at": completed,
                    "audit_ref": audit_ref,
                    "created_at": _days_before(DEMO_NOW, 40), "updated_at": completed or staged_at or _days_before(DEMO_NOW, 2),
                }
            )
    _bulk_insert(session, UpdatePackage, package_rows)
    _bulk_insert(session, UpdateRolloutTask, task_rows)
    return len(package_rows), len(task_rows)


def _seed_backups(session: Session) -> tuple[int, int]:
    scope = ["PostgreSQL attendance database", "Biometric template store", "Audit log segments", "Console configuration", "Raw punch photo archive"]
    backup_seeds = (
        ("BKP-20261207-001", BackupKind.SCHEDULED, _minutes_before(DEMO_NOW, 525), 46_137_438_208, RestoreStatus.VERIFIED, _minutes_before(DEMO_NOW, 498), 112, "SQLite integrity check, manifest checksum and 40 sample punch photos verified."),
        ("BKP-20261206-002", BackupKind.SCHEDULED, _days_before(DEMO_NOW, 1).replace(hour=1, minute=0, second=0, microsecond=0), 45_982_876_160, RestoreStatus.VERIFIED, _days_before(DEMO_NOW, 1), 98, "Full restore-check passed; photo archive sample matched by checksum."),
        ("BKP-20261205-003", BackupKind.PRE_RESTORE, _days_before(DEMO_NOW, 2).replace(hour=18, minute=40, second=0, microsecond=0), 44_318_294_016, RestoreStatus.VERIFIED, _days_before(DEMO_NOW, 2), 143, "Pre-restore safety snapshot for the audit database replay."),
        ("BKP-20261201-004", BackupKind.SCHEDULED, _days_before(DEMO_NOW, 6).replace(hour=1, minute=0, second=0, microsecond=0), 43_829_428_224, RestoreStatus.FAILED, _days_before(DEMO_NOW, 5), 64, "Photo-archive sample failed the checksum comparison; re-check required."),
        ("BKP-20261130-005", BackupKind.MANUAL, _days_before(DEMO_NOW, 7).replace(hour=14, minute=20, second=0, microsecond=0), 43_115_528_192, RestoreStatus.VERIFIED, _days_before(DEMO_NOW, 7), 106, "Manual compliance snapshot verified before the audit-pack export."),
        ("BKP-20261123-006", BackupKind.SCHEDULED, _days_before(DEMO_NOW, 14).replace(hour=1, minute=0, second=0, microsecond=0), 41_774_694_400, RestoreStatus.PENDING, None, None, "Restore check queued behind the current maintenance window."),
    )
    backup_rows: list[dict[str, Any]] = []
    for bid, kind, snapshot_at, size, restore, checked, duration, detail in backup_seeds:
        retention = 30 if kind == BackupKind.MANUAL else 90
        backup_rows.append(
            {
                "id": bid,
                "file_name": f"var_data/backups/console_{snapshot_at:%Y-%m-%dT%H-%M-%SZ}.tar.zst",
                "kind": kind.value, "snapshot_at": snapshot_at, "size_bytes": size,
                "scope": "Full console state", "encrypted": True, "retention_days": retention,
                "expires_at": snapshot_at + timedelta(days=retention),
                "storage": "var_data/backups/ · BACKUP-VOL-01", "sha256": _sha(f"backup:{bid}"),
                "includes": scope, "restore_check_status": restore.value,
                "restore_checked_at": checked, "restore_duration_sec": duration,
                "restore_detail": detail, "audit_ref": f"AUD-{snapshot_at:%Y%m%d}-B{bid[-3:]}",
                "created_at": snapshot_at, "updated_at": checked or snapshot_at,
            }
        )
    retention_rows = [
        {"id": "retention-photos", "data_class": "Raw punch photos", "volume_label": "158,420 images · 150,000+", "active_window": "90 days hot storage", "archive_window": "3 years", "archive_tier": "NAS-02 · encrypted cold archive", "purge_rule": "Auto-purge after the archive window; legal hold suspends deletion.", "legal_hold": False, "size_label": "1.2 TB", "created_at": _days_before(DEMO_NOW, 400), "updated_at": _days_before(DEMO_NOW, 30)},
        {"id": "retention-attendance", "data_class": "Attendance logs", "volume_label": "150,000+ records", "active_window": "24 months in PostgreSQL", "archive_window": "3 years (yearly partitions)", "archive_tier": "Compressed cold partition", "purge_rule": "Purged after 3 years unless a statutory hold is active.", "legal_hold": False, "size_label": "42 GB", "created_at": _days_before(DEMO_NOW, 400), "updated_at": _days_before(DEMO_NOW, 30)},
        {"id": "retention-audit", "data_class": "Audit logs", "volume_label": "5,000+ entries", "active_window": "3 years immutable (WORM)", "archive_window": "3 years", "archive_tier": "Append-only object store", "purge_rule": "No purge while the 3-year contract lifecycle is active.", "legal_hold": True, "size_label": "1.8 GB", "created_at": _days_before(DEMO_NOW, 400), "updated_at": _days_before(DEMO_NOW, 30)},
        {"id": "retention-templates", "data_class": "Biometric templates", "volume_label": "5,000+ templates", "active_window": "Employment + 30 days", "archive_window": "No archive · privacy by design", "archive_tier": "Encrypted template store", "purge_rule": "Deleted on separation plus 30 days; never exported in raw form.", "legal_hold": False, "size_label": "310 MB", "created_at": _days_before(DEMO_NOW, 400), "updated_at": _days_before(DEMO_NOW, 30)},
        {"id": "retention-backups", "data_class": "Console backups", "volume_label": "6 snapshots · var_data/backups/", "active_window": "90 days nightly", "archive_window": "12 monthly + 3 yearly", "archive_tier": "BACKUP-VOL-01 + offline replica", "purge_rule": "Expired snapshots pruned after the archive copy is sealed.", "legal_hold": False, "size_label": "418 GB", "created_at": _days_before(DEMO_NOW, 400), "updated_at": _days_before(DEMO_NOW, 30)},
    ]
    _bulk_insert(session, BackupSnapshot, backup_rows)
    _bulk_insert(session, RetentionPolicy, retention_rows)
    return len(backup_rows), len(retention_rows)


# ---------------------------------------------------------------------------
# Seed: audit chain
# ---------------------------------------------------------------------------

def _seed_audit(session: Session, total: int = 5128) -> int:
    rng = random.Random(0x9E3779B9)
    actors = [
        (seed["display_name"], seed["operator_id"], seed["role"].value)
        for seed in USER_SEEDS
    ] + [("Edge scheduler", "SYS-EDGE", "system"), ("Backup agent", "SYS-BACKUP", "system")]
    devices = [f"{terminal['id']} · {terminal['name']}" for terminal in TERMINALS]
    employees = [f"{employee['code']} · {employee['name']} · {employee['department']}" for employee in ATTENDANCE_EMPLOYEES]
    prev: str | None = None
    rows: list[dict[str, Any]] = []

    for sequence in range(1, total + 1):
        timestamp = DEMO_NOW - timedelta(minutes=(total - sequence) * 3 + rng.randint(0, 2))
        action_code, action_label, module, sensitive = AUDIT_ACTIONS[int(rng.random() * len(AUDIT_ACTIONS))]
        actor_name, actor_operator, actor_role = actors[int(rng.random() * len(actors))]
        outcome = "denied" if action_code == "auth.failed_login" else "failed" if sensitive and rng.random() < 0.02 else "success"
        needs_reason = sensitive or outcome != "success" or rng.random() < 0.18
        reason = REASONS[int(rng.random() * len(REASONS))] if needs_reason else None
        if module == "devices":
            target = devices[int(rng.random() * len(devices))]
        elif module in ("employees", "attendance"):
            target = employees[int(rng.random() * len(employees))]
        elif module == "backups":
            target = f"var_data/backups/console_{timestamp:%Y-%m-%dT%H-%M-%SZ}.tar.zst"
        elif module == "exports":
            target = f"Artifact EXP-2026120{1 + int(rng.random() * 6)}-0{11 + int(rng.random() * 20)}"
        elif module == "updates":
            target = f"Release package PKG-2026120{1 + int(rng.random() * 7)}-0{1 + int(rng.random() * 8)}"
        elif module == "integrations":
            target = ["Token · Payroll bridge (HRMS)", "Token · ERP attendance connector", "Webhook · ERP attendance sink"][int(rng.random() * 3)]
        elif module in ("users", "roles"):
            target = f"{actor_name} ({actor_operator})"
        else:
            target = "LAN console session"
        source_ip = "127.0.0.1" if actor_role == "system" else f"10.20.4.{20 + int(rng.random() * 80)}"
        audit_ref = f"AUD-{timestamp:%Y%m%d}-{sequence:04d}"
        checksum = _sha(f"{sequence}|{timestamp.isoformat()}|{action_code}|{actor_operator}|{prev}")
        rows.append(
            {
                "id": f"aud-{sequence:06d}",
                "sequence_no": sequence,
                "audit_ref": audit_ref,
                "timestamp_utc": timestamp,
                "actor_name": actor_name,
                "actor_operator_id": actor_operator,
                "actor_role": actor_role,
                "module": module,
                "action": action_code,
                "action_label": f"{action_label}{' · failed' if outcome == 'failed' else ' · denied' if outcome == 'denied' else ''}",
                "target_resource": target,
                "outcome": outcome,
                "reason": reason,
                "source_ip": source_ip,
                "checksum": checksum,
                "previous_checksum": prev,
            }
        )
        prev = checksum

    _bulk_insert(session, AuditLog, rows)
    return len(rows)


# ---------------------------------------------------------------------------
# Public entry points
# ---------------------------------------------------------------------------

def seed_demo_data(session: Session) -> dict[str, int]:
    """Wipe existing demo rows, ensure roles and insert the full demo dataset."""

    wiped = wipe_demo_data(session)
    ensure_reference_roles(session)

    user_count, token_state_count = _seed_users(session)
    device_count = _seed_devices(session)
    employee_count, template_count, sync_count, _ = _seed_employees(session)
    attendance_count = _seed_attendance(session)
    export_count = _seed_exports(session)
    compliance_export_count = _seed_compliance_exports(session)
    sync_job_count = _seed_sync_jobs(session)
    api_token_count, webhook_count = _seed_integrations(session)
    package_count, rollout_count = _seed_updates(session)
    backup_count, retention_count = _seed_backups(session)
    audit_count = _seed_audit(session)

    summary = {
        "roles": len(ROLE_DEFINITIONS),
        "console_users": user_count,
        "user_sessions": 1,
        "password_reset_tokens": 1,
        "biometric_devices": device_count,
        "employees": employee_count,
        "biometric_templates": template_count,
        "employee_terminal_sync": sync_count,
        "attendance_logs": attendance_count,
        "export_jobs": export_count,
        "compliance_exports": compliance_export_count,
        "erp_sync_jobs": sync_job_count,
        "api_tokens": api_token_count,
        "webhook_endpoints": webhook_count,
        "update_packages": package_count,
        "update_rollout_tasks": rollout_count,
        "backup_snapshots": backup_count,
        "retention_policies": retention_count,
        "audit_logs": audit_count,
        "wiped_rows": sum(wiped.values()),
        "var_data_dir": str(settings.var_data_dir),
        "database_path": str(settings.sqlite_database_path) if settings.is_sqlite else settings.resolved_database_url,
    }
    return summary
