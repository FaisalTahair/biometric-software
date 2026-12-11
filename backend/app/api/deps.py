"""Shared FastAPI dependencies: database, bearer sessions and RBAC guards."""

from __future__ import annotations

import ipaddress
import os
from collections.abc import Generator
from dataclasses import dataclass

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.core.enums import AuditModule, AuditOutcome, UserStatus
from app.core.exceptions import ForbiddenError
from app.core.rbac import permissions_for, role_label, validate_permission
from app.core.security import hash_token, utcnow
from app.db.models import ConsoleUser, UserSession
from app.db.session import get_db
from app.services.audit_svc import append_user_audit, as_utc

__all__ = [
    "AuthContext",
    "client_ip",
    "get_auth_context",
    "get_current_user",
    "get_db",
    "get_session",
    "require_permission",
    "settings",
]

_bearer = HTTPBearer(auto_error=False)

_LAST_SEEN_REFRESH_SECONDS = 60

_PERMISSION_MODULE = {
    "attendance": AuditModule.ATTENDANCE,
    "employees": AuditModule.EMPLOYEES,
    "devices": AuditModule.DEVICES,
    "exports": AuditModule.EXPORTS,
    "admin": AuditModule.SYSTEM,
    "dashboard": AuditModule.SYSTEM,
}


@dataclass(frozen=True, slots=True)
class AuthContext:
    user: ConsoleUser
    session: UserSession


def get_session() -> Generator[Session, None, None]:
    """Alias for :func:`app.db.session.get_db` used by newer routers."""

    yield from get_db()


def _trusted_proxies() -> frozenset[str]:
    raw = getattr(settings, "trusted_proxies", None)
    if raw is None:
        raw = os.getenv("TRUSTED_PROXIES", "")
    if isinstance(raw, str):
        return frozenset(part.strip() for part in raw.split(",") if part.strip())
    return frozenset(str(part).strip() for part in raw if str(part).strip())


def _is_trusted_proxy(host: str | None) -> bool:
    if not host:
        return False
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return False
    for entry in _trusted_proxies():
        try:
            # shortcut: proxy list re-parsed per call; cache if it ever profiles hot
            if address in ipaddress.ip_network(entry, strict=False):
                return True
        except ValueError:
            continue
    return False


def client_ip(request: Request) -> str:
    peer = request.client.host if request.client else None
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded and _is_trusted_proxy(peer):
        candidate = forwarded.split(",", 1)[0].strip()
        if candidate:
            return candidate[:64]
    if peer:
        return peer[:64]
    return "unknown"


def _unauthorized(message: str) -> StarletteHTTPException:
    return StarletteHTTPException(
        status_code=401,
        detail=message,
        headers={"WWW-Authenticate": 'Bearer realm="console"'},
    )


def get_auth_context(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> AuthContext:
    """Resolve the bearer token to a live session and active console user."""

    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized("Authentication required.")

    token_hash = hash_token(credentials.credentials)
    session = db.scalars(
        select(UserSession)
        .where(UserSession.token_hash == token_hash)
        .options(joinedload(UserSession.user).joinedload(ConsoleUser.role))
    ).first()

    if session is None:
        raise _unauthorized("Your session is invalid. Please sign in again.")

    now = as_utc(utcnow())
    expires_at = as_utc(session.expires_at)
    if session.revoked_at is not None or expires_at is None or expires_at <= now:
        raise _unauthorized("Your session has expired. Please sign in again.")

    user = session.user
    if user is None or user.status != UserStatus.ACTIVE:
        raise _unauthorized("This account is not active.")

    last_seen = as_utc(session.last_seen_at)
    if (
        last_seen is None
        or (now - last_seen).total_seconds() >= _LAST_SEEN_REFRESH_SECONDS
    ):
        session.last_seen_at = now
        db.commit()
    return AuthContext(user=user, session=session)


def get_current_user(
    context: AuthContext = Depends(get_auth_context),
) -> ConsoleUser:
    return context.user


def require_permission(permission: str):
    """Dependency factory enforcing one machine permission grant.

    A denied attempt is appended to the audit chain before the ``403`` is
    returned, so privilege misuse is visible to the auditor even though the
    business mutation never ran.
    """

    module = _PERMISSION_MODULE.get(permission.split(":", 1)[0], AuditModule.SYSTEM)
    permission = validate_permission(permission)

    def dependency(
        request: Request,
        db: Session = Depends(get_db),
        context: AuthContext = Depends(get_auth_context),
    ) -> AuthContext:
        if permission not in permissions_for(context.user.role_id):
            append_user_audit(
                db,
                context.user,
                module=module,
                action=f"{permission.split(':', 1)[0]}.denied",
                action_label=f"Permission denied: {permission}",
                target_resource=request.url.path,
                outcome=AuditOutcome.DENIED,
                reason=(
                    f"{role_label(context.user.role_id)} lacks the "
                    f"'{permission}' permission."
                ),
                source_ip=client_ip(request),
            )
            db.commit()
            raise ForbiddenError(
                f"Your role ({role_label(context.user.role_id)}) cannot perform "
                f"this action. Required permission: {permission}."
            )
        return context

    return dependency
