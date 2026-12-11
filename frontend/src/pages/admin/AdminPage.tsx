import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserCog,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  ADMIN_AS_OF_UTC,
  assignUserRole,
  createBackupSnapshot,
  createComplianceExport,
  DEFAULT_AUDIT_FILTERS,
  fetchAdminDataset,
  filterAuditLogs,
  getReleaseSummary,
  getVersionMatrix,
  isLastActiveSuperAdmin,
  LICENSE_STATUS,
  rollbackRelease,
  runRestoreCheck,
  setUserStatus,
  stageRelease,
  advanceRelease,
  toApiError,
} from '@/api'
import type {
  AuditFilters,
  AuditLogEntry,
  BackupSnapshot,
  ComplianceExport,
  ComplianceExportFormat,
  ConsoleUser,
  ReleasePackage,
} from '@/api'
import { formatClock, formatDateLabel } from '@/api'
import { useAuth } from '@/store'
import type { Role } from '@/store'

import { AuditPanel } from './AuditPanel'
import { BackupsPanel } from './BackupsPanel'
import { ComplianceExportModal } from './ComplianceExportModal'
import { UpdateCenterPanel } from './UpdateCenterPanel'
import { UserActionModal } from './UserActionModal'
import { UsersPanel } from './UsersPanel'
import { ReasonModal } from '../exports/ReasonModal'
import { tabClass } from './adminStyles'

type TabId = 'users' | 'audit' | 'updates' | 'backups'

interface ToastState {
  tone: 'success' | 'info' | 'warning'
  message: string
}

type UserActionState = { mode: 'role' | 'status'; user: ConsoleUser }
type ReleaseActionState = {
  kind: 'stage' | 'advance' | 'rollback'
  release: ReleasePackage
}
type BackupActionState =
  | { kind: 'create' }
  | { kind: 'check'; backup: BackupSnapshot }

const TABS: readonly {
  id: TabId
  label: string
  icon: typeof UserCog
}[] = [
  { id: 'users', label: 'Users & RBAC', icon: UserCog },
  { id: 'audit', label: 'Audit Logs', icon: FileText },
  { id: 'updates', label: 'Update Center', icon: RefreshCw },
  { id: 'backups', label: 'Backups & Retention', icon: DatabaseBackup },
]

/** toApiError().message is usually useful but can be blank, so never show an empty toast. */
function apiErrorText(error: unknown, fallback: string): string {
  const message = toApiError(error).message?.trim()
  return message || fallback
}

function ToastIcon({
  tone,
  className,
}: {
  tone: ToastState['tone']
  className?: string
}) {
  if (tone === 'warning') return <AlertTriangle className={className} />
  if (tone === 'success') return <CheckCircle2 className={className} />
  return <Info className={className} />
}

export function AdminPage() {
  const { user, can } = useAuth()
  const canManage = can('admin:manage')
  const canExportAudit = can('admin:export')

  const [tab, setTab] = useState<TabId>('users')
  const [users, setUsers] = useState<ConsoleUser[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([])
  const [complianceExports, setComplianceExports] = useState<ComplianceExport[]>(
    [],
  )
  const [releases, setReleases] = useState<ReleasePackage[]>([])
  const [backups, setBackups] = useState<BackupSnapshot[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [filters, setFilters] = useState<AuditFilters>({
    ...DEFAULT_AUDIT_FILTERS,
  })

  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [busyReleaseId, setBusyReleaseId] = useState<string | null>(null)
  const [busyBackupId, setBusyBackupId] = useState<string | null>(null)
  const [busyCompliance, setBusyCompliance] = useState(false)
  /** Synchronous duplicate-submit latch; state flags lag behind rapid double clicks. */
  const inFlightRef = useRef(false)

  const [userAction, setUserAction] = useState<UserActionState | null>(null)
  const [releaseAction, setReleaseAction] =
    useState<ReleaseActionState | null>(null)
  const [backupAction, setBackupAction] =
    useState<BackupActionState | null>(null)
  const [complianceModalOpen, setComplianceModalOpen] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    fetchAdminDataset()
      .then((dataset) => {
        if (cancelled) return
        setUsers(dataset.users)
        setAuditLogs(dataset.auditLogs.filter(Boolean))
        setComplianceExports(dataset.complianceExports)
        setReleases(dataset.releases)
        setBackups(dataset.backups)
        setLoading(false)
      })
      .catch((error) => {
        if (cancelled) return
        setLoadError(
          apiErrorText(
            error,
            'The admin dataset could not be loaded. Check the LAN connection and retry.',
          ),
        )
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 6500)
    return () => window.clearTimeout(timer)
  }, [toast])

  const actor = user
    ? { name: user.displayName, operatorId: user.operatorId, role: user.role }
    : { name: 'Unknown operator', operatorId: 'OP-0000', role: 'auditor' as Role }

  const filteredAudit = useMemo(
    () => filterAuditLogs(auditLogs, filters),
    [auditLogs, filters],
  )

  const activeUsers = users.filter(
    (candidate) => candidate.status === 'active',
  ).length
  const releaseSummary = useMemo(
    () => getReleaseSummary(releases),
    [releases],
  )
  const matrix = useMemo(() => getVersionMatrix(releases), [releases])
  const attentionReleases = releaseSummary.available + releaseSummary.inFlight
  const degradedComponents = matrix.filter((row) => row.status === 'mixed').length

  const updateFilters = (patch: Partial<AuditFilters>) => {
    setFilters((current) => {
      const merged = { ...current, ...patch }
      // Whitespace-only text filters behave like an empty filter.
      const normalize = (value: string) => (value.trim() === '' ? '' : value)
      const next: AuditFilters = {
        query: normalize(merged.query),
        module: merged.module,
        role: merged.role,
        outcome: merged.outcome,
        fromDate: normalize(merged.fromDate),
        toDate: normalize(merged.toDate),
      }
      if (next.fromDate > next.toDate) {
        if (patch.fromDate) next.toDate = patch.fromDate
        else if (patch.toDate) next.fromDate = patch.toDate
      }
      return next
    })
  }

  const prependAudit = (entry: AuditLogEntry) => {
    setAuditLogs((current) => [entry, ...current])
  }

  const handleUserActionConfirm = async ({
    role,
    reason,
  }: {
    role?: Role
    reason: string
  }) => {
    if (!userAction || busyUserId || inFlightRef.current) return
    const trimmedReason = reason.trim()
    if (!trimmedReason) {
      setToast({ tone: 'warning', message: 'A reason is required.' })
      return
    }
    if (userAction.mode === 'role' && !role) {
      setToast({ tone: 'warning', message: 'Select a role before saving.' })
      return
    }
    const nextStatus =
      userAction.user.status === 'active' ? 'disabled' : 'active'
    if (
      userAction.mode === 'status' &&
      nextStatus === 'disabled' &&
      isLastActiveSuperAdmin(users, userAction.user)
    ) {
      setToast({
        tone: 'warning',
        message:
          'This is the last active Super Admin. Assign another administrator before disabling this account.',
      })
      return
    }
    inFlightRef.current = true
    setBusyUserId(userAction.user.id)
    const input = { reason: trimmedReason, actor, atUtc: ADMIN_AS_OF_UTC }

    try {
      if (userAction.mode === 'role' && role) {
        const result = await assignUserRole(userAction.user, role, input)
        setUsers((current) =>
          current.map((candidate) =>
            candidate.id === result.record.id ? result.record : candidate,
          ),
        )
        prependAudit(result.auditEntry)
        setToast({ tone: 'success', message: result.message })
      } else if (userAction.mode === 'status') {
        const result = await setUserStatus(userAction.user, nextStatus, input)
        setUsers((current) =>
          current.map((candidate) =>
            candidate.id === result.record.id ? result.record : candidate,
          ),
        )
        prependAudit(result.auditEntry)
        setToast({ tone: 'success', message: result.message })
      }
    } catch (error) {
      setToast({
        tone: 'warning',
        message: apiErrorText(error, 'The user change could not be saved. Retry.'),
      })
    } finally {
      inFlightRef.current = false
      setBusyUserId(null)
      setUserAction(null)
    }
  }

  const handleComplianceExport = async ({
    format,
    reason,
  }: {
    format: ComplianceExportFormat
    reason: string
  }) => {
    if (busyCompliance || inFlightRef.current) return
    const trimmedReason = reason.trim()
    if (!trimmedReason) {
      setToast({ tone: 'warning', message: 'A reason is required.' })
      return
    }
    if (filteredAudit.length === 0) {
      setToast({
        tone: 'warning',
        message: 'No audit entries match the current filters, so there is nothing to export.',
      })
      return
    }
    inFlightRef.current = true
    setBusyCompliance(true)
    try {
      const result = await createComplianceExport(filteredAudit, filters, {
        format,
        reason: trimmedReason,
        actor,
        atUtc: ADMIN_AS_OF_UTC,
      })
      setComplianceExports((current) => [result.record, ...current])
      prependAudit(result.auditEntry)
      setToast({ tone: 'success', message: result.message })
    } catch (error) {
      setToast({
        tone: 'warning',
        message: apiErrorText(
          error,
          'The compliance export could not be generated. Retry.',
        ),
      })
    } finally {
      inFlightRef.current = false
      setBusyCompliance(false)
      setComplianceModalOpen(false)
    }
  }

  const handleDownloadCompliance = (record: ComplianceExport) => {
    const manifest = [
      'BIOMETRIC LAN CONSOLE — COMPLIANCE EXPORT MANIFEST',
      '=================================================',
      `Export ID      : ${record.id}`,
      `File name      : ${record.fileName}`,
      `Format         : ${record.format.toUpperCase()}`,
      `Records        : ${record.recordCount.toLocaleString('en-IN')}`,
      `Scope          : ${record.scopeSummary}`,
      `Requested by   : ${record.requestedBy}`,
      `Created (UTC)  : ${record.createdAtUtc}`,
      `Audit ref      : ${record.auditRef}`,
      `SHA-256        : ${record.sha256}`,
      `Download path  : ${record.downloadPath}`,
      '',
      'This is a mocked artifact for the demo build. In production the sealed',
      'file is served by the on-premise API and the download is audit-logged.',
    ].join('\n')
    const blob = new Blob([manifest], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${record.id}_manifest.txt`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    setToast({
      tone: 'success',
      message: `Manifest for ${record.fileName} downloaded. The download event is written to the audit trail.`,
    })
  }

  const handleReleaseConfirm = async (reason: string) => {
    if (!releaseAction || busyReleaseId || inFlightRef.current) return
    const trimmedReason = reason.trim()
    if (!trimmedReason) {
      setToast({ tone: 'warning', message: 'A reason is required.' })
      return
    }
    if (trimmedReason.length < 10) {
      setToast({
        tone: 'warning',
        message:
          'Record at least 10 characters for the change window or approval reference.',
      })
      return
    }
    const releaseState = releaseAction.release.state
    const stateAllowsAction =
      releaseAction.kind === 'stage'
        ? releaseState === 'available'
        : releaseAction.kind === 'advance'
          ? releaseState === 'queued' ||
            releaseState === 'downloading' ||
            releaseState === 'verifying'
          : releaseState === 'installed'
    if (!stateAllowsAction) {
      setToast({
        tone: 'warning',
        message:
          'This release is no longer in a state that allows that action. Refresh and review its current state.',
      })
      return
    }
    inFlightRef.current = true
    const input = { reason: trimmedReason, actor, atUtc: ADMIN_AS_OF_UTC }
    setBusyReleaseId(releaseAction.release.id)
    try {
      const result =
        releaseAction.kind === 'stage'
          ? await stageRelease(releaseAction.release, input)
          : releaseAction.kind === 'advance'
            ? await advanceRelease(releaseAction.release, input)
            : await rollbackRelease(releaseAction.release, input)
      setReleases((current) =>
        current.map((candidate) =>
          candidate.id === result.record.id ? result.record : candidate,
        ),
      )
      prependAudit(result.auditEntry)
      setToast({
        tone: releaseAction.kind === 'rollback' ? 'warning' : 'success',
        message: result.message,
      })
    } catch (error) {
      setToast({
        tone: 'warning',
        message: apiErrorText(
          error,
          'The release action could not be completed. Retry.',
        ),
      })
    } finally {
      inFlightRef.current = false
      setBusyReleaseId(null)
      setReleaseAction(null)
    }
  }

  const handleBackupConfirm = async (reason: string) => {
    if (!backupAction || busyBackupId || inFlightRef.current) return
    const trimmedReason = reason.trim()
    if (!trimmedReason) {
      setToast({ tone: 'warning', message: 'A reason is required.' })
      return
    }
    if (trimmedReason.length < 10) {
      setToast({
        tone: 'warning',
        message:
          'Record at least 10 characters for the maintenance window or compliance reference.',
      })
      return
    }
    inFlightRef.current = true
    const input = { reason: trimmedReason, actor, atUtc: ADMIN_AS_OF_UTC }
    setBusyBackupId(
      backupAction.kind === 'create' ? 'create' : backupAction.backup.id,
    )
    try {
      if (backupAction.kind === 'create') {
        const result = await createBackupSnapshot(input)
        setBackups((current) => [result.record, ...current])
        prependAudit(result.auditEntry)
        setToast({ tone: 'success', message: result.message })
      } else {
        const result = await runRestoreCheck(backupAction.backup, input)
        setBackups((current) =>
          current.map((candidate) =>
            candidate.id === result.record.id ? result.record : candidate,
          ),
        )
        prependAudit(result.auditEntry)
        setToast({ tone: 'success', message: result.message })
      }
    } catch (error) {
      setToast({
        tone: 'warning',
        message: apiErrorText(
          error,
          'The backup action could not be completed. Retry.',
        ),
      })
    } finally {
      inFlightRef.current = false
      setBusyBackupId(null)
      setBackupAction(null)
    }
  }

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setToast({ tone: 'info', message: `${label} copied to the clipboard.` })
    } catch {
      setToast({
        tone: 'warning',
        message: `Clipboard access was blocked. Copy ${label} manually from the package row.`,
      })
    }
  }

  const readOnlyMessage = canManage
    ? null
    : user?.role === 'auditor'
      ? 'Read-only · Auditor access can generate sealed compliance exports. User, role, release and backup changes require a Super Admin.'
      : 'Restricted read-only · Your role can inspect administration data. Compliance exports require Auditor or Super Admin. User, role, release and backup changes require a Super Admin.'

  if (loading) {
    return (
      <div className="flex h-full min-h-[400px] items-center justify-center">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[12px] text-slate-500 shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Loading administration, audit and update datasets…
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="space-y-2.5">
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Admin dataset unavailable</p>
            <p className="mt-0.5 text-[11px] text-red-600">{loadError}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((key) => key + 1)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-brand-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    )
  }

  const releaseActionCopy = releaseAction
    ? releaseAction.kind === 'stage'
      ? {
          title: 'Stage release package',
          description: `Move ${releaseAction.release.version} into ${releaseAction.release.stagingTarget}. The package stays queued until the maintenance window.`,
          confirmLabel: 'Stage package',
          danger: false,
        }
      : releaseAction.kind === 'advance'
        ? {
            title: 'Advance rollout',
            description: `Advance ${releaseAction.release.version} to the next rollout state. Signed verification is enforced before installation.`,
            confirmLabel:
              releaseAction.release.state === 'queued'
                ? 'Start download'
                : releaseAction.release.state === 'downloading'
                  ? 'Verify & install'
                  : 'Install release',
            danger: false,
          }
        : {
            title: 'Roll back release',
            description: `Roll ${releaseAction.release.version} back to the previous known-good release on ${releaseAction.release.stagingTarget}. Terminals are re-checked after the rollback.`,
            confirmLabel: 'Roll back',
            danger: true,
          }
    : null

  return (
    <div className="space-y-2.5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Admin &amp; Updates
            </h1>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-brand-700 ring-1 ring-inset ring-brand-100">
              Module 6
            </span>
          </div>
          <p className="mt-0.5 text-[12px] text-slate-500">
            Users, RBAC, immutable audit trail, signed releases and backup
            retention · GEM/2026/B/7906140
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1">
            <UserCog className="h-3 w-3 text-slate-400" />
            <span className="font-medium tabular-nums">{activeUsers}</span> active
            users
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1">
            <FileText className="h-3 w-3 text-slate-400" />
            <span className="font-medium tabular-nums">
              {auditLogs.length.toLocaleString('en-IN')}
            </span>{' '}
            audit events
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 ${
              attentionReleases > 0
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {attentionReleases > 0 ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <ShieldCheck className="h-3 w-3" />
            )}
            {attentionReleases} release tasks
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[9.5px] text-slate-500">
            <ShieldCheck className="h-3 w-3 text-emerald-500" />
            License active · {LICENSE_STATUS.daysRemaining}d
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[9.5px] text-slate-500">
            As of {formatClock(ADMIN_AS_OF_UTC)} IST ·{' '}
            {formatDateLabel(ADMIN_AS_OF_UTC)}
          </span>
        </div>
      </header>

      <nav
        aria-label="Admin module sections"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5"
      >
        <div className="flex flex-wrap items-center gap-1">
          {TABS.map((item) => {
            const Icon = item.icon
            const badge =
              item.id === 'updates'
                ? attentionReleases
                : item.id === 'audit'
                  ? 0
                  : item.id === 'backups'
                    ? backups.filter(
                        (backup) => backup.restoreCheck.status !== 'verified',
                      ).length
                    : 0
            return (
              <button
                key={item.id}
                type="button"
                aria-current={tab === item.id ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={tabClass(tab === item.id)}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
                {badge > 0 && (
                  <span className="rounded-full bg-amber-400/90 px-1 text-[9px] font-bold leading-4 text-amber-950">
                    {badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <span className="text-[9.5px] text-slate-400">
          Audit log immutability and retention policy are enforced server-side
        </span>
      </nav>

      {readOnlyMessage && (
        <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10.5px] text-slate-500">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>{readOnlyMessage}</span>
          {degradedComponents > 0 && (
            <span className="ml-auto shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
              {degradedComponents} mixed-version component
              {degradedComponents === 1 ? '' : 's'}
            </span>
          )}
        </div>
      )}

      {tab === 'users' && (
        <UsersPanel
          users={users}
          canManage={canManage}
          busyUserId={busyUserId}
          onChangeRole={(candidate) =>
            setUserAction({ mode: 'role', user: candidate })
          }
          onToggleStatus={(candidate) =>
            setUserAction({ mode: 'status', user: candidate })
          }
        />
      )}

      {tab === 'audit' && (
        <AuditPanel
          entries={filteredAudit}
          filters={filters}
          complianceExports={complianceExports}
          canExport={canExportAudit}
          onFiltersChange={updateFilters}
          onReset={() => setFilters({ ...DEFAULT_AUDIT_FILTERS })}
          onGenerateExport={() => setComplianceModalOpen(true)}
          onDownloadExport={handleDownloadCompliance}
        />
      )}

      {tab === 'updates' && (
        <UpdateCenterPanel
          releases={releases}
          canManage={canManage}
          busyReleaseId={busyReleaseId}
          onStage={(release) => setReleaseAction({ kind: 'stage', release })}
          onAdvance={(release) =>
            setReleaseAction({ kind: 'advance', release })
          }
          onRollback={(release) =>
            setReleaseAction({ kind: 'rollback', release })
          }
          onCopy={handleCopy}
        />
      )}

      {tab === 'backups' && (
        <BackupsPanel
          backups={backups}
          canManage={canManage}
          busyBackupId={busyBackupId}
          onCreateBackup={() => setBackupAction({ kind: 'create' })}
          onRunRestoreCheck={(backup) =>
            setBackupAction({ kind: 'check', backup })
          }
        />
      )}

      {userAction && (
        <UserActionModal
          mode={userAction.mode}
          user={userAction.user}
          onClose={() => setUserAction(null)}
          onConfirm={handleUserActionConfirm}
        />
      )}

      {complianceModalOpen && (
        <ComplianceExportModal
          filters={filters}
          entryCount={filteredAudit.length}
          onClose={() => setComplianceModalOpen(false)}
          onConfirm={handleComplianceExport}
        />
      )}

      {releaseAction && releaseActionCopy && (
        <ReasonModal
          title={releaseActionCopy.title}
          description={releaseActionCopy.description}
          confirmLabel={releaseActionCopy.confirmLabel}
          placeholder="Record the change window and approval reference (min 10 characters)."
          danger={releaseActionCopy.danger}
          context={[
            {
              label: 'Package',
              value: `${releaseAction.release.version}`,
            },
            {
              label: 'Target',
              value: releaseAction.release.stagingTarget,
            },
            {
              label: 'Checksum',
              value: `${releaseAction.release.sha256.slice(0, 12)}…`,
            },
          ]}
          onClose={() => setReleaseAction(null)}
          onConfirm={handleReleaseConfirm}
        />
      )}

      {backupAction && (
        <ReasonModal
          title={
            backupAction.kind === 'create'
              ? 'Create backup snapshot'
              : 'Run restore check'
          }
          description={
            backupAction.kind === 'create'
              ? 'Capture an encrypted snapshot of the console state into var_data/backups/. A restore check is queued automatically.'
              : `Verify ${backupAction.backup.fileName.split('/').pop()} by restoring manifests and sampling the photo archive.`
          }
          confirmLabel={
            backupAction.kind === 'create' ? 'Create snapshot' : 'Run check'
          }
          placeholder="State the maintenance window or compliance reference (min 10 characters)."
          danger={false}
          context={
            backupAction.kind === 'create'
              ? [
                  { label: 'Target', value: 'var_data/backups/' },
                  { label: 'Encryption', value: 'AES-256 at rest' },
                  { label: 'Retention', value: '30 days' },
                ]
              : [
                  {
                    label: 'Snapshot',
                    value: backupAction.backup.id,
                  },
                  {
                    label: 'Size',
                    value: `${(backupAction.backup.sizeBytes / 1024 ** 3).toFixed(1)} GB`,
                  },
                  {
                    label: 'Current',
                    value: backupAction.backup.restoreCheck.status,
                  },
                ]
          }
          onClose={() => setBackupAction(null)}
          onConfirm={handleBackupConfirm}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-[80] flex max-w-sm items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[11.5px] shadow-lg shadow-slate-900/10 ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-white text-emerald-800'
              : toast.tone === 'warning'
                ? 'border-amber-200 bg-white text-amber-800'
                : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <ToastIcon
            tone={toast.tone}
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              toast.tone === 'success'
                ? 'text-emerald-500'
                : toast.tone === 'warning'
                  ? 'text-amber-500'
                  : 'text-brand-500'
            }`}
          />
          <p className="flex-1 leading-snug">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="shrink-0 rounded text-slate-400 transition hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
