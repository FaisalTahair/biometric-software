import {
  Fingerprint,
  Pause,
  Play,
  ScanFace,
  Search,
  SearchX,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  DEFAULT_PUNCH_FILTERS,
  TERMINALS,
  filterPunches,
  formatClock,
} from '@/api'
import type {
  Punch,
  PunchFeedFilters,
  ShiftCode,
  VerificationStatus,
} from '@/api'

const GRID =
  'grid min-w-[560px] grid-cols-[58px_minmax(0,1fr)_72px_104px_38px_80px] items-center gap-2'

const VERIFICATION_META: Record<
  VerificationStatus,
  { label: string; className: string }
> = {
  verified: {
    label: 'Verified',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  manual_override: {
    label: 'Manual',
    className: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  failed: {
    label: 'Failed',
    className: 'bg-red-50 text-red-700 ring-red-200',
  },
  pending: {
    label: 'Pending',
    className: 'bg-slate-100 text-slate-600 ring-slate-200',
  },
}

const isShiftFilter = (value: string): value is ShiftCode | 'all' =>
  value === 'all' || value === 'A' || value === 'B' || value === 'C'

const isStatusFilter = (value: string): value is VerificationStatus | 'all' =>
  value === 'all' ||
  value === 'verified' ||
  value === 'manual_override' ||
  value === 'failed' ||
  value === 'pending'

interface LivePunchFeedProps {
  punches: readonly Punch[]
  loading: boolean
  paused: boolean
  onTogglePause: () => void
  onSelectPunch: (punch: Punch) => void
}

export function LivePunchFeed({
  punches,
  loading,
  paused,
  onTogglePause,
  onSelectPunch,
}: LivePunchFeedProps) {
  const [filters, setFilters] = useState<PunchFeedFilters>(DEFAULT_PUNCH_FILTERS)

  const visible = useMemo(() => filterPunches(punches, filters), [punches, filters])

  const updateFilter = <K extends keyof PunchFeedFilters>(
    key: K,
    value: PunchFeedFilters[K],
  ) => {
    setFilters((current) => ({ ...current, [key]: value }))
  }

  const isFiltered =
    filters.terminalId !== 'all' ||
    filters.shift !== 'all' ||
    filters.status !== 'all' ||
    filters.query.trim().length > 0

  return (
    <section className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm xl:h-[460px]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-[13px] font-semibold text-slate-900">
            Live Punch Feed
          </h2>
          {paused ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-slate-500 ring-1 ring-inset ring-slate-200">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
              Paused
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </span>
              Live
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden text-[10.5px] text-slate-400 md:inline">
            {visible.length} of {punches.length}
          </span>
          <button
            type="button"
            onClick={onTogglePause}
            aria-pressed={paused}
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition ${
              paused
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {paused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50/70 px-3 py-2">
        <select
          aria-label="Filter by terminal"
          value={filters.terminalId}
          onChange={(event) => {
            const value = event.target.value
            const valid =
              value === 'all' || TERMINALS.some((terminal) => terminal.id === value)
            updateFilter('terminalId', valid ? value : 'all')
          }}
          className="h-7 max-w-[172px] rounded-md border border-slate-300 bg-white px-1.5 text-[11px] text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
        >
          <option value="all">All terminals</option>
          {TERMINALS.map((terminal) => (
            <option key={terminal.id} value={terminal.id}>
              {terminal.id} · {terminal.name}
              {terminal.status === 'offline' ? ' (offline)' : ''}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by shift"
          value={filters.shift}
          onChange={(event) => {
            const value = event.target.value
            updateFilter('shift', isShiftFilter(value) ? value : 'all')
          }}
          className="h-7 w-[96px] rounded-md border border-slate-300 bg-white px-1.5 text-[11px] text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
        >
          <option value="all">All shifts</option>
          <option value="A">Shift A</option>
          <option value="B">Shift B</option>
          <option value="C">Shift C</option>
        </select>

        <select
          aria-label="Filter by verification status"
          value={filters.status}
          onChange={(event) => {
            const value = event.target.value
            updateFilter('status', isStatusFilter(value) ? value : 'all')
          }}
          className="h-7 w-[116px] rounded-md border border-slate-300 bg-white px-1.5 text-[11px] text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
        >
          <option value="all">All statuses</option>
          <option value="verified">Verified</option>
          <option value="manual_override">Manual</option>
          <option value="failed">Failed</option>
          <option value="pending">Pending</option>
        </select>

        <div className="relative min-w-[132px] flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.query}
            onChange={(event) => updateFilter('query', event.target.value)}
            onBlur={(event) => updateFilter('query', event.target.value.trim())}
            placeholder="Name, code, terminal…"
            aria-label="Search punches"
            className="h-7 w-full rounded-md border border-slate-300 bg-white pl-[26px] pr-2 text-[11px] text-slate-700 outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div
          className={`${GRID} sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400`}
        >
          <span>Time</span>
          <span>Employee</span>
          <span>Mode</span>
          <span>Terminal</span>
          <span>Type</span>
          <span className="text-right">Status</span>
        </div>

        {loading ? (
          <div>
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <div
                key={index}
                className={`${GRID} animate-pulse border-b border-slate-100 px-4 py-3`}
              >
                <div className="h-2.5 w-10 rounded bg-slate-100" />
                <div className="h-2.5 w-28 rounded bg-slate-100" />
                <div className="h-2.5 w-10 rounded bg-slate-100" />
                <div className="h-2.5 w-16 rounded bg-slate-100" />
                <div className="h-2.5 w-8 rounded bg-slate-100" />
                <div className="ml-auto h-2.5 w-12 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-10 text-center">
            <SearchX className="h-7 w-7 text-slate-300" />
            <p className="text-[12px] font-medium text-slate-600">
              No punches match these filters
            </p>
            <p className="text-[11px] text-slate-400">
              Try a different terminal, shift or status.
            </p>
            {isFiltered && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_PUNCH_FILTERS)}
                className="mt-1 text-[11px] font-medium text-brand-700 hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          visible.map((punch) => {
            const status = VERIFICATION_META[punch.verification.status]
            return (
              <button
                key={punch.id}
                type="button"
                onClick={() => onSelectPunch(punch)}
                title={`Inspect ${punch.employeeName} · ${punch.deviceEventId}`}
                className={`${GRID} w-full border-b border-slate-100 px-4 py-2 text-left transition hover:bg-slate-50 focus-visible:bg-brand-50/50`}
              >
                <span className="min-w-0">
                  <span className="block font-mono text-[11px] tabular-nums text-slate-700">
                    {formatClock(punch.occurredAtUtc, punch.timeZone)}
                  </span>
                  <span className="block text-[9.5px] text-slate-400">
                    Shift {punch.shift}
                  </span>
                </span>

                <span className="min-w-0">
                  <span className="flex items-center gap-1">
                    {punch.employeeId === null && (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                        aria-label="Unmapped template"
                      />
                    )}
                    <span className="truncate text-[11.5px] font-medium text-slate-800">
                      {punch.employeeName}
                    </span>
                  </span>
                  <span className="block truncate font-mono text-[9.5px] text-slate-400">
                    {punch.employeeCode}
                  </span>
                </span>

                <span className="flex items-center gap-1 text-[10.5px] text-slate-600">
                  {punch.mode === 'face' ? (
                    <ScanFace className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  ) : (
                    <Fingerprint className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                  <span className="truncate">
                    {punch.mode === 'face' ? 'Face' : 'Print'}
                  </span>
                </span>

                <span className="min-w-0">
                  <span className="block truncate text-[10.5px] text-slate-600">
                    {punch.terminalName}
                  </span>
                  <span className="block font-mono text-[9px] text-slate-400">
                    {punch.terminalId}
                  </span>
                </span>

                <span
                  className={`inline-flex w-fit items-center rounded px-1.5 py-0.5 text-[9.5px] font-semibold ring-1 ring-inset ${
                    punch.punchType === 'IN'
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                      : 'bg-sky-50 text-sky-700 ring-sky-200'
                  }`}
                >
                  {punch.punchType}
                </span>

                <span className="flex justify-end">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${status.className}`}
                  >
                    <span className="h-1 w-1 rounded-full bg-current" />
                    {status.label}
                  </span>
                </span>
              </button>
            )
          })
        )}
      </div>
    </section>
  )
}
