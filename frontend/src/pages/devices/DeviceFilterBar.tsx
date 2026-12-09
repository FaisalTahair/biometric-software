import { RotateCcw, Search, X } from 'lucide-react'

import { DEVICE_ZONES } from '@/api'
import type { BiometricMode, DeviceFilters, DeviceStatus } from '@/api'

import { filterControlClass, filterLabelClass } from './deviceStyles'
import { DEVICE_STATUS_META } from './deviceMeta'

interface DeviceFilterBarProps {
  filters: DeviceFilters
  dirty: boolean
  onChange: (patch: Partial<DeviceFilters>) => void
  onReset: () => void
}

export function DeviceFilterBar({
  filters,
  dirty,
  onChange,
  onReset,
}: DeviceFilterBarProps) {
  return (
    <section
      aria-label="Fleet filters"
      className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-[188px] flex-1 flex-col gap-1">
          <span className={filterLabelClass}>Search</span>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.query}
              onChange={(event) => onChange({ query: event.target.value })}
              placeholder="Terminal ID, name, IP, MAC…"
              aria-label="Search terminals"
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

        <label className="flex w-[104px] flex-col gap-1">
          <span className={filterLabelClass}>Status</span>
          <select
            value={filters.status}
            onChange={(event) =>
              onChange({ status: event.target.value as DeviceStatus | 'all' })
            }
            className={filterControlClass}
          >
            <option value="all">All statuses</option>
            <option value="online">{DEVICE_STATUS_META.online.label}</option>
            <option value="degraded">
              {DEVICE_STATUS_META.degraded.label}
            </option>
            <option value="offline">{DEVICE_STATUS_META.offline.label}</option>
          </select>
        </label>

        <label className="flex w-[138px] flex-col gap-1">
          <span className={filterLabelClass}>Zone</span>
          <select
            value={filters.zone}
            onChange={(event) => onChange({ zone: event.target.value })}
            className={filterControlClass}
          >
            <option value="all">All zones</option>
            {DEVICE_ZONES.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </label>

        <label className="flex w-[110px] flex-col gap-1">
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
