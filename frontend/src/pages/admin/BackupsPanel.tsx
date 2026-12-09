import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  HardDrive,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'

import {
  BACKUP_ROOT,
  formatStorageBytes,
  getBackupSummary,
  LICENSE_STATUS,
  RETENTION_RULES,
} from '@/api'
import type { BackupSnapshot, BackupKind } from '@/api'
import { formatClock, formatDateLabel } from '@/api'

import { RESTORE_META } from './adminMeta'
import { AdminPermissionHint } from './AdminPermissionHint'
import {
  chipClass,
  primaryButtonClass,
  secondaryButtonClass,
  sectionClass,
} from './adminStyles'

interface BackupsPanelProps {
  backups: readonly BackupSnapshot[]
  canManage: boolean
  busyBackupId: string | null
  onCreateBackup: () => void
  onRunRestoreCheck: (backup: BackupSnapshot) => void
}

const KIND_LABELS: Record<BackupKind, string> = {
  scheduled: 'Scheduled',
  manual: 'Manual',
  pre_restore: 'Pre-restore',
}

export function BackupsPanel({
  backups,
  canManage,
  busyBackupId,
  onCreateBackup,
  onRunRestoreCheck,
}: BackupsPanelProps) {
  const summary = getBackupSummary(backups)
  const usedPct = Math.min(
    100,
    Math.round((summary.usedBytes / summary.volumeBytes) * 100),
  )

  return (
    <div className="space-y-2.5">
      <div className="grid gap-2.5 xl:grid-cols-[1.35fr_1fr]">
        <section
          aria-label="Backup snapshots"
          className={`${sectionClass} overflow-hidden`}
        >
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-slate-400" />
              <div>
                <h2 className="text-[12px] font-semibold text-slate-800">
                  LAN backup snapshots
                </h2>
                <p className="font-mono text-[9px] text-slate-400">
                  {BACKUP_ROOT}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`${chipClass} bg-emerald-50 text-emerald-700 ring-emerald-200`}>
                {summary.verified} verified
              </span>
              {summary.pending > 0 && (
                <span className={`${chipClass} bg-sky-50 text-sky-700 ring-sky-200`}>
                  {summary.pending} pending
                </span>
              )}
              {summary.failed > 0 && (
                <span className={`${chipClass} bg-rose-50 text-rose-700 ring-rose-200`}>
                  {summary.failed} failed
                </span>
              )}
              <button
                type="button"
                disabled={!canManage}
                onClick={onCreateBackup}
                className={primaryButtonClass}
                title={
                  canManage
                    ? 'Create an encrypted manual snapshot'
                    : 'Super Admin access is required'
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Create snapshot
              </button>
              {!canManage && <AdminPermissionHint />}
            </div>
          </header>

          <div className="border-b border-slate-200 bg-slate-50/60 px-3 py-1.5">
            <div className="flex items-center justify-between text-[9px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <HardDrive className="h-2.5 w-2.5 text-slate-400" />
                BACKUP-VOL-01 · encrypted
              </span>
              <span className="tabular-nums">
                {formatStorageBytes(summary.usedBytes)} used ·{' '}
                {formatStorageBytes(summary.freeBytes)} free of{' '}
                {formatStorageBytes(summary.volumeBytes)}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <span
                className="block h-full rounded-full bg-brand-500"
                style={{ width: `${usedPct}%` }}
              />
            </div>
          </div>

          <div className="max-h-[300px] overflow-auto">
            <table className="min-w-full border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-slate-50">
                <tr className="text-[9px] uppercase tracking-[0.08em] text-slate-400">
                  <th className="px-3 py-1.5 font-semibold">Snapshot</th>
                  <th className="px-2 py-1.5 font-semibold">Created</th>
                  <th className="px-2 py-1.5 font-semibold">Size / retention</th>
                  <th className="px-2 py-1.5 font-semibold">Restore check</th>
                  <th className="px-3 py-1.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((backup) => {
                  const restore = RESTORE_META[backup.restoreCheck.status]
                  const busy = busyBackupId === backup.id
                  return (
                    <tr key={backup.id} className="align-top hover:bg-slate-50/60">
                      <td className="px-3 py-1.5">
                        <p className="max-w-[240px] truncate font-mono text-[9px] text-slate-700">
                          {backup.fileName.split('/').pop()}
                        </p>
                        <p className="text-[8.5px] text-slate-400">
                          {KIND_LABELS[backup.kind]} · {backup.id} ·{' '}
                          {backup.encrypted ? 'AES-256' : 'plain'}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[9px]">
                        <span className="block text-slate-700">
                          {formatDateLabel(backup.createdAtUtc)}
                        </span>
                        <span className="block font-mono tabular-nums text-slate-400">
                          {formatClock(backup.createdAtUtc)} IST
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-[9px]">
                        <span className="block tabular-nums text-slate-700">
                          {formatStorageBytes(backup.sizeBytes)}
                        </span>
                        <span className="block text-slate-400">
                          {backup.retentionDays}d · expires{' '}
                          {formatDateLabel(backup.expiresAtUtc)}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">
                        <span className={`${chipClass} ${restore.chip}`}>
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${restore.dot}`}
                          />
                          {restore.label}
                        </span>
                        <p className="mt-0.5 max-w-[190px] text-[8.5px] leading-snug text-slate-400">
                          {backup.restoreCheck.checkedAtUtc
                            ? `${formatDateLabel(backup.restoreCheck.checkedAtUtc)} · ${backup.restoreCheck.durationSec}s`
                            : 'Not yet verified'}
                        </p>
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <button
                          type="button"
                          disabled={!canManage || busy}
                          onClick={() => onRunRestoreCheck(backup)}
                          className={secondaryButtonClass}
                          title={
                            canManage
                              ? 'Run a restore integrity check'
                              : 'Super Admin access is required'
                          }
                        >
                          <RefreshCw className="h-3 w-3" />
                          {busy ? 'Checking…' : 'Restore check'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <footer className="border-t border-slate-200 bg-slate-50/60 px-3 py-1.5 text-[9px] text-slate-500">
            Last snapshot{' '}
            {summary.lastBackupAtUtc ? formatDateLabel(summary.lastBackupAtUtc) : '—'}{' '}
            · Last restore verification{' '}
            {summary.lastCheckAtUtc ? formatDateLabel(summary.lastCheckAtUtc) : '—'} ·
            Nightly encrypted snapshots retain raw punch photos, attendance and
            audit segments.
          </footer>
        </section>

        <section
          aria-label="License and support"
          className={`${sectionClass} overflow-hidden`}
        >
          <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              <h2 className="text-[12px] font-semibold text-slate-800">
                License &amp; support
              </h2>
            </div>
            <span className={`${chipClass} bg-emerald-50 text-emerald-700 ring-emerald-200`}>
              Active · {LICENSE_STATUS.termYears}-year
            </span>
          </header>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-3 py-2">
            <div className="col-span-2">
              <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Product
              </dt>
              <dd className="text-[10px] font-medium text-slate-700">
                {LICENSE_STATUS.product}
              </dd>
            </div>
            <div>
              <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Bid / contract
              </dt>
              <dd className="font-mono text-[9px] text-slate-700">
                {LICENSE_STATUS.bidNo}
                <span className="block text-[8.5px] text-slate-400">
                  {LICENSE_STATUS.contractRef}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                License key
              </dt>
              <dd className="font-mono text-[9px] text-slate-700">
                {LICENSE_STATUS.licenseKeyMasked}
              </dd>
            </div>
            <div>
              <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Term
              </dt>
              <dd className="text-[9px] text-slate-700">
                {LICENSE_STATUS.startDate} → {LICENSE_STATUS.endDate}
                <span className="block text-[8.5px] text-emerald-600">
                  {LICENSE_STATUS.daysRemaining} days remaining
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Support tier
              </dt>
              <dd className="text-[9px] text-slate-700">
                {LICENSE_STATUS.supportTier}
                <span className="block text-[8.5px] text-slate-400">
                  {LICENSE_STATUS.sla}
                </span>
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Coverage
              </dt>
              <dd className="text-[9px] text-slate-600">
                {LICENSE_STATUS.coveredTerminals} terminals ·{' '}
                {LICENSE_STATUS.coveredTemplates} templates ·{' '}
                {LICENSE_STATUS.coveredLogs}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Renewal
              </dt>
              <dd className="text-[9px] text-slate-600">
                {LICENSE_STATUS.renewalStatus}
              </dd>
            </div>
          </dl>

          <div className="mx-3 mb-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 py-1.5 text-[9px] text-emerald-800">
            <p className="flex items-center gap-1 font-semibold">
              <CheckCircle2 className="h-3 w-3" />
              3-year lifecycle compliance active
            </p>
            <p className="mt-0.5 text-emerald-700/80">
              {LICENSE_STATUS.compliance} · {LICENSE_STATUS.storageIncluded}
            </p>
          </div>
        </section>
      </div>

      <section
        aria-label="Retention rules"
        className={`${sectionClass} overflow-hidden`}
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            <h2 className="text-[12px] font-semibold text-slate-800">
              Retention &amp; archival policy
            </h2>
            <span className="text-[9.5px] text-slate-400">
              150,000+ attendance logs · 5,000+ audit logs · raw punch photos ·
              3-year lifecycle
            </span>
          </div>
          <span className={`${chipClass} bg-slate-100 text-slate-600 ring-slate-200`}>
            <Lock className="h-2.5 w-2.5" />
            Policy enforced by the retention job
          </span>
        </header>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 text-[9px] uppercase tracking-[0.08em] text-slate-400">
                <th className="px-3 py-1.5 font-semibold">Data class</th>
                <th className="px-2 py-1.5 font-semibold">Volume</th>
                <th className="px-2 py-1.5 font-semibold">Active window</th>
                <th className="px-2 py-1.5 font-semibold">Archive</th>
                <th className="px-2 py-1.5 font-semibold">Tier</th>
                <th className="px-3 py-1.5 font-semibold">Purge / hold</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {RETENTION_RULES.map((rule) => (
                <tr key={rule.id} className="align-top hover:bg-slate-50/60">
                  <td className="px-3 py-1.5">
                    <p className="text-[10.5px] font-medium text-slate-800">
                      {rule.dataClass}
                    </p>
                    <p className="text-[8.5px] text-slate-400">{rule.sizeLabel}</p>
                  </td>
                  <td className="px-2 py-1.5 text-[9.5px] text-slate-600">
                    {rule.volume}
                  </td>
                  <td className="px-2 py-1.5 text-[9.5px] text-slate-600">
                    {rule.activeWindow}
                  </td>
                  <td className="px-2 py-1.5 text-[9.5px] text-slate-600">
                    {rule.archiveWindow}
                  </td>
                  <td className="px-2 py-1.5 text-[9.5px] text-slate-500">
                    {rule.archiveTier}
                  </td>
                  <td className="px-3 py-1.5">
                    <p className="max-w-[280px] text-[9px] leading-snug text-slate-500">
                      {rule.purge}
                    </p>
                    {rule.legalHold ? (
                      <span className={`${chipClass} mt-0.5 bg-amber-50 text-amber-800 ring-amber-200`}>
                        <Lock className="h-2.5 w-2.5" />
                        Legal hold
                      </span>
                    ) : (
                      <span className={`${chipClass} mt-0.5 bg-slate-100 text-slate-500 ring-slate-200`}>
                        No hold
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50/60 px-3 py-1.5 text-[9px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <AlertTriangle className="h-2.5 w-2.5 text-amber-500" />
            Purges require a two-person approval and are recorded in the audit
            log.
          </span>
          <span className="text-slate-400">
            Offline archive replica is refreshed weekly.
          </span>
        </footer>
      </section>
    </div>
  )
}
