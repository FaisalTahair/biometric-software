"""Bid-defined RBAC roles and permissions.

The four roles map 1:1 to ``frontend/src/api/admin.ts`` (labels, descriptions,
scopes and permission labels) and to ``frontend/src/store/types.ts`` (slugs).
Role rows are system reference data: ``seed_demo.py --reset`` removes demo
records but leaves these definitions in place so a production console always has
a working permission model.

``permissions`` are the operator-facing capability labels rendered by the admin
UI.  ``grants`` are the stable machine keys used for enforcement in later steps
so changing UI copy never changes an authorisation decision.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.core.enums import RoleSlug

Permission = str


@dataclass(frozen=True, slots=True)
class RoleDefinition:
    slug: RoleSlug
    label: str
    description: str
    scope: str
    permissions: tuple[str, ...]
    grants: tuple[Permission, ...]


ROLE_DEFINITIONS: tuple[RoleDefinition, ...] = (
    RoleDefinition(
        slug=RoleSlug.SUPER_ADMIN,
        label="Super Admin",
        description=(
            "Unrestricted console control, including users, audit, updates and backups."
        ),
        scope="All modules · all sites",
        permissions=(
            "User & role administration",
            "Audit export & integrity review",
            "Stage, install and roll back releases",
            "Create backups and verify restores",
        ),
        grants=(
            "dashboard:view",
            "attendance:view",
            "attendance:manage",
            "employees:view",
            "employees:manage",
            "devices:view",
            "devices:manage",
            "exports:view",
            "exports:create",
            "admin:view",
            "admin:manage",
            "admin:export",
        ),
    ),
    RoleDefinition(
        slug=RoleSlug.HR_ATTENDANCE_MANAGER,
        label="HR / Attendance Manager",
        description=(
            "Attendance corrections, payroll extracts and employee master control."
        ),
        scope="Attendance · Employees · Exports",
        permissions=(
            "Correct and approve punches",
            "Manage employee master & templates",
            "Generate payroll and statutory exports",
            "Admin read-only · no compliance export",
        ),
        grants=(
            "dashboard:view",
            "attendance:view",
            "attendance:manage",
            "employees:view",
            "employees:manage",
            "devices:view",
            "exports:view",
            "exports:create",
            "admin:view",
        ),
    ),
    RoleDefinition(
        slug=RoleSlug.DEVICE_OPERATOR,
        label="Device Operator",
        description=(
            "Terminal fleet health, on-site maintenance and USB ingestion."
        ),
        scope="Devices · Attendance · Exports",
        permissions=(
            "NTP sync, template push and restart",
            "USB ingest and offline queue review",
            "Read-only exports and connectors",
            "Admin read-only · no compliance export",
        ),
        grants=(
            "dashboard:view",
            "attendance:view",
            "employees:view",
            "devices:view",
            "devices:manage",
            "exports:view",
            "admin:view",
        ),
    ),
    RoleDefinition(
        slug=RoleSlug.AUDITOR,
        label="Auditor",
        description=(
            "Read-only across records, exports and admin views; can generate sealed "
            "compliance exports."
        ),
        scope="Read-only · all modules · audit export",
        permissions=(
            "Review attendance and employee records",
            "Inspect immutable audit trail",
            "Generate sealed compliance exports",
            "Read-only elsewhere · no mutations",
        ),
        grants=(
            "dashboard:view",
            "attendance:view",
            "employees:view",
            "devices:view",
            "exports:view",
            "admin:view",
            "admin:export",
        ),
    ),
)

ROLE_DEFINITIONS_BY_SLUG: dict[RoleSlug, RoleDefinition] = {
    definition.slug: definition for definition in ROLE_DEFINITIONS
}


def _definition(slug: RoleSlug | str) -> RoleDefinition | None:
    try:
        return ROLE_DEFINITIONS_BY_SLUG.get(RoleSlug(slug))
    except ValueError:
        return None


def role_label(slug: RoleSlug | str) -> str:
    definition = _definition(slug)
    return definition.label if definition else "Unknown role"


def permissions_for(slug: RoleSlug | str) -> tuple[Permission, ...]:
    """Return the machine permission grants for a role."""

    definition = _definition(slug)
    return definition.grants if definition else ()


KNOWN_PERMISSIONS: frozenset[Permission] = frozenset(
    grant for definition in ROLE_DEFINITIONS for grant in definition.grants
)


def is_known_permission(permission: str) -> bool:
    return permission in KNOWN_PERMISSIONS


def validate_permission(permission: str) -> Permission:
    """Reject typoed grants at wiring time instead of silently denying them."""

    if not is_known_permission(permission):
        raise ValueError(
            f"Unknown permission {permission!r}; expected one of: "
            f"{', '.join(sorted(KNOWN_PERMISSIONS))}."
        )
    return permission
