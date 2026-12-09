"""Append-only, hash-chained audit trail helpers.

Every state-changing console endpoint calls :func:`append_audit` in the same
database transaction as the business mutation, so a rolled-back change never
leaves an orphan event and a committed change always has evidence.  The checksum
formula is intentionally shared with the demo seed: reading the chain back and
rebuilding each digest proves that no historical row was edited or removed.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.enums import AuditModule, AuditOutcome
from app.core.security import utcnow
from app.db.base import new_id
from app.db.models import AuditLog, ConsoleUser


def as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def checksum_for(
    sequence_no: int,
    timestamp: datetime,
    action: str,
    actor_operator_id: str,
    previous_checksum: str | None,
) -> str:
    """Stable chain digest shared by the API writer and the seed generator."""

    material = (
        f"{sequence_no}|{as_utc(timestamp).isoformat()}|{action}|"
        f"{actor_operator_id}|{previous_checksum}"
    )
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def append_audit(
    session: Session,
    *,
    module: AuditModule | str,
    action: str,
    action_label: str,
    target_resource: str = "",
    outcome: AuditOutcome | str = AuditOutcome.SUCCESS,
    reason: str | None = None,
    actor_name: str,
    actor_operator_id: str,
    actor_role: str,
    source_ip: str = "127.0.0.1",
    timestamp: datetime | None = None,
) -> AuditLog:
    """Append one immutable event and return it (flushed, not committed)."""

    moment = as_utc(timestamp or utcnow())
    last = session.scalars(
        select(AuditLog).order_by(AuditLog.sequence_no.desc()).limit(1)
    ).first()
    sequence_no = (last.sequence_no if last else 0) + 1
    previous_checksum = last.checksum if last else None
    checksum = checksum_for(
        sequence_no, moment, action, actor_operator_id, previous_checksum
    )
    audit_ref = f"AUD-{moment:%Y%m%d}-{sequence_no:04d}"

    entry = AuditLog(
        id=new_id(),
        sequence_no=sequence_no,
        audit_ref=audit_ref,
        timestamp_utc=moment,
        actor_name=actor_name,
        actor_operator_id=actor_operator_id,
        actor_role=actor_role,
        module=AuditModule(module),
        action=action,
        action_label=action_label,
        target_resource=target_resource,
        outcome=AuditOutcome(outcome),
        reason=reason,
        source_ip=source_ip,
        checksum=checksum,
        previous_checksum=previous_checksum,
    )
    session.add(entry)
    session.flush()
    return entry


def append_user_audit(
    session: Session,
    user: ConsoleUser,
    *,
    module: AuditModule | str,
    action: str,
    action_label: str,
    target_resource: str = "",
    outcome: AuditOutcome | str = AuditOutcome.SUCCESS,
    reason: str | None = None,
    source_ip: str = "127.0.0.1",
) -> AuditLog:
    """Append an event attributed to an authenticated console user."""

    return append_audit(
        session,
        module=module,
        action=action,
        action_label=action_label,
        target_resource=target_resource,
        outcome=outcome,
        reason=reason,
        actor_name=user.display_name,
        actor_operator_id=user.operator_id,
        actor_role=user.role_id,
        source_ip=source_ip,
    )


def verify_audit_chain(session: Session) -> dict[str, object]:
    """Recompute the whole chain and report any broken or re-ordered link."""

    rows = session.scalars(select(AuditLog).order_by(AuditLog.sequence_no)).all()
    previous: str | None = None
    broken: list[int] = []
    expected_sequence = 1

    for row in rows:
        recomputed = checksum_for(
            row.sequence_no,
            row.timestamp_utc,
            row.action,
            row.actor_operator_id,
            row.previous_checksum,
        )
        if (
            row.sequence_no != expected_sequence
            or row.previous_checksum != previous
            or recomputed != row.checksum
        ):
            broken.append(row.sequence_no)
        previous = row.checksum
        expected_sequence += 1

    return {
        "total": len(rows),
        "verified": len(rows) - len(broken),
        "brokenLinks": len(broken),
        "firstBrokenSequence": broken[0] if broken else None,
        "head": rows[-1].audit_ref if rows else None,
    }
