import { ChevronRight, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'

import {
  countTerminalSync,
  formatClock,
  formatDateLabel,
} from '@/api'
import type { EmployeeRecord } from '@/api'

import { EMPLOYEE_STATUS_META, TEMPLATE_STATUS_META } from './templateMeta'

const COLUMNS = 9

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .slice(0, 2)
    .join('')
}

interface EmployeeTableProps {
  rows: readonly EmployeeRecord[]
  loading: boolean
  filtered: boolean
  pagination?: ReactNode
  onSelect: (record: EmployeeRecord) => void
  onResetFilters: () => void
}

export function EmployeeTable({
  rows,
  loading,
  filtered,
  pagination,
  onSelect,
  onResetFilters,
}: EmployeeTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] table-fixed border-collapse leading-tight">
          <colgroup>
            <col />
            <col className="w-[104px]" />
            <col className="w-[38px]" />
            <col className="w-[60px]" />
            <col className="w-[118px]" />
            <col className="w-[126px]" />
            <col className="w-[108px]" />
            <col className="w-[90px]" />
            <col className="w-[22px]" />
          </colgroup>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              <th scope="col" className="px-2.5 py-1 text-left">
                Employee
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Department
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Shift
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Status
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Face
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Fingerprint
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Terminal sync
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Updated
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
                        <div className="h-6 w-6 rounded-full bg-slate-100" />
                        <div className="h-2.5 w-40 rounded bg-slate-100" />
                        <div className="hidden h-2.5 w-24 rounded bg-slate-100 sm:block" />
                        <div className="ml-auto h-2.5 w-20 rounded bg-slate-100" />
                      </div>
                    </td>
                  </tr>
                ))
              : null}

            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS} className="px-6 py-12 text-center">
                  <SearchX className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-[12.5px] font-medium text-slate-600">
                    No employees match the current filters
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Adjust the department, shift, status or biometric sync state.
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
                const status = EMPLOYEE_STATUS_META[record.status]
                const face = TEMPLATE_STATUS_META[record.face.status]
                const print = TEMPLATE_STATUS_META[record.fingerprint.status]
                const terminals = countTerminalSync(record)
                const pct =
                  terminals.total === 0
                    ? 0
                    : Math.round((terminals.synced / terminals.total) * 100)

                return (
                  <tr
                    key={record.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open employee record for ${record.name} (${record.code})`}
                    onClick={() => onSelect(record)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onSelect(record)
                      }
                    }}
                    className="cursor-pointer border-b border-slate-100 align-middle transition hover:bg-slate-50 focus-visible:bg-brand-50/60 focus-visible:outline-none"
                  >
                    <td className="min-w-0 px-2.5 py-1">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${
                            record.status === 'active'
                              ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100'
                              : 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-200'
                          }`}
                        >
                          {initialsOf(record.name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[11.5px] font-medium text-slate-800">
                            {record.name}
                          </span>
                          <span className="block truncate text-[9.5px] text-slate-400">
                            <span className="font-mono">{record.code}</span> ·{' '}
                            {record.designation}
                          </span>
                        </span>
                      </div>
                    </td>

                    <td className="px-2.5 py-1">
                      <span className="block truncate text-[10.5px] text-slate-600">
                        {record.department}
                      </span>
                    </td>

                    <td className="px-2.5 py-1">
                      <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-slate-100 px-1 text-[9.5px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                        {record.shift}
                      </span>
                    </td>

                    <td className="px-2.5 py-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${status.chip}`}
                      >
                        <span className={`h-1 w-1 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>
                    </td>

                    <td className="px-2.5 py-1">
                      <div className="flex items-center gap-1">
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${face.chip}`}
                        >
                          {face.label}
                        </span>
                        <span className="truncate text-[9px] tabular-nums text-slate-400">
                          {record.face.enrolled
                            ? `${record.face.templateCount} tpl`
                            : 'none'}
                        </span>
                      </div>
                    </td>

                    <td className="px-2.5 py-1">
                      <div className="flex items-center gap-1">
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${print.chip}`}
                        >
                          {print.label}
                        </span>
                        <span className="truncate text-[9px] tabular-nums text-slate-400">
                          {record.fingerprint.enrolled
                            ? `${record.fingerprint.templateCount} tpl`
                            : 'none'}
                        </span>
                      </div>
                    </td>

                    <td className="px-2.5 py-1">
                      {terminals.total === 0 ? (
                        <span className="block text-[10px] text-slate-400">
                          No templates
                        </span>
                      ) : (
                        <>
                          <span className="block font-mono text-[10.5px] tabular-nums text-slate-700">
                            {terminals.synced}/{terminals.total}{' '}
                            <span className="font-sans text-[9px] text-slate-400">
                              synced
                            </span>
                          </span>
                          <span className="mt-0.5 block h-1 w-[54px] overflow-hidden rounded-full bg-slate-100">
                            <span
                              className={`block h-full rounded-full ${
                                terminals.failed > 0
                                  ? 'bg-rose-400'
                                  : terminals.pending > 0
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                        </>
                      )}
                    </td>

                    <td className="px-2.5 py-1">
                      <span className="block font-mono text-[10.5px] tabular-nums text-slate-700">
                        {formatClock(record.lastUpdatedAtUtc)}
                      </span>
                      <span className="block text-[9px] text-slate-400">
                        {formatDateLabel(record.lastUpdatedAtUtc)}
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
