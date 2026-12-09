import { RotateCcw, Search, X } from 'lucide-react'

import { DEPARTMENTS } from '@/api'
import type { EmployeeFilters, EmployeeStatus, ShiftCode } from '@/api'

import { filterControlClass, filterLabelClass } from './employeeStyles'
import {
  EMPLOYEE_STATUS_META,
  SYNC_FILTER_OPTIONS,
} from './templateMeta'

interface EmployeeFilterBarProps {
  filters: EmployeeFilters
  dirty: boolean
  onChange: (patch: Partial<EmployeeFilters>) => void
  onReset: () => void
}

export function EmployeeFilterBar({
  filters,
  dirty,
  onChange,
  onReset,
}: EmployeeFilterBarProps) {
  return (
    <section
      aria-label="Employee filters"
      className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-[196px] flex-1 flex-col gap-1">
          <span className={filterLabelClass}>Search</span>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.query}
              onChange={(event) => onChange({ query: event.target.value })}
              placeholder="Name, employee code, email…"
              aria-label="Search employees"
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

        <label className="flex w-[154px] flex-col gap-1">
          <span className={filterLabelClass}>Department</span>
          <select
            value={filters.department}
            onChange={(event) => onChange({ department: event.target.value })}
            className={filterControlClass}
          >
            <option value="all">All departments</option>
            {DEPARTMENTS.map((department) => (
              <option key={department} value={department}>
                {department}
              </option>
            ))}
          </select>
        </label>

        <label className="flex w-[70px] flex-col gap-1">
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

        <label className="flex w-[100px] flex-col gap-1">
          <span className={filterLabelClass}>Status</span>
          <select
            value={filters.status}
            onChange={(event) =>
              onChange({
                status: event.target.value as EmployeeStatus | 'all',
              })
            }
            className={filterControlClass}
          >
            <option value="all">All statuses</option>
            <option value="active">{EMPLOYEE_STATUS_META.active.label}</option>
            <option value="inactive">
              {EMPLOYEE_STATUS_META.inactive.label}
            </option>
          </select>
        </label>

        <label className="flex w-[138px] flex-col gap-1">
          <span className={filterLabelClass}>Biometric sync</span>
          <select
            value={filters.sync}
            onChange={(event) =>
              onChange({
                sync: event.target.value as EmployeeFilters['sync'],
              })
            }
            className={filterControlClass}
          >
            {SYNC_FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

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
