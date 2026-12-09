"""System health endpoint.

``GET /api/v1/health`` returns ``200`` while the database and ``var_data/``
storage are usable, ``503`` when either critical dependency is down.  An
unreachable NTP server only marks the payload ``degraded``.
"""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.services.system_health import collect_health

router = APIRouter()


@router.get(
    "/health",
    summary="Console health",
    response_description="Database, var_data and clock diagnostics.",
)
def health() -> JSONResponse:
    payload, status_code = collect_health()
    return JSONResponse(content=payload, status_code=status_code)
