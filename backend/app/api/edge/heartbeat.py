"""Edge agent heartbeat: last-seen, status and clock telemetry."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, client_ip, get_db, require_permission
from app.core.exceptions import ConflictError
from app.schemas.device_sync import HeartbeatRequest
from app.services.ingestion_svc import apply_heartbeat, load_device
from app.services.serializers import serialize_device

router = APIRouter(tags=["edge"])


@router.post("/heartbeat", summary="Record terminal heartbeat and clock offset")
def heartbeat(
    payload: HeartbeatRequest,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("devices:manage")),
    source_ip: str = Depends(client_ip),
) -> dict[str, Any]:
    device = load_device(db, payload.device_id)
    user = context.user
    audit_ref = apply_heartbeat(
        db,
        device,
        payload,
        actor_name=user.display_name,
        actor_operator_id=user.operator_id,
        actor_role=user.role_id,
        source_ip=source_ip,
    )
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "Heartbeat conflicts with existing terminal state; retry."
        ) from exc
    return {
        "device": serialize_device(device),
        "auditRef": audit_ref,
        "message": "Heartbeat recorded.",
    }
