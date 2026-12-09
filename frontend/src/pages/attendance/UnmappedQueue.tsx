import {
  ChevronRight,
  Clock3,
  Fingerprint,
  Flag,
  Lock,
  Repeat2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'

import {
  formatBusinessDate,
  formatClock,
  formatDateLabel,
  formatElapsed,
  sortUnmappedOldestFirst,
} from '@/api'
import type { AttendancePunch } from '@/api'

import { primaryButtonClass, secondaryButtonClass } from './attendanceStyles'

interface UnmappedQueueProps {
  records: readonly AttendancePunch[]
  loading: boolean
  canManage: boolean
  onInspect: (record: AttendancePunch) => void
  onMap: (record: AttendancePunch) => void
  onResolve: (record: AttendancePunch) => void
  onShowLogs: () => void
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string
  value: string
  hint: string
  icon: typeof Clock3
  tone: string
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${tone}`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-slate-400">
          {label}
        </p>
        <p className="text-[16px] font-semibold leading-tight text-slate-900 tabular-nums">
          {value}
        </p>
        <p className="truncate text-[9.5px] text-slate-400">{hint}</p>
      </div>
    </div>
  )
}

export function UnmappedQueue({
  records,
  loading,
  canManage,
  onInspect,
  onMap,
  onResolve,
  onShowLogs,
}: UnmappedQueueProps) {
  const queue = sortUnmappedOldestFirst(records)
  const oldest = queue[0]
  const recurring = queue.filter(
    (record) => (record.unmapped?.occurrences ?? 0) >= 4,
  ).length
  const totalSightings = queue.reduce(
    (sum, record) => sum + (record.unmapped?.occurrences ?? 1),
    0,
  )

  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-3">
        <StatCard
          label="Open templates"
          value={loading ? '—' : String(queue.length)}
          hint={`${totalSightings} total sightings`}
          icon={Fingerprint}
          tone="bg-amber-50 text-amber-600 ring-amber-100"
        />
        <StatCard
          label="Oldest waiting"
          value={
            loading || !oldest
              ? '—'
              : formatElapsed(
                  oldest.unmapped?.firstSeenAtUtc ?? oldest.occurredAtUtc,
                )
          }
          hint={oldest ? `Since ${formatDateLabel(oldest.unmapped?.firstSeenAtUtc ?? oldest.occurredAtUtc)} ${formatClock(oldest.unmapped?.firstSeenAtUtc ?? oldest.occurredAtUtc)} IST` : 'Queue clear'}
          icon={Clock3}
          tone="bg-sky-50 text-sky-600 ring-sky-100"
        />
        <StatCard
          label="Recurring templates"
          value={loading ? '—' : String(recurring)}
          hint="4+ sightings · ERP blocked"
          icon={Repeat2}
          tone="bg-rose-50 text-rose-600 ring-rose-100"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-slate-900">
              Unresolved punches
            </h2>
            <p className="text-[10.5px] text-slate-500">
              Template or device ID is not linked to an active employee. Oldest first.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9.5px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
              ERP blocked
            </span>
            {!canManage && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                <Lock className="h-2.5 w-2.5" />
                Read-only
              </span>
            )}
          </div>
        </header>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="flex animate-pulse items-center gap-3 px-4 py-3">
                <div className="h-8 w-8 shrink-0 rounded-lg bg-slate-100" />
                <div className="flex-1">
                  <div className="h-2.5 w-40 rounded bg-slate-100" />
                  <div className="mt-2 h-2 w-64 rounded bg-slate-100" />
                </div>
                <div className="h-6 w-24 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : queue.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <ShieldCheck className="h-8 w-8 text-emerald-400" />
            <p className="text-[13px] font-semibold text-slate-700">Queue clear</p>
            <p className="max-w-sm text-[11px] leading-relaxed text-slate-400">
              Every biometric template is linked to an active employee. New
              unmatched punches will appear here automatically.
            </p>
            <button
              type="button"
              onClick={onShowLogs}
              className="mt-1 text-[11.5px] font-medium text-brand-700 hover:underline"
            >
              View attendance logs
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {queue.map((record) => {
              const templateId =
                record.unmapped?.templateId ?? record.employeeCode
              const firstSeen =
                record.unmapped?.firstSeenAtUtc ?? record.occurredAtUtc
              const sightings = record.unmapped?.occurrences ?? 1

              return (
                <div
                  key={record.id}
                  className="flex flex-wrap items-center gap-2 px-3 py-2 transition hover:bg-slate-50/70"
                >
                  <button
                    type="button"
                    onClick={() => onInspect(record)}
                    aria-label={`Inspect unmapped punch ${record.punchId}`}
                    className="group flex min-w-[280px] flex-1 items-center gap-2.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100">
                      <Fingerprint className="h-4 w-4" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[12px] font-semibold text-slate-800">
                          {templateId}
                        </span>
                        <span className="rounded-full bg-amber-50 px-1.5 py-px text-[9px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                          {sightings} sightings
                        </span>
                        <span className="rounded bg-slate-100 px-1 py-px text-[9px] font-medium text-slate-500 ring-1 ring-inset ring-slate-200">
                          {record.punchType}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[10.5px] text-slate-500">
                        {record.terminalName} ·{' '}
                        <span className="font-mono">{record.terminalId}</span> ·{' '}
                        {record.mode === 'face' ? 'Face' : 'Fingerprint'} ·{' '}
                        {formatBusinessDate(record.businessDate)}{' '}
                        {formatClock(record.occurredAtUtc, record.timeZone)} IST
                      </span>
                      <span className="block truncate text-[9.5px] text-slate-400">
                        First seen {formatDateLabel(firstSeen)}{' '}
                        {formatClock(firstSeen)} IST · waiting{' '}
                        {formatElapsed(firstSeen)} · {record.punchId}
                      </span>
                    </span>

                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:text-slate-400" />
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {canManage ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onMap(record)}
                          className={primaryButtonClass}
                        >
                          <UserCheck className="h-3 w-3" />
                          Map to employee
                        </button>
                        <button
                          type="button"
                          onClick={() => onResolve(record)}
                          className={secondaryButtonClass}
                        >
                          <Flag className="h-3 w-3" />
                          Flag / ignore
                        </button>
                      </>
                    ) : (
                      <span className="text-[10px] text-slate-400">
                        Mapping requires HR or admin access
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
