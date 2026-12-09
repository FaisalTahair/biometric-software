"""Import every ORM model so ``Base.metadata`` is complete for Alembic."""

from app.db.models.attendance import AttendanceLog
from app.db.models.audit_log import AuditLog
from app.db.models.backup import BackupSnapshot, RetentionPolicy
from app.db.models.compliance_export import ComplianceExport
from app.db.models.device import BiometricDevice
from app.db.models.employee import BiometricTemplate, Employee, EmployeeTerminalSync
from app.db.models.erp_queue import ErpSyncJob
from app.db.models.export import ExportJob
from app.db.models.integration import ApiToken, WebhookEndpoint
from app.db.models.update_pkg import UpdatePackage, UpdateRolloutTask
from app.db.models.user import ConsoleUser, PasswordResetToken, Role, UserSession

__all__ = [
    "ApiToken",
    "AttendanceLog",
    "AuditLog",
    "BackupSnapshot",
    "BiometricDevice",
    "BiometricTemplate",
    "ComplianceExport",
    "ConsoleUser",
    "Employee",
    "EmployeeTerminalSync",
    "ErpSyncJob",
    "ExportJob",
    "PasswordResetToken",
    "RetentionPolicy",
    "Role",
    "UpdatePackage",
    "UpdateRolloutTask",
    "UserSession",
    "WebhookEndpoint",
]
