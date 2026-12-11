"""Authentication and session endpoints under ``/api/v1/auth``.

Sessions are opaque bearer tokens; only the SHA-256 digest is stored.  Login,
logout and password-reset requests append immutable audit entries.  Sign-in
failures deliberately return the same generic message and never reveal whether
an account exists.
"""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, client_ip, get_auth_context, get_db
from app.core.config import settings
from app.core.enums import AuditModule, AuditOutcome, UserStatus
from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.security import (
    generate_token,
    hash_password,
    hash_token,
    password_needs_rehash,
    utcnow,
    verify_password,
)
from app.db.models import ConsoleUser, PasswordResetToken, UserSession
from app.schemas.auth import ForgotPasswordRequest, LoginRequest, ResetPasswordRequest
from app.services.audit_svc import append_audit, append_user_audit, as_utc
from app.services.serializers import auth_bundle

router = APIRouter()

GENERIC_LOGIN_ERROR = (
    "Invalid credentials. Please check your username and password and try again."
)
GENERIC_RESET_MESSAGE = (
    "If the account exists, a password reset request has been issued."
)


def _commit(db: Session, message: str) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(message) from exc


def _find_user(db: Session, identifier: str) -> ConsoleUser | None:
    needle = identifier.strip().lower()
    if not needle:
        return None
    return db.scalars(
        select(ConsoleUser).where(
            or_(
                func.lower(ConsoleUser.username) == needle,
                func.lower(ConsoleUser.email) == needle,
                func.lower(ConsoleUser.operator_id) == needle,
            )
        )
    ).first()


def _expose_reset_token() -> bool:
    return settings.app_env.strip().lower() not in {"production", "prod"}


@router.post("/login", summary="Sign in and issue a session token")
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict:
    identifier = payload.identifier.strip()
    user = _find_user(db, identifier)
    ip = client_ip(request)

    if (
        user is None
        or user.status != UserStatus.ACTIVE
        or not verify_password(payload.password, user.password_hash)
    ):
        append_audit(
            db,
            module=AuditModule.AUTH,
            action="auth.failed_login",
            action_label="Rejected sign-in attempt",
            target_resource="LAN console session",
            outcome=AuditOutcome.DENIED,
            reason="Invalid credentials supplied.",
            actor_name=(user.display_name if user else (identifier or "Unknown")),
            actor_operator_id=(user.operator_id if user else "UNKNOWN"),
            actor_role=(user.role_id if user else "anonymous"),
            source_ip=ip,
        )
        _commit(db, "Sign-in could not be completed; retry.")
        raise UnauthorizedError(GENERIC_LOGIN_ERROR)

    now = as_utc(utcnow())
    if password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(payload.password)
    user.last_login_at = now

    raw_token, token_hash, _masked = generate_token("sess")
    session = UserSession(
        user_id=user.id,
        token_hash=token_hash,
        issued_at=now,
        expires_at=now + timedelta(minutes=settings.access_token_expire_minutes),
        last_seen_at=now,
        source_ip=ip,
        user_agent=(request.headers.get("user-agent") or "")[:512],
    )
    db.add(session)
    append_user_audit(
        db,
        user,
        module=AuditModule.AUTH,
        action="auth.login",
        action_label="Successful sign-in",
        target_resource=f"{user.username} ({user.operator_id})",
        source_ip=ip,
    )
    _commit(db, "Sign-in could not be completed; retry.")
    db.refresh(session)
    return auth_bundle(user, session, host=settings.console_host, token=raw_token)


@router.post("/logout", summary="Revoke the current session")
def logout(
    request: Request,
    db: Session = Depends(get_db),
    context: AuthContext = Depends(get_auth_context),
) -> dict:
    session = context.session
    if session.revoked_at is None:
        session.revoked_at = as_utc(utcnow())
        session.revoke_reason = "Signed out from the console."
        append_user_audit(
            db,
            context.user,
            module=AuditModule.AUTH,
            action="auth.logout",
            action_label="Signed out",
            target_resource=f"{context.user.username} ({context.user.operator_id})",
            source_ip=client_ip(request),
        )
        _commit(db, "Sign-out could not be completed; retry.")
    return {"ok": True, "message": "You have been signed out."}


@router.get("/me", summary="Current user, role and live session")
def me(context: AuthContext = Depends(get_auth_context)) -> dict:
    return auth_bundle(context.user, context.session, host=settings.console_host)


@router.post("/forgot-password", summary="Issue a single-use reset token")
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict:
    ip = client_ip(request)
    user = _find_user(db, payload.identifier)
    now = as_utc(utcnow())
    reset_token: str | None = None
    expires_at = None

    if user is not None and user.status == UserStatus.ACTIVE:
        raw_token, token_hash, _masked = generate_token("rst")
        expires_at = now + timedelta(minutes=settings.password_reset_expire_minutes)
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=token_hash,
                created_at=now,
                expires_at=expires_at,
                requested_ip=ip,
            )
        )
        append_user_audit(
            db,
            user,
            module=AuditModule.AUTH,
            action="auth.password_reset_request",
            action_label="Password reset requested",
            target_resource=f"{user.username} ({user.operator_id})",
            source_ip=ip,
        )
        reset_token = raw_token
    else:
        append_audit(
            db,
            module=AuditModule.AUTH,
            action="auth.password_reset_request",
            action_label="Password reset requested",
            target_resource="Unknown identifier",
            outcome=AuditOutcome.DENIED,
            reason="Reset requested for an identifier that is not an active account.",
            actor_name="Anonymous console user",
            actor_operator_id="UNKNOWN",
            actor_role="anonymous",
            source_ip=ip,
        )
    _commit(db, "Password reset request could not be completed; retry.")

    response: dict = {"ok": True, "message": GENERIC_RESET_MESSAGE}
    if _expose_reset_token():
        response["resetToken"] = reset_token
        response["expiresAtUtc"] = (
            expires_at.isoformat().replace("+00:00", "Z") if expires_at else None
        )
    return response


@router.post("/reset-password", summary="Consume a reset token and rotate the password")
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict:
    ip = client_ip(request)
    now = as_utc(utcnow())
    token_hash = hash_token(payload.token)
    reset = db.scalars(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
    ).first()

    if reset is None or reset.user is None or reset.user.status != UserStatus.ACTIVE:
        append_audit(
            db,
            module=AuditModule.AUTH,
            action="auth.password_reset",
            action_label="Password reset rejected",
            target_resource="Password reset token",
            outcome=AuditOutcome.DENIED,
            reason="The reset token was invalid, expired or already consumed.",
            actor_name="Anonymous console user",
            actor_operator_id="UNKNOWN",
            actor_role="anonymous",
            source_ip=ip,
        )
        _commit(db, "Password reset could not be completed; retry.")
        raise UnauthorizedError(
            "This password reset token is invalid or has expired."
        )

    user = reset.user
    user.password_hash = hash_password(payload.new_password)
    user.password_changed_at = now
    reset.used_at = now
    for session in user.sessions:
        if session.revoked_at is None:
            session.revoked_at = now
            session.revoke_reason = "Password reset by the account owner."

    append_user_audit(
        db,
        user,
        module=AuditModule.AUTH,
        action="auth.password_reset",
        action_label="Password reset completed",
        target_resource=f"{user.username} ({user.operator_id})",
        source_ip=ip,
    )
    _commit(db, "Password reset could not be completed; retry.")
    return {
        "ok": True,
        "message": "Password updated. Sign in with the new password.",
    }
