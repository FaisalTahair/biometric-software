import {
  ChevronRight,
  Fingerprint,
  ScanFace,
  SearchX,
} from 'lucide-react'
import type { ReactNode } from 'react'

import {
  formatBusinessDate,
  formatClock,
} from '@/api'
import type { AttendancePunch } from '@/api'

import { ATTENDANCE_STATUS_META, ERP_SYNC_META } from './statusMeta'

const COLUMNS = 9

interface AttendanceTableProps {
  rows: readonly AttendancePunch[]
  loading: boolean
  filtered: boolean
  pagination?: ReactNode
  onSelect: (record: AttendancePunch) => void
  onResetFilters: () => void
}

function statusMetaFor(record: AttendancePunch) {
  if (record.resolution?.action === 'ignored') {
    return {
      label: 'Ignored',
      chip: 'bg-slate-100 text-slate-600 ring-slate-200',
      dot: 'bg-slate-400',
    }
  }
  return ATTENDANCE_STATUS_META[record.status]
}

export function AttendanceTable({
  rows,
  loading,
  filtered,
  pagination,
  onSelect,
  onResetFilters,
}: AttendanceTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[940px] table-fixed border-collapse leading-tight">
          <colgroup>
            <col className="w-[92px]" />
            <col />
            <col className="w-[82px]" />
            <col className="w-[146px]" />
            <col className="w-[44px]" />
            <col className="w-[46px]" />
            <col className="w-[84px]" />
            <col className="w-[74px]" />
            <col className="w-[28px]" />
          </colgroup>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              <th scope="col" className="px-2.5 py-1.5 text-left">
                Punch time
              </th>
              <th scope="col" className="px-2.5 py-1.5 text-left">
                Employee
              </th>
              <th scope="col" className="px-2.5 py-1.5 text-left">
                Modality
              </th>
              <th scope="col" className="px-2.5 py-1.5 text-left">
                Terminal
              </th>
              <th scope="col" className="px-2.5 py-1.5 text-left">
                Shift
              </th>
              <th scope="col" className="px-2.5 py-1.5 text-left">
                Type
              </th>
              <th scope="col" className="px-2.5 py-1.5 text-left">
                Status
              </th>
              <th scope="col" className="px-2.5 py-1.5 text-left">
                ERP
              </th>
              <th scope="col" className="px-1 py-1.5">
                <span className="sr-only">Inspect</span>
              </th>
            </tr>
          </thead>

          <tbody>
            {loading
              ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((index) => (
                  <tr key={index} className="border-b border-slate-100">
                    <td className="px-2.5 py-2" colSpan={COLUMNS}>
                      <div className="flex animate-pulse items-center gap-3">
                        <div className="h-2.5 w-12 rounded bg-slate-100" />
                        <div className="h-2.5 w-36 rounded bg-slate-100" />
                        <div className="h-2.5 w-20 rounded bg-slate-100" />
                        <div className="hidden h-2.5 w-24 rounded bg-slate-100 sm:block" />
                        <div className="ml-auto h-2.5 w-16 rounded bg-slate-100" />
                      </div>
                    </td>
                  </tr>
                ))
              : null}

            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS} className="px-6 py-14 text-center">
                  <SearchX className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-[12.5px] font-medium text-slate-600">
                    No punches match the current filters
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Adjust the date range, terminal, modality or status.
                  </p>
                  {filtered && (
                    <button
                      type="button"
                      onClick={onResetFilters}
                      className="mt-2 text-[11.5px] font-medium text-brand-700 hover:underline"
                    >
                      Reset all filters
                    </button>
                  )}
                </td>
              </tr>
            )}

            {!loading &&
              rows.map((record) => {
                const status = statusMetaFor(record)
                const erp = ERP_SYNC_META[record.erp.status]
                const ModeIcon =
                  record.mode === 'face' ? ScanFace : Fingerprint
                const isUnmapped = record.status === 'unmapped'

                return (
                  <tr
                    key={record.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Inspect punch ${record.punchId} for ${record.employeeName}`}
                    onClick={() => onSelect(record)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onSelect(record)
                      }
                    }}
                    className="cursor-pointer border-b border-slate-100 align-middle transition hover:bg-slate-50 focus-visible:bg-brand-50/60 focus-visible:outline-none"
                  >
                    <td className="px-2.5 py-1.5">
                      <span className="block font-mono text-[11px] font-medium tabular-nums text-slate-700">
                        {formatClock(record.occurredAtUtc, record.timeZone)}
                      </span>
                      <span className="block text-[9px] text-slate-400">
                        {formatBusinessDate(record.businessDate)}
                      </span>
                    </td>

                    <td className="min-w-0 px-2.5 py-1.5">
                      <span className="flex items-center gap-1.5">
                        {isUnmapped && (
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                          />
                        )}
                        <span className="truncate text-[11.5px] font-medium text-slate-800">
                          {record.employeeName}
                        </span>
                        {record.resolution?.action === 'mapped' && (
                          <span className="shrink-0 rounded bg-emerald-50 px-1 py-px text-[8.5px] font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            Mapped
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[9.5px] text-slate-400">
                        <span className="font-mono">{record.employeeCode}</span>
                        {record.department !== '—' && ` · ${record.department}`}
                      </span>
                    </td>

                    <td className="px-2.5 py-1.5">
                      <span className="flex items-center gap-1 text-[10.5px] text-slate-600">
                        <ModeIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">
                          {record.mode === 'face' ? 'Face' : 'Print'}
                        </span>
                      </span>
                      <span className="block pl-[18px] text-[9px] text-slate-400">
                        {record.matchScore === null
                          ? record.method === 'none'
                            ? 'queued'
                            : record.method
                          : `${record.matchScore.toFixed(1)}%`}
                      </span>
                    </td>

                    <td className="min-w-0 px-2.5 py-1.5">
                      <span className="block truncate text-[10.5px] text-slate-600">
                        {record.terminalName}
                      </span>
                      <span className="block font-mono text-[9px] text-slate-400">
                        {record.terminalId}
                      </span>
                    </td>

                    <td className="px-2.5 py-1.5">
                      <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-slate-100 px-1 text-[9.5px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                        {record.shift}
                      </span>
                    </td>

                    <td className="px-2.5 py-1.5">
                      <span
                        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9.5px] font-semibold ring-1 ring-inset ${
                          record.punchType === 'IN'
                            ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                            : 'bg-sky-50 text-sky-700 ring-sky-200'
                        }`}
                      >
                        {record.punchType}
                      </span>
                    </td>

                    <td className="px-2.5 py-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${status.chip}`}
                      >
                        <span className={`h-1 w-1 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>
                    </td>

                    <td className="px-2.5 py-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${erp.chip}`}
                      >
                        {erp.label}
                      </span>
                    </td>

                    <td className="px-1 py-1.5 text-right">
                      <ChevronRight className="ml-auto h-3.5 w-3.5 text-slate-300" />
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
      {pagination}
    </div>
  )
}
