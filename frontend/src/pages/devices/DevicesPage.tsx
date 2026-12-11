import {
  CheckCircle2,
  Clock3,
  Info,
  Server,
  ShieldAlert,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import {
  DEFAULT_DEVICE_FILTERS,
  DEVICE_PAGE_SIZE,
  DEVICES_AS_OF_UTC,
  NTP_TOLERANCE_MS,
  applyDeviceCommand,
  fetchDeviceDataset,
  filterDevices,
  findDeviceByReference,
  formatClock,
  getDeviceSummary,
  ingestUsbBundle,
  paginate,
  sortDevicesByHealth,
  toApiError,
} from '@/api'
import type {
  DeviceCommandKind,
  DeviceFilters,
  DeviceRecord,
  DeviceStatus,
  UsbBundle,
} from '@/api'
import { useAuth } from '@/store'

import { DeviceCommandModal } from './DeviceCommandModal'
import { DeviceDrawer } from './DeviceDrawer'
import { DeviceFilterBar } from './DeviceFilterBar'
import { DevicePagination } from './DevicePagination'
import { DeviceStats } from './DeviceStats'
import { DeviceTable } from './DeviceTable'
import { UsbImportModal } from './UsbImportModal'

interface ToastState {
  tone: 'success' | 'info' | 'warning'
  message: string
}

interface CommandTarget {
  deviceId: string
  kind: DeviceCommandKind
}

function isDeviceStatus(value: string | null): value is DeviceStatus {
  return value === 'online' || value === 'offline' || value === 'degraded'
}

export function DevicesPage() {
  const { user, can } = useAuth()
  const [searchParams] = useSearchParams()

  const paramTerminal = (searchParams.get('terminal') ?? '').trim()
  const paramStatus = searchParams.get('status')?.trim() ?? null

  const [devices, setDevices] = useState<DeviceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [filters, setFilters] = useState<DeviceFilters>(() => ({
    ...DEFAULT_DEVICE_FILTERS,
    status: isDeviceStatus(paramStatus) ? paramStatus : 'all',
  }))
  const [page, setPage] = useState(1)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [command, setCommand] = useState<CommandTarget | null>(null)
  const [usbTargetId, setUsbTargetId] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [busy, setBusy] = useState<'command' | 'usb' | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    fetchDeviceDataset()
      .then((dataset) => {
        if (cancelled) return
        setDevices(dataset.devices)
        setLoading(false)
        if (paramTerminal) {
          const match = findDeviceByReference(
            dataset.devices,
            paramTerminal,
          )
          if (match) setSelectedId(match.id)
        }
      })
      .catch((error) => {
        if (cancelled) return
        setLoadError(
          toApiError(error).message ||
            'The device fleet could not be loaded from the LAN API.',
        )
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey, paramTerminal])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 6500)
    return () => window.clearTimeout(timer)
  }, [toast])

  const filtered = useMemo(
    () => sortDevicesByHealth(filterDevices(devices, filters)),
    [devices, filters],
  )
  const pageWindow = useMemo(
    () => paginate(filtered, page, DEVICE_PAGE_SIZE),
    [filtered, page],
  )
  const summary = useMemo(() => getDeviceSummary(devices), [devices])

  const selected =
    devices.find((device) => device.id === selectedId) ?? null
  const commandDevice = command
    ? (devices.find((device) => device.id === command.deviceId) ?? null)
    : null
  const usbTarget =
    devices.find((device) => device.id === usbTargetId) ?? null
  const canManage = can('devices:manage')

  useEffect(() => {
    if (page !== pageWindow.page) setPage(pageWindow.page)
  }, [page, pageWindow.page])

  const dirty =
    filters.query.trim().length > 0 ||
    filters.status !== 'all' ||
    filters.zone !== 'all' ||
    filters.mode !== 'all'

  const updateFilters = (patch: Partial<DeviceFilters>) => {
    const next: Partial<DeviceFilters> = { ...patch }
    if (next.query !== undefined) next.query = next.query.trim()
    if (
      next.status !== undefined &&
      next.status !== 'all' &&
      !isDeviceStatus(next.status)
    ) {
      next.status = 'all'
    }
    setFilters((current) => ({ ...current, ...next }))
    setPage(1)
  }

  const resetFilters = () => {
    setFilters({
      ...DEFAULT_DEVICE_FILTERS,
      query: DEFAULT_DEVICE_FILTERS.query.trim(),
      status: isDeviceStatus(DEFAULT_DEVICE_FILTERS.status)
        ? DEFAULT_DEVICE_FILTERS.status
        : 'all',
    })
    setPage(1)
  }

  const replaceDevice = (next: DeviceRecord) => {
    setDevices((current) =>
      current.map((device) => (device.id === next.id ? next : device)),
    )
  }

  const handleCommandConfirm = async (reason: string) => {
    if (busy) return
    if (!commandDevice || !command || !user) return
    const cleanReason = reason.trim()
    if (!cleanReason) {
      setToast({
        tone: 'warning',
        message: 'A reason is required before this command can be queued.',
      })
      return
    }

    const actor = `${user.displayName} (${user.operatorId})`
    setBusy('command')
    try {
      const result = applyDeviceCommand(commandDevice, {
        kind: command.kind,
        reason: cleanReason,
        actor,
      })

      replaceDevice(result.device)
      setCommand(null)
      setToast({
        tone: result.queued ? 'warning' : 'success',
        message: result.message,
      })
    } catch (error) {
      setToast({
        tone: 'warning',
        message:
          toApiError(error).message ||
          'The device command could not be queued.',
      })
    } finally {
      setBusy(null)
    }
  }

  const handleUsbConfirm = async (bundle: UsbBundle, reason: string) => {
    if (busy) return
    if (!usbTarget || !user) return
    const cleanReason = reason.trim()
    if (!cleanReason) {
      setToast({
        tone: 'warning',
        message: 'A reason is required before this bundle can be imported.',
      })
      return
    }
    if (!bundle) {
      setToast({
        tone: 'warning',
        message: 'Select a valid USB audit bundle before importing.',
      })
      return
    }

    const actor = `${user.displayName} (${user.operatorId})`
    setBusy('usb')
    try {
      const result = ingestUsbBundle(usbTarget, bundle, {
        reason: cleanReason,
        actor,
      })

      replaceDevice(result.device)
      setUsbTargetId(null)
      setToast({ tone: 'success', message: result.message })
    } catch (error) {
      setToast({
        tone: 'warning',
        message:
          toApiError(error).message ||
          'The USB audit bundle could not be imported.',
      })
    } finally {
      setBusy(null)
    }
  }

  const ToastIcon =
    toast?.tone === 'success'
      ? CheckCircle2
      : toast?.tone === 'warning'
        ? ShieldAlert
        : Info

  return (
    <div className="space-y-2">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Devices &amp; Fleet
            </h1>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-brand-700 ring-1 ring-inset ring-brand-100">
              Module 4
            </span>
          </div>
          <p className="mt-0.5 text-[12px] text-slate-500">
            Terminal health, NTP clock integrity and remote maintenance ·{' '}
            {NTP_TOLERANCE_MS} ms clock tolerance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1">
            <Server className="h-3 w-3 text-slate-400" />
            <span className="font-medium tabular-nums">
              {loading ? '—' : summary.total}
            </span>{' '}
            terminals
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700">
            <Wifi className="h-3 w-3" />
            {loading ? '—' : summary.reachable} reachable
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 ${
              summary.offline > 0
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <WifiOff className="h-3 w-3" />
            {loading ? '—' : summary.offline} offline
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[9.5px] text-slate-500">
            <Clock3 className="h-3 w-3 text-slate-400" />
            Telemetry {formatClock(DEVICES_AS_OF_UTC)} IST
          </span>
        </div>
      </header>

      {loadError ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Fleet telemetry unavailable</p>
            <p className="mt-0.5 text-red-600">{loadError}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-1.5 font-medium text-red-800 underline underline-offset-2"
            >
              Retry request
            </button>
          </div>
        </div>
      ) : (
        <>
          <DeviceStats summary={summary} loading={loading} />

          <DeviceFilterBar
            filters={filters}
            dirty={dirty}
            onChange={updateFilters}
            onReset={resetFilters}
          />

          <DeviceTable
            rows={pageWindow.rows}
            loading={loading}
            filtered={dirty}
            onSelect={(device) => setSelectedId(device.id)}
            onResetFilters={resetFilters}
            pagination={
              !loading && filtered.length > 0 ? (
                <DevicePagination
                  page={pageWindow.page}
                  pageCount={pageWindow.pageCount}
                  from={pageWindow.from}
                  to={pageWindow.to}
                  total={pageWindow.total}
                  filtered={dirty}
                  onPageChange={(next) =>
                    setPage(
                      Math.max(1, Math.min(next, pageWindow.pageCount || 1)),
                    )
                  }
                />
              ) : undefined
            }
          />
        </>
      )}

      <DeviceDrawer
        device={selected}
        canManage={canManage}
        onClose={() => setSelectedId(null)}
        onCommand={(kind) => {
          if (!selected) return
          setCommand({ deviceId: selected.id, kind })
        }}
        onUsbImport={(device) => setUsbTargetId(device.id)}
      />

      {commandDevice && command && (
        <DeviceCommandModal
          device={commandDevice}
          kind={command.kind}
          onClose={() => {
            if (!busy) setCommand(null)
          }}
          onConfirm={handleCommandConfirm}
        />
      )}

      {usbTarget && (
        <UsbImportModal
          device={usbTarget}
          onClose={() => {
            if (!busy) setUsbTargetId(null)
          }}
          onConfirm={handleUsbConfirm}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-[80] flex max-w-sm items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[11.5px] shadow-lg shadow-slate-900/10 ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-white text-emerald-800'
              : toast.tone === 'warning'
                ? 'border-amber-200 bg-white text-amber-800'
                : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <ToastIcon
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              toast.tone === 'success'
                ? 'text-emerald-500'
                : toast.tone === 'warning'
                  ? 'text-amber-500'
                  : 'text-slate-400'
            }`}
          />
          <p className="min-w-0 flex-1 leading-relaxed">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="mt-0.5 text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
