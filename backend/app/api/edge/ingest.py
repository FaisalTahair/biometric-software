"""Edge agent punch ingestion: idempotent batch upload."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, client_ip, get_db, require_permission
from app.core.exceptions import ConflictError
from app.schemas.device_sync import EdgeIngestRequest
from app.services.ingestion_svc import ingest_punches, load_device
from app.services.serializers import device_audit_trail, serialize_device

router = APIRouter(tags=["edge"])


@router.post("/ingest", summary="Upload a batch of queued terminal punches")
def ingest(
    payload: EdgeIngestRequest,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(require_permission("devices:manage")),
    source_ip: str = Depends(client_ip),
) -> dict[str, Any]:
    device = load_device(db, payload.device_id)
    user = context.user
    result = ingest_punches(
        db,
        device,
        payload.punches,
        actor_name=user.display_name,
        actor_operator_id=user.operator_id,
        actor_role=user.role_id,
        source_ip=source_ip,
        reason=payload.audit_reason,
    )
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "Batch conflicts with existing punches; retry after refreshing."
        ) from exc

    accepted = len(result.accepted)
    return {
        "device": serialize_device(
            device, audit_trail=device_audit_trail(db, device)
        ),
        "accepted": accepted,
        "duplicates": result.duplicates,
        "rejected": result.rejected,
        "auditRef": result.audit_ref,
        "message": (
            f"{accepted} punches accepted. {result.duplicates} duplicates skipped, "
            f"{result.rejected} rejected."
        ),
    }
