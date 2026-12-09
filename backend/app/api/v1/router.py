"""Versioned API router."""

from __future__ import annotations

from fastapi import APIRouter

from app.api.v1.admin import router as admin_router
from app.api.v1.attendance import router as attendance_router
from app.api.v1.auth import router as auth_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.devices import router as devices_router
from app.api.v1.employees import router as employees_router
from app.api.v1.exports import router as exports_router
from app.api.v1.health import router as health_router

router = APIRouter()
router.include_router(health_router, tags=["health"])
router.include_router(auth_router, prefix="/auth", tags=["auth"])
router.include_router(dashboard_router, prefix="/dashboard", tags=["dashboard"])
router.include_router(attendance_router, prefix="/attendance", tags=["attendance"])
router.include_router(employees_router, prefix="/employees", tags=["employees"])
router.include_router(devices_router, prefix="/devices", tags=["devices"])
router.include_router(exports_router, prefix="/exports", tags=["exports"])
router.include_router(admin_router, prefix="/admin", tags=["admin"])
