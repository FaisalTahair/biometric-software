import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'

import { formatClock, formatDateLabel } from '@/api'
import type { SyncJob, SyncJobState, SyncQueueSummary } from '@/api'

import { iconButtonClass, secondaryButtonClass } from './exportStyles'
import { SYNC_STATE_META, SYNC_TARGET_META } from './exportMeta'

function pageItems(current: number, count: number): Array<number | 'gap'> {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1)
  if (current <= 4) return [1, 2, 3, 4, 5, 'gap', count]
  if (current >= count - 3) {
    return [1, 'gap', count - 4, count - 3, count - 2, count - 1, count]
  }
  return [1, 'gap', current - 1, current, current + 1, 'gap', count]
}

const STATE_FILTERS: readonly {
  id: SyncJobState | 'all'
  label: string
  key: keyof SyncQueueSummary
}[] = [
  { id: 'all', label: 'All', key: 'total' },
  { id: 'pending', label: 'Pending', key: 'pending' },
  { id: 'failed', label: 'Failed', key: 'failed' },
  { id: 'dead_letter', label: 'Dead letter', key: 'deadLetter' },
  { id: 'sent', label: 'Sent', key: 'sent' },
]

interface SyncQueuePanelProps {
  jobs: readonly SyncJob[]
  summary: SyncQueueSummary
  loading: boolean
  stateFilter: SyncJobState | 'all'
  page: number
  pageCount: number
  from: number
  to: number
  total: number
  canManage: boolean
  onStateFilter: (state: SyncJobState | 'all') => void
  onPageChange: (page: number) => void
  onRetry: (job: SyncJob) => void
  onApprove: (job: SyncJob) => void
}

export function SyncQueuePanel({
  jobs,
  summary,
  loading,
  stateFilter,
  page,
  pageCount,
  from,
  to,
  total,
  canManage,
  onStateFilter,
  onPageChange,
  onRetry,
  onApprove,
}: SyncQueuePanelProps) {
  return (
    <section
      aria-label="ERP sync queue"
      className="rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 px-3 py-2">
        <div>
          <h2 className="text-[13px] font-semibold text-slate-800">
            ERP / HRMS sync queue
          </h2>
          <p className="text-[9.5px] text-slate-400">
            Outbound batches · retries preserve idempotency keys
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[9px] font-medium text-sky-700">
            <Inbox className="h-2.5 w-2.5" />
            {summary.pending} pending
          </span>
          {summary.awaitingApproval > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9px] font-medium text-amber-800">
              <ShieldCheck className="h-2.5 w-2.5" />
              {summary.awaitingApproval} approval
            </span>
          )}
          {summary.payrollLocked > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9px] font-medium text-rose-700">
              <Lock className="h-2.5 w-2.5" />
              {summary.payrollLocked} payroll lock
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-1.5">
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
          {STATE_FILTERS.map((option) => {
            const active = option.id === stateFilter
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => onStateFilter(option.id)}
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium transition ${
                  active
                    ? 'bg-white text-slate-800 shadow-sm ring-1 ring-inset ring-slate-200'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {option.label}
                <span className="tabular-nums text-slate-400">
                  {summary[option.key] as number}
                </span>
              </button>
            )
          })}
        </div>
        <p className="text-[9px] text-slate-400">
          {summary.queuedRecords.toLocaleString('en-IN')} records not yet
          acknowledged
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[9px] font-semibold uppercase tracking-[0.06em] text-slate-400">
              <th scope="col" className="px-3 py-1.5">
                Batch
              </th>
              <th scope="col" className="px-2 py-1.5">
                Target
              </th>
              <th scope="col" className="px-2 py-1.5">
                Period
              </th>
              <th scope="col" className="px-2 py-1.5 text-right">
                Records
              </th>
              <th scope="col" className="px-2 py-1.5">
                State
              </th>
              <th scope="col" className="px-2 py-1.5">
                Attempts
              </th>
              <th scope="col" className="px-2 py-1.5">
                Next retry
              </th>
              <th scope="col" className="px-2 py-1.5">
                Guards
              </th>
              <th scope="col" className="px-2 py-1.5 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading &&
              Array.from({ length: 5 }).map((_, index) => (
                <tr key={`sync-skeleton-${index}`} className="animate-pulse">
                  {Array.from({ length: 9 }).map((__, cell) => (
                    <td key={cell} className="px-2 py-2">
                      <div className="h-2.5 rounded bg-slate-100" />
                    </td>
                  ))}
                </tr>
              ))}

            {!loading &&
              jobs.map((job) => {
                const state = SYNC_STATE_META[job.state]
                const target = SYNC_TARGET_META[job.target]
                const retryable =
                  job.state === 'failed' || job.state === 'dead_letter'
                return (
                  <tr key={job.id} className="align-top">
                    <td className="px-3 py-1.5">
                      <p className="font-mono text-[10.5px] text-slate-700">
                        {job.batchRef}
                      </p>
                      <p className="truncate text-[8.5px] text-slate-400">
                        {job.dataset}
                      </p>
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 text-[8.5px] font-semibold uppercase ring-1 ring-inset ${target.chip}`}
                      >
                        {target.label}
                      </span>
                      <p className="mt-0.5 font-mono text-[8px] text-slate-400">
                        {job.id}
                      </p>
                    </td>
                    <td className="max-w-[130px] px-2 py-1.5">
                      <p className="truncate text-[10px] text-slate-600">
                        {job.periodLabel}
                      </p>
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-[10.5px] tabular-nums text-slate-700">
                      {job.recordCount.toLocaleString('en-IN')}
                    </td>
                    <td className="max-w-[190px] px-2 py-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[8.5px] font-medium ring-1 ring-inset ${state.chip}`}
                      >
                        <span className={`h-1 w-1 rounded-full ${state.dot}`} />
                        {state.label}
                      </span>
                      {job.failureCode && (
                        <p className="mt-0.5 font-mono text-[8px] font-medium text-rose-600">
                          {job.failureCode}
                        </p>
                      )}
                      {job.failureMessage && (
                        <p
                          className="mt-0.5 line-clamp-2 text-[8px] leading-snug text-slate-400"
                          title={job.failureMessage}
                        >
                          {job.failureMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <p className="font-mono text-[10px] tabular-nums text-slate-600">
                        {job.attemptCount}/{job.maxAttempts}
                      </p>
                      <p className="text-[8.5px] text-slate-400">
                        {job.lastAttemptAtUtc
                          ? `${formatClock(job.lastAttemptAtUtc)} IST`
                          : 'Not attempted'}
                      </p>
                    </td>
                    <td className="px-2 py-1.5">
                      {job.nextRetryAtUtc ? (
                        <>
                          <p className="font-mono text-[10px] tabular-nums text-slate-600">
                            {formatClock(job.nextRetryAtUtc)} IST
                          </p>
                          <p className="text-[8.5px] text-slate-400">
                            {formatDateLabel(job.nextRetryAtUtc)}
                          </p>
                        </>
                      ) : (
                        <span className="text-[9px] text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex flex-col gap-0.5">
                        {job.requiresSupervisorApproval ? (
                          <span className="inline-flex w-fit items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1 py-0.5 text-[8px] font-medium text-amber-800">
                            <ShieldCheck className="h-2.5 w-2.5" />
                            Approval
                          </span>
                        ) : (
                          <span className="text-[8.5px] text-slate-300">
                            —
                          </span>
                        )}
                        {job.payrollLocked && (
                          <span className="inline-flex w-fit items-center gap-1 rounded border border-rose-200 bg-rose-50 px-1 py-0.5 text-[8px] font-medium text-rose-700">
                            <Lock className="h-2.5 w-2.5" />
                            Locked
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      {!canManage ? (
                        <span className="text-[8.5px] text-slate-400">
                          Read-only
                        </span>
                      ) : job.state === 'sent' ? (
                        <span className="inline-flex items-center gap-1 text-[8.5px] font-medium text-emerald-600">
                          <ShieldCheck className="h-3 w-3" />
                          Delivered
                        </span>
                      ) : job.requiresSupervisorApproval ? (
                        <button
                          type="button"
                          onClick={() => onApprove(job)}
                          className={secondaryButtonClass}
                        >
                          <ShieldCheck className="h-3 w-3" />
                          Approve
                        </button>
                      ) : retryable ? (
                        <button
                          type="button"
                          onClick={() => onRetry(job)}
                          className={
                            job.state === 'dead_letter'
                              ? 'inline-flex items-center justify-center gap-1 rounded-lg border border-rose-300 bg-white px-2 py-1 text-[10px] font-medium text-rose-700 transition hover:bg-rose-50'
                              : secondaryButtonClass
                          }
                        >
                          {job.state === 'dead_letter' ? (
                            <RotateCcw className="h-3 w-3" />
                          ) : (
                            <ArrowRight className="h-3 w-3" />
                          )}
                          {job.state === 'dead_letter' ? 'Release' : 'Retry'}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[8.5px] text-sky-600">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          Queued
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}

            {!loading && jobs.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center">
                  <Inbox className="mx-auto h-5 w-5 text-slate-300" />
                  <p className="mt-1 text-[11px] font-medium text-slate-600">
                    No batches in this state
                  </p>
                  <p className="text-[9.5px] text-slate-400">
                    Switch the state filter to review the rest of the queue.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {!loading && total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-1.5">
          <p className="text-[10px] text-slate-500">
            Showing{' '}
            <span className="font-medium tabular-nums text-slate-700">
              {from}–{to}
            </span>{' '}
            of <span className="font-medium tabular-nums text-slate-700">{total}</span>{' '}
            batches
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              aria-label="Previous page"
              className={iconButtonClass}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            {pageItems(page, pageCount).map((item, index) =>
              item === 'gap' ? (
                <span
                  key={`gap-${index}`}
                  aria-hidden="true"
                  className="px-1 text-[10px] text-slate-400"
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => onPageChange(item)}
                  aria-current={item === page ? 'page' : undefined}
                  aria-label={`Page ${item}`}
                  className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md border px-1 text-[10px] font-medium tabular-nums transition ${
                    item === page
                      ? 'border-brand-200 bg-brand-50 text-brand-800'
                      : 'border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                  }`}
                >
                  {item}
                </button>
              ),
            )}
            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= pageCount}
              aria-label="Next page"
              className={iconButtonClass}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
