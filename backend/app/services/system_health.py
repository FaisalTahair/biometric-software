"""Health probes for the database, ``var_data/`` storage and the LAN clock.

The endpoint reports three independent dimensions:

* **database** — connectivity, dialect and the applied Alembic revision;
* **var_data** — existence and writability of every runtime directory;
* **clock** — system time plus a best-effort SNTP query against the LAN server.

A missing NTP server only degrades the clock payload; it never fails the HTTP
request.  The request is only answered with ``503`` when the database or the
runtime storage is unusable.
"""

from __future__ import annotations

import os
import shutil
import socket
import struct
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import text

from app.core.config import RUNTIME_SUBDIRECTORIES, settings
from app.core.security import utcnow
from app.db.init import schema_version
from app.db.session import engine

STARTED_AT = utcnow()

_NTP_EPOCH_DELTA = 2_208_988_800  # seconds between 1900-01-01 and 1970-01-01
_NTP_PACKET = b"\x1b" + b"\x00" * 47


# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------

def _masked_database_target() -> str:
    """Human-readable DB target without embedded credentials."""

    if settings.is_sqlite:
        return str(settings.sqlite_database_path)
    url = settings.resolved_database_url
    if "@" in url:
        scheme, _, remainder = url.partition("://")
        _, _, host_part = remainder.rpartition("@")
        return f"{scheme}://***@{host_part}"
    return url


def check_database() -> dict[str, Any]:
    started = time.perf_counter()
    result: dict[str, Any] = {
        "status": "error",
        "dialect": engine.dialect.name,
        "target": _masked_database_target(),
        "latency_ms": None,
        "schema_revision": None,
    }
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        revision = schema_version()
        result.update(
            status="ok",
            latency_ms=round((time.perf_counter() - started) * 1000, 2),
            schema_revision=revision,
        )
    except Exception as exc:  # pragma: no cover - depends on live DB state
        result.update(
            status="error",
            latency_ms=round((time.perf_counter() - started) * 1000, 2),
            error=f"{type(exc).__name__}: {exc}",
        )
    return result


# ---------------------------------------------------------------------------
# var_data storage
# ---------------------------------------------------------------------------

def _directory_probe(path: Path) -> dict[str, Any]:
    exists = path.is_dir()
    writable = False
    error: str | None = None
    if exists:
        probe = path / f".health-{uuid.uuid4().hex}.tmp"
        try:
            probe.write_bytes(b"ok")
            writable = True
        except OSError as exc:  # pragma: no cover - permission specific
            error = f"{type(exc).__name__}: {exc}"
        finally:
            try:
                probe.unlink(missing_ok=True)
            except OSError:  # pragma: no cover
                pass
    else:
        error = "Directory is missing."
    return {"exists": exists, "writable": writable, "error": error}


def check_var_data() -> dict[str, Any]:
    root = settings.var_data_dir
    root_probe = _directory_probe(root) if root.exists() else {
        "exists": False,
        "writable": False,
        "error": "var_data directory is missing.",
    }
    directories: list[dict[str, Any]] = []
    for name in RUNTIME_SUBDIRECTORIES:
        path = root / name
        payload: dict[str, Any] = {"name": name, "path": str(path)}
        payload.update(_directory_probe(path))
        try:
            usage = shutil.disk_usage(path if path.exists() else root)
            payload["free_bytes"] = usage.free
            payload["total_bytes"] = usage.total
        except OSError:  # pragma: no cover
            payload["free_bytes"] = None
            payload["total_bytes"] = None
        directories.append(payload)

    healthy = bool(root_probe.get("exists") and root_probe.get("writable")) and all(
        entry["exists"] and entry["writable"] for entry in directories
    )
    return {
        "status": "ok" if healthy else "error",
        "root": str(root),
        "root_exists": bool(root_probe.get("exists")),
        "root_writable": bool(root_probe.get("writable")),
        "all_writable": healthy,
        "directories": directories,
    }


# ---------------------------------------------------------------------------
# Clock / NTP
# ---------------------------------------------------------------------------

def _ntp_timestamp_to_float(raw: bytes) -> float:
    seconds, fraction = struct.unpack("!II", raw)
    return seconds - _NTP_EPOCH_DELTA + fraction / 2**32


def _query_ntp(server: str, timeout: float) -> dict[str, Any]:
    started = time.perf_counter()
    payload: dict[str, Any] = {"server": server, "status": "unreachable"}
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(timeout)
            t1 = time.time()
            sock.sendto(_NTP_PACKET, (server, 123))
            response, _ = sock.recvfrom(48)
            t4 = time.time()
    except (OSError, socket.timeout, ValueError) as exc:
        payload.update(
            error=f"{type(exc).__name__}: {exc}",
            latency_ms=round((time.perf_counter() - started) * 1000, 2),
        )
        return payload

    if len(response) < 48:
        payload.update(error="Short NTP response.", status="invalid")
        return payload

    originate = _ntp_timestamp_to_float(response[16:24])
    receive = _ntp_timestamp_to_float(response[32:40])
    transmit = _ntp_timestamp_to_float(response[40:48])
    offset = ((receive - originate) + (transmit - t4)) / 2
    round_trip = (t4 - t1) - (transmit - receive)
    offset_ms = round(offset * 1000, 2)
    payload.update(
        status="synced" if abs(offset_ms) <= settings.ntp_tolerance_ms else "drifting",
        offset_ms=offset_ms,
        round_trip_ms=round(round_trip * 1000, 2),
        tolerance_ms=settings.ntp_tolerance_ms,
        latency_ms=round((time.perf_counter() - started) * 1000, 2),
    )
    return payload


def check_clock() -> dict[str, Any]:
    now_utc = utcnow()
    try:
        local = now_utc.astimezone(ZoneInfo(settings.time_zone))
        zone_info: dict[str, Any] = {
            "time_zone": settings.time_zone,
            "local_time": local.isoformat(),
            "utc_offset_seconds": int((local.utcoffset() or timezone.utc.utcoffset(local)).total_seconds()),
        }
    except (ZoneInfoNotFoundError, ValueError) as exc:  # pragma: no cover
        zone_info = {"time_zone": settings.time_zone, "error": str(exc)}

    if settings.ntp_check_enabled:
        ntp = _query_ntp(settings.ntp_server, settings.ntp_timeout_seconds)
    else:
        ntp = {
            "server": settings.ntp_server,
            "status": "disabled",
            "offset_ms": None,
        }

    clock_ok = ntp["status"] in ("synced", "disabled")
    return {
        "status": "ok" if clock_ok else "degraded",
        "system_time_utc": now_utc.isoformat(),
        "system_epoch_seconds": now_utc.timestamp(),
        **zone_info,
        "ntp": ntp,
    }


# ---------------------------------------------------------------------------
# Aggregate
# ---------------------------------------------------------------------------

def collect_health() -> tuple[dict[str, Any], int]:
    """Return ``(payload, http_status_code)`` for the health endpoint."""

    database = check_database()
    var_data = check_var_data()
    clock = check_clock()

    database_ok = database["status"] == "ok"
    storage_ok = var_data["status"] == "ok"
    critical_ok = database_ok and storage_ok

    if critical_ok and clock["status"] == "ok":
        status = "ok"
    elif critical_ok:
        status = "degraded"
    else:
        status = "unhealthy"

    problems: list[str] = []
    if not database_ok:
        problems.append("database")
    if not storage_ok:
        problems.append("var_data")
    if clock["status"] != "ok":
        problems.append("clock")

    payload = {
        "status": status,
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "timestamp_utc": clock["system_time_utc"],
        "uptime_seconds": round((utcnow() - STARTED_AT).total_seconds(), 1),
        "pid": os.getpid(),
        "checks": {
            "database": database,
            "var_data": var_data,
            "clock": clock,
        },
        "problems": problems,
    }
    return payload, 200 if critical_ok else 503
