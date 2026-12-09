import { RotateCcw, Search, X } from 'lucide-react'

import { TERMINALS } from '@/api'
import type {
  AttendanceFilters,
  AttendanceStatus,
  BiometricMode,
  ShiftCode,
} from '@/api'

import { ATTENDANCE_STATUS_META } from './statusMeta'
import {
  filterControlClass,
  filterDateClass,
  filterLabelClass,
} from './attendanceStyles'

const STATUS_OPTIONS: readonly AttendanceStatus[] = [
  'verified',
  'pending',
  'flagged',
  'unmapped',
]

interface AttendanceFilterBarProps {
  filters: AttendanceFilters
  dirty: boolean
  onChange: (patch: Partial<AttendanceFilters>) => void
  onReset: () => void
}

export function AttendanceFilterBar({
  filters,
  dirty,
  onChange,
  onReset,
}: AttendanceFilterBarProps) {
  return (
    <section
      aria-label="Attendance filters"
      className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm"
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <span className={filterLabelClass}>Date range · IST</span>
          <div className="flex items-center gap-1">
            <input
              type="date"
              aria-label="From date"
              value={filters.fromDate}
              min="2026-12-01"
              max="2026-12-07"
              onChange={(event) => onChange({ fromDate: event.target.value })}
              className={`${filterDateClass} w-[118px]`}
            />
            <span aria-hidden="true" className="text-[11px] text-slate-300">
              –
            </span>
            <input
              type="date"
              aria-label="To date"
              value={filters.toDate}
              min="2026-12-01"
              max="2026-12-07"
              onChange={(event) => onChange({ toDate: event.target.value })}
              className={`${filterDateClass} w-[118px]`}
            />
          </div>
        </div>

        <label className="flex w-[148px] flex-col gap-1">
          <span className={filterLabelClass}>Terminal</span>
          <select
            value={filters.terminalId}
            onChange={(event) => onChange({ terminalId: event.target.value })}
            className={filterControlClass}
          >
            <option value="all">All terminals</option>
            {TERMINALS.map((terminal) => (
              <option key={terminal.id} value={terminal.id}>
                {terminal.id} · {terminal.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex w-[72px] flex-col gap-1">
          <span className={filterLabelClass}>Shift</span>
          <select
            value={filters.shift}
            onChange={(event) =>
              onChange({ shift: event.target.value as ShiftCode | 'all' })
            }
            className={filterControlClass}
          >
            <option value="all">All</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
          </select>
        </label>

        <label className="flex w-[96px] flex-col gap-1">
          <span className={filterLabelClass}>Modality</span>
          <select
            value={filters.mode}
            onChange={(event) =>
              onChange({ mode: event.target.value as BiometricMode | 'all' })
            }
            className={filterControlClass}
          >
            <option value="all">All modes</option>
            <option value="face">Face</option>
            <option value="fingerprint">Fingerprint</option>
          </select>
        </label>

        <label className="flex w-[110px] flex-col gap-1">
          <span className={filterLabelClass}>Status</span>
          <select
            value={filters.status}
            onChange={(event) =>
              onChange({
                status: event.target.value as AttendanceStatus | 'all',
              })
            }
            className={filterControlClass}
          >
            <option value="all">All statuses</option>
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {ATTENDANCE_STATUS_META[status].label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex min-w-[168px] flex-1 flex-col gap-1">
          <span className={filterLabelClass}>Search</span>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.query}
              onChange={(event) => onChange({ query: event.target.value })}
              placeholder="Name, code, punch ID, template…"
              aria-label="Search attendance records"
              className="h-7 w-full rounded-md border border-slate-300 bg-white pl-[26px] pr-6 text-[11px] text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 [&::-webkit-search-cancel-button]:hidden"
            />
            {filters.query && (
              <button
                type="button"
                onClick={() => onChange({ query: '' })}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          disabled={!dirty}
          title="Reset all filters"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-[10.5px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>
    </section>
  )
}
