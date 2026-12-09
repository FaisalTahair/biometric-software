"""Shared FastAPI dependencies: database, bearer sessions and RBAC guards."""

from __future__ import annotations

from collections.abc import Generator
from dataclasses import dataclass

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.enums import AuditModule, AuditOutcome, UserStatus
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.rbac import permissions_for, role_label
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


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",", 1)[0].strip()[:64]
    if request.client and request.client.host:
        return request.client.host[:64]
    return "127.0.0.1"


def get_auth_context(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> AuthContext:
    """Resolve the bearer token to a live session and active console user."""

    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Authentication required.")

    token_hash = hash_token(credentials.credentials)
    session = db.scalars(
        select(UserSession)
        .where(UserSession.token_hash == token_hash)
        .options(joinedload(UserSession.user).joinedload(ConsoleUser.role))
    ).first()

    if session is None:
        raise UnauthorizedError("Your session is invalid. Please sign in again.")

    now = as_utc(utcnow())
    expires_at = as_utc(session.expires_at)
    if session.revoked_at is not None or expires_at is None or expires_at <= now:
        raise UnauthorizedError("Your session has expired. Please sign in again.")

    user = session.user
    if user is None or user.status != UserStatus.ACTIVE:
        raise UnauthorizedError("This account is not active.")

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
