import { ChevronRight, Fingerprint, ScanFace, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'

import {
  DEVICE_ATTENDANCE_CAPACITY,
  DEVICE_TEMPLATE_CAPACITY,
  deviceClockState,
  deviceTemplateCount,
  formatAge,
  formatClock,
  formatDateLabel,
  formatOffsetMs,
  heartbeatAgeMinutes,
  isFirmwareCurrent,
} from '@/api'
import type { DeviceRecord } from '@/api'

import { CLOCK_STATE_META, DEVICE_STATUS_META } from './deviceMeta'

const COLUMNS = 9

function pct(used: number, capacity: number): number {
  if (capacity === 0) return 0
  return Math.min(100, Math.round((used / capacity) * 100))
}

function barTone(percent: number): string {
  if (percent >= 85) return 'bg-rose-400'
  if (percent >= 60) return 'bg-amber-400'
  return 'bg-sky-500'
}

interface DeviceTableProps {
  rows: readonly DeviceRecord[]
  loading: boolean
  filtered: boolean
  pagination?: ReactNode
  onSelect: (device: DeviceRecord) => void
  onResetFilters: () => void
}

export function DeviceTable({
  rows,
  loading,
  filtered,
  pagination,
  onSelect,
  onResetFilters,
}: DeviceTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] table-fixed border-collapse leading-tight">
          <colgroup>
            <col />
            <col className="w-[120px]" />
            <col className="w-[92px]" />
            <col className="w-[84px]" />
            <col className="w-[112px]" />
            <col className="w-[106px]" />
            <col className="w-[86px]" />
            <col className="w-[86px]" />
            <col className="w-[20px]" />
          </colgroup>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              <th scope="col" className="px-2.5 py-1 text-left">
                Terminal
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Zone
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Status
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                NTP clock
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Templates
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Log buffer
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Firmware
              </th>
              <th scope="col" className="px-2.5 py-1 text-left">
                Last sync
              </th>
              <th scope="col" className="px-1 py-1">
                <span className="sr-only">Inspect</span>
              </th>
            </tr>
          </thead>

          <tbody>
            {loading
              ? [0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
                  <tr key={index} className="border-b border-slate-100">
                    <td className="px-2.5 py-2" colSpan={COLUMNS}>
                      <div className="flex animate-pulse items-center gap-3">
                        <div className="h-6 w-6 rounded bg-slate-100" />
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
                    No terminals match the current filters
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Adjust the status, zone, modality or search query.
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
              rows.map((device) => {
                const status = DEVICE_STATUS_META[device.status]
                const clock = deviceClockState(device)
                const clockMeta = CLOCK_STATE_META[clock]
                const ModeIcon =
                  device.mode === 'face' ? ScanFace : Fingerprint
                const templates = deviceTemplateCount(device)
                const templatePct = pct(templates, DEVICE_TEMPLATE_CAPACITY)
                const logPct = pct(
                  device.storage.attendanceLogs,
                  DEVICE_ATTENDANCE_CAPACITY,
                )
                const fwCurrent = isFirmwareCurrent(device)
                const age = heartbeatAgeMinutes(device)

                return (
                  <tr
                    key={device.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open terminal ${device.name} (${device.id}), status ${status.label}`}
                    onClick={() => onSelect(device)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onSelect(device)
                      }
                    }}
                    className="cursor-pointer border-b border-slate-100 align-middle transition hover:bg-slate-50 focus-visible:bg-brand-50/60 focus-visible:outline-none"
                  >
                    <td className="min-w-0 px-2.5 py-1">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${
                            device.status === 'offline'
                              ? 'bg-slate-100 text-slate-500 ring-slate-200'
                              : device.status === 'degraded'
                                ? 'bg-amber-50 text-amber-600 ring-amber-100'
                                : 'bg-brand-50 text-brand-700 ring-brand-100'
                          }`}
                        >
                          <ModeIcon className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[11.5px] font-medium text-slate-800">
                            {device.name}
                          </span>
                          <span className="block truncate text-[9.5px] text-slate-400">
                            <span className="font-mono">{device.id}</span> ·{' '}
                            {device.model}
                          </span>
                        </span>
                      </div>
                    </td>

                    <td className="px-2.5 py-1">
                      <span className="block truncate text-[10.5px] text-slate-700">
                        {device.zone}
                      </span>
                      <span className="block truncate text-[9px] text-slate-400">
                        {device.location}
                      </span>
                    </td>

                    <td className="px-2.5 py-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${status.chip}`}
                      >
                        <span className={`h-1 w-1 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>
                      <span className="mt-0.5 block text-[9px] text-slate-400">
                        {formatAge(age)}
                      </span>
                    </td>

                    <td className="px-2.5 py-1">
                      <span className="block font-mono text-[10.5px] tabular-nums text-slate-700">
                        {formatOffsetMs(device.ntpOffsetMs)}
                      </span>
                      <span
                        className={`block text-[9px] font-medium ${clockMeta.text}`}
                      >
                        {clockMeta.label}
                      </span>
                    </td>

                    <td className="px-2.5 py-1">
                      <span className="block font-mono text-[9.5px] tabular-nums text-slate-600">
                        {templates.toLocaleString('en-IN')}{' '}
                        <span className="font-sans text-[8.5px] text-slate-400">
                          / 5,000+
                        </span>
                      </span>
                      <span className="mt-0.5 block h-1 w-[46px] overflow-hidden rounded-full bg-slate-100">
                        <span
                          className={`block h-full rounded-full ${barTone(templatePct)}`}
                          style={{ width: `${templatePct}%` }}
                        />
                      </span>
                    </td>

                    <td className="px-2.5 py-1">
                      <span className="block font-mono text-[9.5px] tabular-nums text-slate-600">
                        {device.storage.attendanceLogs.toLocaleString('en-IN')}{' '}
                        <span className="font-sans text-[8.5px] text-slate-400">
                          / 150,000+
                        </span>
                      </span>
                      <span className="mt-0.5 block h-1 w-[46px] overflow-hidden rounded-full bg-slate-100">
                        <span
                          className={`block h-full rounded-full ${barTone(logPct)}`}
                          style={{ width: `${Math.max(logPct, 2)}%` }}
                        />
                      </span>
                    </td>

                    <td className="px-2.5 py-1">
                      <span
                        className={`block font-mono text-[10.5px] tabular-nums ${
                          fwCurrent ? 'text-slate-700' : 'text-amber-700'
                        }`}
                        title={
                          fwCurrent
                            ? 'Firmware current'
                            : 'Firmware update available'
                        }
                      >
                        {device.firmwareVersion}
                        {!fwCurrent && (
                          <span className="ml-1 font-sans text-[8px] font-semibold uppercase text-amber-600">
                            old
                          </span>
                        )}
                      </span>
                      <span className="block text-[9px] text-slate-400">
                        edge {device.appVersion}
                      </span>
                    </td>

                    <td className="px-2.5 py-1">
                      <span className="block font-mono text-[10.5px] tabular-nums text-slate-700">
                        {formatClock(device.lastSyncAtUtc)}
                      </span>
                      <span className="block text-[9px] text-slate-400">
                        {formatDateLabel(device.lastSyncAtUtc)}
                      </span>
                    </td>

                    <td className="px-1 py-1 text-right">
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
