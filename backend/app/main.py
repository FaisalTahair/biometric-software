"""FastAPI application entrypoint.

Startup performs the single schema-initialisation path used by every deployment:
create the ``var_data/`` tree, materialise the local signing key, then run
Alembic to ``head`` and ensure the four RBAC roles exist.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from collections.abc import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.edge.heartbeat import router as edge_heartbeat_router
from app.api.edge.ingest import router as edge_ingest_router
from app.api.v1.router import router as api_v1_router
from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.db.init import init_database

logger = logging.getLogger("biometric_lan.startup")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    settings.ensure_directories()
    settings.load_secret_key()
    init_database()
    logger.info(
        "Console ready · env=%s · var_data=%s · db=%s",
        settings.app_env,
        settings.var_data_dir,
        "sqlite" if settings.is_sqlite else "remote",
    )
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Off-device LAN web console for biometric attendance capture, payroll "
        "exports, ERP/HRMS synchronisation and immutable audit evidence."
    ),
    docs_url="/docs" if settings.docs_enabled else None,
    redoc_url="/redoc" if settings.docs_enabled else None,
    openapi_url="/openapi.json" if settings.docs_enabled else None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=settings.cors_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)
app.include_router(api_v1_router, prefix=settings.api_v1_prefix)
app.include_router(edge_ingest_router, prefix=f"{settings.api_v1_prefix}/edge")
app.include_router(edge_heartbeat_router, prefix=f"{settings.api_v1_prefix}/edge")


@app.get("/", include_in_schema=False)
def root() -> JSONResponse:
    return JSONResponse(
        content={
            "service": settings.app_name,
            "version": settings.app_version,
            "environment": settings.app_env,
            "health": f"{settings.api_v1_prefix}/health",
            "docs": "/docs" if settings.docs_enabled else None,
        }
    )
