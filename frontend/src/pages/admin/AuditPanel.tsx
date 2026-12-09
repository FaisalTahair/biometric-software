import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileCheck2,
  FileText,
  Lock,
  Search,
  ShieldAlert,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import {
  ACTOR_ROLE_LABELS,
  ADMIN_AUDIT_PAGE_SIZE,
  ADMIN_ROLE_LABELS,
  formatStorageBytes,
  getAuditSummary,
  paginate,
} from '@/api'
import type {
  AuditFilters,
  AuditLogEntry,
  AuditModule,
  AuditOutcome,
  ComplianceExport,
} from '@/api'
import { formatClock, formatDateLabel } from '@/api'

import { AUDIT_OUTCOME_META } from './adminMeta'
import { AdminPermissionHint } from './AdminPermissionHint'
import {
  chipClass,
  controlClass,
  filterLabelClass,
  pagerButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
  sectionClass,
} from './adminStyles'

interface AuditPanelProps {
  entries: readonly AuditLogEntry[]
  filters: AuditFilters
  complianceExports: readonly ComplianceExport[]
  canExport: boolean
  onFiltersChange: (patch: Partial<AuditFilters>) => void
  onReset: () => void
  onGenerateExport: () => void
  onDownloadExport: (record: ComplianceExport) => void
}

const MODULE_OPTIONS: readonly { id: AuditModule | 'all'; label: string }[] = [
  { id: 'all', label: 'All modules' },
  { id: 'auth', label: 'Authentication' },
  { id: 'users', label: 'Users' },
  { id: 'roles', label: 'Roles' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'employees', label: 'Employees' },
  { id: 'devices', label: 'Devices' },
  { id: 'exports', label: 'Exports' },
  { id: 'integrations', label: 'Integrations' },
  { id: 'updates', label: 'Updates' },
  { id: 'backups', label: 'Backups' },
  { id: 'system', label: 'System' },
]

const OUTCOME_OPTIONS: readonly { id: AuditOutcome | 'all'; label: string }[] = [
  { id: 'all', label: 'All outcomes' },
  { id: 'success', label: 'Success' },
  { id: 'denied', label: 'Denied' },
  { id: 'failed', label: 'Failed' },
]

const ROLE_OPTIONS = [
  { id: 'all' as const, label: 'All roles' },
  ...Object.entries(ACTOR_ROLE_LABELS).map(([id, label]) => ({
    id: id as keyof typeof ACTOR_ROLE_LABELS,
    label,
  })),
]

export function AuditPanel({
  entries,
  filters,
  complianceExports,
  canExport,
  onFiltersChange,
  onReset,
  onGenerateExport,
  onDownloadExport,
}: AuditPanelProps) {
  const [page, setPage] = useState(1)

  const summary = useMemo(() => getAuditSummary(entries), [entries])
  const pageWindow = useMemo(
    () => paginate(entries, page, ADMIN_AUDIT_PAGE_SIZE),
    [entries, page],
  )

  useEffect(() => {
    if (page !== pageWindow.page) setPage(pageWindow.page)
  }, [page, pageWindow.page])

  return (
    <div className="space-y-2.5">
      <section
        aria-label="Audit log"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <header className="border-b border-slate-200 px-3 py-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-slate-400" />
                <h2 className="text-[12px] font-semibold text-slate-800">
                  Immutable management &amp; audit trail
                </h2>
                <span className={`${chipClass} bg-slate-100 text-slate-600 ring-slate-200`}>
                  {summary.total.toLocaleString('en-IN')} in range
                </span>
              </div>
              <p className="mt-0.5 text-[9.5px] text-slate-500">
                Append-only WORM log · {summary.last24h} events in the last 24h ·{' '}
                {summary.failed} failed · {summary.denied} denied ·{' '}
                {summary.sensitive} with audit reasons
              </p>
            </div>

            <button
              type="button"
              onClick={onGenerateExport}
              disabled={!canExport || entries.length === 0}
              className={primaryButtonClass}
              title={
                !canExport
                  ? 'Auditor or Super Admin access is required to generate compliance exports'
                  : 'Generate a sealed compliance export of this filtered range'
              }
            >
              <Download className="h-3.5 w-3.5" />
              Compliance export
            </button>
            {!canExport && (
              <AdminPermissionHint text="Export · Auditor or Super Admin" />
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-end gap-1.5">
            <label className="relative min-w-[180px] flex-1">
              <span className={filterLabelClass}>Search</span>
              <Search className="pointer-events-none absolute left-1.5 top-[26px] h-3 w-3 text-slate-400" />
              <input
                type="search"
                value={filters.query}
                onChange={(event) => onFiltersChange({ query: event.target.value })}
                placeholder="Actor, action, target, reason, audit ID"
                className="mt-0.5 h-7 w-full rounded-md border border-slate-300 bg-white pl-6 pr-2 text-[11px] text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </label>

            <label className="w-32">
              <span className={filterLabelClass}>Module</span>
              <select
                aria-label="Filter by module"
                value={filters.module}
                onChange={(event) =>
                  onFiltersChange({ module: event.target.value as AuditModule | 'all' })
                }
                className={`${controlClass} mt-0.5`}
              >
                {MODULE_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="w-36">
              <span className={filterLabelClass}>Actor role</span>
              <select
                aria-label="Filter by actor role"
                value={filters.role}
                onChange={(event) =>
                  onFiltersChange({
                    role: event.target.value as AuditFilters['role'],
                  })
                }
                className={`${controlClass} mt-0.5`}
              >
                {ROLE_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="w-28">
              <span className={filterLabelClass}>Outcome</span>
              <select
                aria-label="Filter by outcome"
                value={filters.outcome}
                onChange={(event) =>
                  onFiltersChange({ outcome: event.target.value as AuditOutcome | 'all' })
                }
                className={`${controlClass} mt-0.5`}
              >
                {OUTCOME_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="w-[118px]">
              <span className={filterLabelClass}>From</span>
              <input
                type="date"
                value={filters.fromDate}
                onChange={(event) => onFiltersChange({ fromDate: event.target.value })}
                className={`${controlClass} mt-0.5`}
              />
            </label>

            <label className="w-[118px]">
              <span className={filterLabelClass}>To</span>
              <input
                type="date"
                value={filters.toDate}
                onChange={(event) => onFiltersChange({ toDate: event.target.value })}
                className={`${controlClass} mt-0.5`}
              />
            </label>

            <button
              type="button"
              onClick={onReset}
              className={`${secondaryButtonClass} h-7`}
            >
              Reset
            </button>
          </div>
        </header>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 text-[9px] uppercase tracking-[0.08em] text-slate-400">
                <th className="px-3 py-1.5 font-semibold">Timestamp (IST)</th>
                <th className="px-2 py-1.5 font-semibold">Actor</th>
                <th className="px-2 py-1.5 font-semibold">Action</th>
                <th className="px-2 py-1.5 font-semibold">Target resource</th>
                <th className="px-2 py-1.5 font-semibold">Outcome</th>
                <th className="px-3 py-1.5 font-semibold">Audit reason / seal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageWindow.rows.map((entry) => {
                const outcome = AUDIT_OUTCOME_META[entry.outcome]
                return (
                  <tr key={entry.id} className="align-top hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-3 py-1.5 text-[9.5px]">
                      <span className="block font-mono tabular-nums text-slate-700">
                        {formatDateLabel(entry.timestampUtc)}
                      </span>
                      <span className="block font-mono tabular-nums text-slate-400">
                        {formatClock(entry.timestampUtc)} · {entry.id}
                      </span>
                    </td>
                    <td className="px-2 py-1.5">
                      <p className="text-[10.5px] font-medium text-slate-800">
                        {entry.actorName}
                      </p>
                      <p className="text-[9px] text-slate-500">
                        {entry.actorOperatorId} ·{' '}
                        {entry.actorRole === 'system'
                          ? 'System'
                          : ADMIN_ROLE_LABELS[entry.actorRole]}
                      </p>
                      <p className="font-mono text-[8.5px] text-slate-400">
                        {entry.sourceIp}
                      </p>
                    </td>
                    <td className="px-2 py-1.5">
                      <p className="text-[10.5px] text-slate-700">
                        {entry.actionLabel}
                      </p>
                      <p className="font-mono text-[8.5px] text-slate-400">
                        {entry.action} · {entry.module}
                      </p>
                    </td>
                    <td className="max-w-[220px] px-2 py-1.5">
                      <p className="truncate text-[9.5px] text-slate-600">
                        {entry.targetResource}
                      </p>
                    </td>
                    <td className="px-2 py-1.5">
                      <span className={`${chipClass} ${outcome.chip}`}>
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${outcome.dot}`}
                        />
                        {outcome.label}
                      </span>
                    </td>
                    <td className="px-3 py-1.5">
                      <p className="max-w-[260px] truncate text-[9.5px] text-slate-600">
                        {entry.reason ?? '—'}
                      </p>
                      <p className="font-mono text-[8.5px] text-slate-400">
                        sha256:{entry.checksum}
                      </p>
                    </td>
                  </tr>
                )
              })}
              {pageWindow.rows.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-8 text-center text-[11px] text-slate-500"
                  >
                    No audit entries match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-3 py-1.5 text-[9.5px] text-slate-500">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5 ring-1 ring-inset ring-slate-200">
              <Lock className="h-2.5 w-2.5 text-emerald-500" />
              Chain head verified
            </span>
            <span className="font-mono text-[8.5px] text-slate-400">
              {summary.newestUtc ? `newest ${formatDateLabel(summary.newestUtc)}` : '—'}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="mr-1 tabular-nums">
              {pageWindow.from}–{pageWindow.to} of {pageWindow.total}
            </span>
            <button
              type="button"
              aria-label="Previous page"
              disabled={pageWindow.page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className={pagerButtonClass(pageWindow.page <= 1)}
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <span className="px-1 text-[10px] font-medium tabular-nums text-slate-600">
              Page {pageWindow.page} / {pageWindow.pageCount}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={pageWindow.page >= pageWindow.pageCount}
              onClick={() =>
                setPage((current) => Math.min(pageWindow.pageCount, current + 1))
              }
              className={pagerButtonClass(pageWindow.page >= pageWindow.pageCount)}
            >
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </footer>
      </section>

      <section
        aria-label="Compliance exports"
        className={`${sectionClass} overflow-hidden`}
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <FileCheck2 className="h-3.5 w-3.5 text-slate-400" />
            <h2 className="text-[12px] font-semibold text-slate-800">
              Sealed compliance exports
            </h2>
            <span className="text-[9.5px] text-slate-400">
              SHA-256 manifest · audit-logged downloads
            </span>
          </div>
          <span className={`${chipClass} bg-slate-100 text-slate-600 ring-slate-200`}>
            <ShieldAlert className="h-2.5 w-2.5" />
            Retained 3 years
          </span>
        </header>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 text-[9px] uppercase tracking-[0.08em] text-slate-400">
                <th className="px-3 py-1.5 font-semibold">Export</th>
                <th className="px-2 py-1.5 font-semibold">Scope</th>
                <th className="px-2 py-1.5 font-semibold">Records</th>
                <th className="px-2 py-1.5 font-semibold">Requested by</th>
                <th className="px-2 py-1.5 font-semibold">Sealed</th>
                <th className="px-3 py-1.5 text-right font-semibold">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {complianceExports.map((record) => (
                <tr key={record.id} className="align-top hover:bg-slate-50/60">
                  <td className="px-3 py-1.5">
                    <p className="text-[10.5px] font-medium text-slate-800">
                      {record.fileName}
                    </p>
                    <p className="font-mono text-[8.5px] text-slate-400">
                      {record.id} · {record.format.toUpperCase()} ·{' '}
                      {formatStorageBytes(record.sizeBytes)}
                    </p>
                  </td>
                  <td className="max-w-[240px] px-2 py-1.5">
                    <p className="truncate text-[9.5px] text-slate-600">
                      {record.scopeSummary}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-[9.5px] tabular-nums text-slate-600">
                    {record.recordCount.toLocaleString('en-IN')}
                  </td>
                  <td className="px-2 py-1.5 text-[9.5px] text-slate-600">
                    {record.requestedBy}
                  </td>
                  <td className="px-2 py-1.5 text-[9.5px]">
                    <span className="block text-slate-700">
                      {formatDateLabel(record.createdAtUtc)}
                    </span>
                    <span className="block font-mono tabular-nums text-slate-400">
                      {formatClock(record.createdAtUtc)} IST
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    <button
                      type="button"
                      onClick={() => onDownloadExport(record)}
                      className={secondaryButtonClass}
                    >
                      <Download className="h-3 w-3" />
                      Manifest
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
