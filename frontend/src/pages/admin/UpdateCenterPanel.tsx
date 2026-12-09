import {
  ArrowUpCircle,
  CheckCircle2,
  Copy,
  PackageOpen,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  Server,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  formatStorageBytes,
  getReleaseSummary,
  getVersionMatrix,
} from '@/api'
import type { ReleaseComponent, ReleasePackage, RolloutState } from '@/api'
import { formatClock, formatDateLabel } from '@/api'

import { COMPONENT_META, ROLLOUT_META } from './adminMeta'
import { AdminPermissionHint } from './AdminPermissionHint'
import {
  chipClass,
  controlClass,
  filterLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
  sectionClass,
} from './adminStyles'

interface UpdateCenterPanelProps {
  releases: readonly ReleasePackage[]
  canManage: boolean
  busyReleaseId: string | null
  onStage: (release: ReleasePackage) => void
  onAdvance: (release: ReleasePackage) => void
  onRollback: (release: ReleasePackage) => void
  onCopy: (value: string, label: string) => void
}

const STATE_FILTERS: readonly { id: RolloutState | 'all'; label: string }[] = [
  { id: 'all', label: 'All states' },
  { id: 'available', label: 'Available' },
  { id: 'queued', label: 'Queued' },
  { id: 'downloading', label: 'Downloading' },
  { id: 'verifying', label: 'Verifying' },
  { id: 'installed', label: 'Installed' },
  { id: 'failed_rolled_back', label: 'Failed / rolled back' },
]

const COMPONENT_FILTERS: readonly {
  id: ReleaseComponent | 'all'
  label: string
}[] = [
  { id: 'all', label: 'All components' },
  { id: 'console', label: 'LAN console' },
  { id: 'edge_agent', label: 'Edge agent' },
  { id: 'face_firmware', label: 'Face firmware' },
  { id: 'fingerprint_firmware', label: 'Fingerprint firmware' },
]

function MatrixStatusChip({
  status,
}: {
  status: ReturnType<typeof getVersionMatrix>[number]['status']
}) {
  const meta: Record<typeof status, { label: string; chip: string }> = {
    current: {
      label: 'Up to date',
      chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    },
    update_ready: {
      label: 'Update ready',
      chip: 'bg-sky-50 text-sky-700 ring-sky-200',
    },
    mixed: {
      label: 'Mixed fleet',
      chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    },
    deploying: {
      label: 'Deploying',
      chip: 'bg-violet-50 text-violet-700 ring-violet-200',
    },
  }
  const item = meta[status]
  return <span className={`${chipClass} ${item.chip}`}>{item.label}</span>
}

export function UpdateCenterPanel({
  releases,
  canManage,
  busyReleaseId,
  onStage,
  onAdvance,
  onRollback,
  onCopy,
}: UpdateCenterPanelProps) {
  const [componentFilter, setComponentFilter] = useState<ReleaseComponent | 'all'>(
    'all',
  )
  const [stateFilter, setStateFilter] = useState<RolloutState | 'all'>('all')

  const matrix = useMemo(() => getVersionMatrix(releases), [releases])
  const summary = useMemo(() => getReleaseSummary(releases), [releases])

  const filtered = useMemo(
    () =>
      releases.filter((release) => {
        if (
          componentFilter !== 'all' &&
          release.component !== componentFilter
        ) {
          return false
        }
        if (stateFilter !== 'all' && release.state !== stateFilter) return false
        return true
      }),
    [releases, componentFilter, stateFilter],
  )

  return (
    <div className="space-y-2.5">
      <section
        aria-label="Version matrix"
        className={`${sectionClass} overflow-hidden`}
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Server className="h-3.5 w-3.5 text-slate-400" />
            <h2 className="text-[12px] font-semibold text-slate-800">
              Version matrix · console &amp; terminals
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] text-slate-500">
            <span className={`${chipClass} bg-sky-50 text-sky-700 ring-sky-200`}>
              {summary.available} available
            </span>
            <span
              className={`${chipClass} bg-violet-50 text-violet-700 ring-violet-200`}
            >
              {summary.inFlight} in flight
            </span>
            <span
              className={`${chipClass} bg-emerald-50 text-emerald-700 ring-emerald-200`}
            >
              {summary.installed} installed
            </span>
            {summary.failed > 0 && (
              <span
                className={`${chipClass} bg-rose-50 text-rose-700 ring-rose-200`}
              >
                {summary.failed} rolled back
              </span>
            )}
          </div>
        </header>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 text-[9px] uppercase tracking-[0.08em] text-slate-400">
                <th className="px-3 py-1.5 font-semibold">Component</th>
                <th className="px-2 py-1.5 font-semibold">Running version</th>
                <th className="px-2 py-1.5 font-semibold">Fleet coverage</th>
                <th className="px-2 py-1.5 font-semibold">Latest package</th>
                <th className="px-2 py-1.5 font-semibold">Status</th>
                <th className="px-3 py-1.5 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrix.map((row) => (
                <tr key={row.component} className="hover:bg-slate-50/60">
                  <td className="px-3 py-1.5">
                    <p className="text-[10.5px] font-semibold text-slate-800">
                      {row.label}
                    </p>
                    <p className="text-[8.5px] text-slate-400">
                      {COMPONENT_META[row.component].label}
                    </p>
                  </td>
                  <td className="px-2 py-1.5 font-mono text-[10px] tabular-nums text-slate-700">
                    {row.consoleVersion ?? row.terminalVersion ?? '—'}
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] tabular-nums text-slate-700">
                        {row.terminalsCurrent}/{row.terminalsTotal}
                      </span>
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                        <span
                          className={`block h-full rounded-full ${
                            row.terminalsCurrent >= row.terminalsTotal
                              ? 'bg-emerald-500'
                              : 'bg-amber-500'
                          }`}
                          style={{
                            width: `${Math.round(
                              (row.terminalsCurrent / row.terminalsTotal) * 100,
                            )}%`,
                          }}
                        />
                      </span>
                    </div>
                  </td>
                  <td className="px-2 py-1.5 font-mono text-[10px] tabular-nums text-slate-700">
                    {row.latestVersion}
                  </td>
                  <td className="px-2 py-1.5">
                    <MatrixStatusChip status={row.status} />
                  </td>
                  <td className="max-w-[240px] px-3 py-1.5 text-[9.5px] text-slate-500">
                    {row.detail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-label="Release packages"
        className={`${sectionClass} overflow-hidden`}
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <PackageOpen className="h-3.5 w-3.5 text-slate-400" />
            <h2 className="text-[12px] font-semibold text-slate-800">
              Signed release packages
            </h2>
            <span className="text-[9.5px] text-slate-400">
              {filtered.length} of {releases.length}
            </span>
          </div>

          <div className="flex flex-wrap items-end gap-1.5">
            <label className="w-40">
              <span className={filterLabelClass}>Component</span>
              <select
                aria-label="Filter by component"
                value={componentFilter}
                onChange={(event) =>
                  setComponentFilter(
                    event.target.value as ReleaseComponent | 'all',
                  )
                }
                className={`${controlClass} mt-0.5`}
              >
                {COMPONENT_FILTERS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="w-40">
              <span className={filterLabelClass}>Rollout state</span>
              <select
                aria-label="Filter by rollout state"
                value={stateFilter}
                onChange={(event) =>
                  setStateFilter(event.target.value as RolloutState | 'all')
                }
                className={`${controlClass} mt-0.5`}
              >
                {STATE_FILTERS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {!canManage && (
              <AdminPermissionHint text="Rollout actions · Super Admin" />
            )}
          </div>
        </header>

        <ul className="divide-y divide-slate-100">
          {filtered.map((release) => {
            const meta = ROLLOUT_META[release.state]
            const busy = busyReleaseId === release.id
            const canStage = release.state === 'available'
            const canAdvance =
              release.state === 'queued' ||
              release.state === 'downloading' ||
              release.state === 'verifying'
            return (
              <li key={release.id} className="px-3 py-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`${chipClass} ${COMPONENT_META[release.component].chip}`}
                      >
                        {COMPONENT_META[release.component].label}
                      </span>
                      <span className="font-mono text-[12px] font-semibold tabular-nums text-slate-800">
                        {release.version}
                      </span>
                      <span className={`${chipClass} ${meta.chip}`}>
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${meta.dot}`}
                        />
                        {meta.label}
                      </span>
                      <span
                        className={`${chipClass} ${
                          release.signature === 'verified'
                            ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                            : 'bg-rose-50 text-rose-700 ring-rose-200'
                        }`}
                      >
                        {release.signature === 'verified' ? (
                          <ShieldCheck className="h-2.5 w-2.5" />
                        ) : (
                          <ShieldAlert className="h-2.5 w-2.5" />
                        )}
                        {release.signature === 'verified'
                          ? 'Signature verified'
                          : 'Signature failed'}
                      </span>
                    </div>

                    <p className="mt-0.5 text-[9.5px] text-slate-500">
                      Released {formatDateLabel(`${release.releaseDate}T00:00:00Z`)}{' '}
                      · {release.targetScope} · Staging:{' '}
                      {release.stagingTarget} ·{' '}
                      {formatStorageBytes(release.sizeBytes)}
                    </p>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[9px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <span className="font-semibold uppercase tracking-[0.08em] text-slate-400">
                          SHA-256
                        </span>
                        <code className="max-w-[280px] truncate font-mono text-[8.5px] text-slate-500">
                          {release.sha256}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            onCopy(release.sha256, `${release.version} checksum`)
                          }
                          className="inline-flex h-4 w-4 items-center justify-center rounded text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                          aria-label={`Copy checksum for ${release.component} ${release.version}`}
                        >
                          <Copy className="h-2.5 w-2.5" />
                        </button>
                      </span>
                      {release.stagedAtUtc && (
                        <span className="font-mono tabular-nums">
                          staged {formatClock(release.stagedAtUtc)} IST
                        </span>
                      )}
                      {release.installedAtUtc && (
                        <span className="inline-flex items-center gap-1 text-emerald-600">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          installed {formatClock(release.installedAtUtc)} IST
                        </span>
                      )}
                    </div>

                    {release.state !== 'available' &&
                      release.state !== 'installed' &&
                      release.state !== 'failed_rolled_back' && (
                        <div className="mt-1 flex items-center gap-1.5">
                          <span className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-200">
                            <span
                              className="block h-full rounded-full bg-brand-500 transition-all"
                              style={{ width: `${release.progressPct}%` }}
                            />
                          </span>
                          <span className="text-[8.5px] font-medium tabular-nums text-slate-500">
                            {release.progressPct}%
                          </span>
                        </div>
                      )}

                    <details className="group mt-1">
                      <summary className="cursor-pointer list-none text-[9px] font-medium text-brand-700 hover:text-brand-800">
                        Changelog · {release.changelog.length} items ·{' '}
                        <span className="text-slate-500 group-open:hidden">
                          show
                        </span>
                        <span className="hidden text-slate-500 group-open:inline">
                          hide
                        </span>
                      </summary>
                      <ul className="mt-1 space-y-0.5 border-l-2 border-slate-200 pl-2">
                        {release.changelog.map((item) => (
                          <li
                            key={item}
                            className="text-[9px] leading-snug text-slate-500"
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                    </details>

                    <p className="mt-1 text-[9px] italic text-slate-400">
                      {release.notes}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1">
                    {canStage && (
                      <button
                        type="button"
                        disabled={!canManage || busy}
                        onClick={() => onStage(release)}
                        className={primaryButtonClass}
                        title={
                          canManage
                            ? 'Stage this package to its target ring'
                            : 'Super Admin access is required'
                        }
                      >
                        <ArrowUpCircle className="h-3.5 w-3.5" />
                        {busy ? 'Staging…' : 'Stage'}
                      </button>
                    )}
                    {canAdvance && (
                      <button
                        type="button"
                        disabled={!canManage || busy}
                        onClick={() => onAdvance(release)}
                        className={primaryButtonClass}
                        title={
                          canManage
                            ? 'Advance the rollout to the next state'
                            : 'Super Admin access is required'
                        }
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {busy
                          ? 'Working…'
                          : release.state === 'queued'
                            ? 'Start download'
                            : release.state === 'downloading'
                              ? 'Verify package'
                              : 'Install'}
                      </button>
                    )}
                    {release.state === 'installed' && (
                      <button
                        type="button"
                        disabled={!canManage || busy}
                        onClick={() => onRollback(release)}
                        className={secondaryButtonClass}
                        title={
                          canManage
                            ? 'Roll back to the previous known-good release'
                            : 'Super Admin access is required'
                        }
                      >
                        <RotateCcw className="h-3 w-3" />
                        Roll back
                      </button>
                    )}
                    {release.state === 'failed_rolled_back' && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[9.5px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
                        <ShieldAlert className="h-3 w-3" />
                        Rolled back · known-good active
                      </span>
                    )}
                    {!canStage && !canAdvance && release.state === 'installed' && (
                      <span className="text-[8.5px] text-slate-400">
                        Awaiting fleet ack
                      </span>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
          {filtered.length === 0 && (
            <li className="px-3 py-6 text-center text-[11px] text-slate-500">
              No packages match the current filters.
            </li>
          )}
        </ul>

        <footer className="border-t border-slate-200 bg-slate-50/60 px-3 py-1.5 text-[9px] text-slate-500">
          Packages are mirrored from the LAN package cache and verified against
          the vendor SHA-256 manifest before installation. Air-gapped build — no
          internet egress.
        </footer>
      </section>
    </div>
  )
}
