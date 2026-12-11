import {
  CheckCircle2,
  ClipboardList,
  Database,
  Flag,
  Info,
  ShieldAlert,
  Wifi,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import {
  ATTENDANCE_AS_OF_UTC,
  ATTENDANCE_RANGE_START,
  ATTENDANCE_TODAY,
  DEFAULT_ATTENDANCE_FILTERS,
  fetchAttendanceDataset,
  filterAttendance,
  formatBusinessDate,
  formatClock,
  getErpSummary,
  getUnmappedQueue,
  paginate,
  resolveAttendancePunch,
  TERMINALS,
  toApiError,
} from '@/api'
import type {
  AttendanceFilters,
  AttendancePunch,
  EmployeeOption,
} from '@/api'
import { AttendancePunchDrawer } from '@/components/drawers/AttendancePunchDrawer'
import { useAuth } from '@/store'

import { AttendanceFilterBar } from './AttendanceFilterBar'
import { AttendancePagination } from './AttendancePagination'
import { AttendanceTable } from './AttendanceTable'
import { MapEmployeeModal } from './MapEmployeeModal'
import { ResolutionModal } from './ResolutionModal'
import { UnmappedQueue } from './UnmappedQueue'

type AttendanceTab = 'logs' | 'unmapped'

interface ToastState {
  tone: 'success' | 'warning' | 'info'
  message: string
}

const LOAD_ERROR_FALLBACK =
  'The attendance dataset could not be loaded from the LAN API.'

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isValidDateKey(value: string): boolean {
  if (!DATE_KEY_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

const STATUS_VALUES: readonly AttendanceFilters['status'][] = [
  'all',
  'verified',
  'pending',
  'flagged',
  'unmapped',
]
const SHIFT_VALUES: readonly AttendanceFilters['shift'][] = ['all', 'A', 'B', 'C']
const MODE_VALUES: readonly AttendanceFilters['mode'][] = [
  'all',
  'face',
  'fingerprint',
]

export function AttendanceLogsPage() {
  const { user, can } = useAuth()
  const [searchParams] = useSearchParams()

  const paramTab = searchParams.get('tab')
  const paramEmployee = searchParams.get('employee') ?? ''
  const paramPunch = searchParams.get('punch')
  const paramStatus = searchParams.get('status')

  const initialStatus: AttendanceFilters['status'] =
    paramStatus === 'verified' ||
    paramStatus === 'pending' ||
    paramStatus === 'flagged' ||
    paramStatus === 'unmapped'
      ? paramStatus
      : 'all'

  const [tab, setTab] = useState<AttendanceTab>(() =>
    paramTab === 'unmapped' || paramStatus === 'unmapped' ? 'unmapped' : 'logs',
  )
  const [filters, setFilters] = useState<AttendanceFilters>(() => ({
    ...DEFAULT_ATTENDANCE_FILTERS,
    query: paramEmployee.trim(),
    status: paramStatus === 'unmapped' ? 'unmapped' : initialStatus,
  }))
  const [page, setPage] = useState(1)
  const [records, setRecords] = useState<AttendancePunch[]>([])
  const [employees, setEmployees] = useState<readonly EmployeeOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [dateError, setDateError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const reloadInFlight = useRef(false)

  const [selected, setSelected] = useState<AttendancePunch | null>(null)
  const [mapTarget, setMapTarget] = useState<AttendancePunch | null>(null)
  const [resolveTarget, setResolveTarget] = useState<AttendancePunch | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    fetchAttendanceDataset()
      .then((dataset) => {
        if (cancelled) return
        setRecords(dataset.records)
        setEmployees(dataset.employees)
        reloadInFlight.current = false
        setLoading(false)
        if (paramPunch) {
          const match = dataset.records.find(
            (record) =>
              record.id === paramPunch ||
              record.punchId === paramPunch ||
              record.deviceEventId === paramPunch,
          )
          if (match) setSelected(match)
        }
      })
      .catch((error) => {
        if (cancelled) return
        const message = toApiError(error).message.trim()
        setLoadError(message || LOAD_ERROR_FALLBACK)
        reloadInFlight.current = false
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey, paramPunch])

  useEffect(() => {
    if (paramTab === 'unmapped') setTab('unmapped')
    if (paramTab === 'logs') setTab('logs')
  }, [paramTab])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 6500)
    return () => window.clearTimeout(timer)
  }, [toast])

  const filtered = useMemo(
    () => filterAttendance(records, filters),
    [records, filters],
  )
  const pageWindow = useMemo(() => paginate(filtered, page), [filtered, page])
  const unmapped = useMemo(() => getUnmappedQueue(records), [records])
  const erp = useMemo(() => getErpSummary(records), [records])
  const canManage = can('attendance:manage')

  useEffect(() => {
    if (page !== pageWindow.page) setPage(pageWindow.page)
  }, [page, pageWindow.page])

  const dirty =
    filters.fromDate !== DEFAULT_ATTENDANCE_FILTERS.fromDate ||
    filters.toDate !== DEFAULT_ATTENDANCE_FILTERS.toDate ||
    filters.terminalId !== 'all' ||
    filters.shift !== 'all' ||
    filters.mode !== 'all' ||
    filters.status !== 'all' ||
    filters.query.trim().length > 0

  const changePage = (next: number) => {
    if (loading || !Number.isFinite(next)) return
    setPage(Math.min(Math.max(1, Math.trunc(next)), pageWindow.pageCount))
  }

  const updateFilters = (patch: Partial<AttendanceFilters>) => {
    const next = { ...filters }

    if (patch.query !== undefined) {
      next.query = patch.query.trim().length === 0 ? '' : patch.query
    }
    if (patch.terminalId !== undefined) {
      if (
        patch.terminalId === 'all' ||
        TERMINALS.some((terminal) => terminal.id === patch.terminalId)
      ) {
        next.terminalId = patch.terminalId
      }
    }
    if (
      patch.shift !== undefined &&
      SHIFT_VALUES.includes(patch.shift)
    ) {
      next.shift = patch.shift
    }
    if (patch.mode !== undefined && MODE_VALUES.includes(patch.mode)) {
      next.mode = patch.mode
    }
    if (patch.status !== undefined && STATUS_VALUES.includes(patch.status)) {
      next.status = patch.status
    }

    if (patch.fromDate !== undefined || patch.toDate !== undefined) {
      const nextFrom = patch.fromDate ?? filters.fromDate
      const nextTo = patch.toDate ?? filters.toDate
      if (!isValidDateKey(nextFrom) || !isValidDateKey(nextTo)) {
        setDateError('Enter a valid start and end date (YYYY-MM-DD).')
        return
      }
      if (nextFrom > nextTo) {
        setDateError('Start date must be on or before the end date.')
        return
      }
      next.fromDate = nextFrom
      next.toDate = nextTo
    }

    setDateError(null)
    setFilters(next)
    setPage(1)
  }

  const resetFilters = () => {
    setFilters({ ...DEFAULT_ATTENDANCE_FILTERS })
    setDateError(null)
    setPage(1)
  }

  const requestReload = () => {
    if (loading || reloadInFlight.current) return
    reloadInFlight.current = true
    setReloadKey((key) => key + 1)
  }

  const openMap = (record: AttendancePunch) => {
    setSelected(null)
    setMapTarget(record)
  }

  const openResolve = (record: AttendancePunch) => {
    setSelected(null)
    setResolveTarget(record)
  }

  const handleMapConfirm = (employee: EmployeeOption, reason: string) => {
    if (!mapTarget || !user) return
    const target = mapTarget
    const templateId = target.unmapped?.templateId ?? target.employeeCode

    setRecords((current) =>
      current.map((record) =>
        record.id === target.id
          ? resolveAttendancePunch(record, {
              action: 'mapped',
              employee,
              reason,
              resolvedBy: `${user.displayName} (${user.operatorId})`,
            })
          : record,
      ),
    )
    setMapTarget(null)
    setSelected(null)
    setToast({
      tone: 'success',
      message: `${templateId} mapped to ${employee.name} (${employee.code}). Punch requeued for ERP sync.`,
    })
  }

  const handleResolveConfirm = (
    action: 'flagged' | 'ignored',
    reason: string,
  ) => {
    if (!resolveTarget || !user) return
    const target = resolveTarget
    const templateId = target.unmapped?.templateId ?? target.employeeCode

    setRecords((current) =>
      current.map((record) =>
        record.id === target.id
          ? resolveAttendancePunch(record, {
              action,
              reason,
              resolvedBy: `${user.displayName} (${user.operatorId})`,
            })
          : record,
      ),
    )
    setResolveTarget(null)
    setSelected(null)
    setToast({
      tone: action === 'flagged' ? 'warning' : 'info',
      message:
        action === 'flagged'
          ? `${templateId} flagged for review. Punch excluded from ERP until resolved.`
          : `${templateId} ignored. Punch retained in the audit trail and excluded from ERP.`,
    })
  }

  const ToastIcon =
    toast?.tone === 'success'
      ? CheckCircle2
      : toast?.tone === 'warning'
        ? Flag
        : Info

  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Attendance Logs
            </h1>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-brand-700 ring-1 ring-inset ring-brand-100">
              Module 2
            </span>
          </div>
          <p className="mt-0.5 text-[12px] text-slate-500">
            Face and fingerprint punches ·{' '}
            {formatBusinessDate(ATTENDANCE_RANGE_START)} –{' '}
            {formatBusinessDate(ATTENDANCE_TODAY)} · all times Asia/Kolkata (IST)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1">
            <ClipboardList className="h-3 w-3 text-slate-400" />
            <span className="font-medium tabular-nums">{records.length}</span>{' '}
            punches
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700">
            <Wifi className="h-3 w-3" />
            Edge sync · {formatClock(ATTENDANCE_AS_OF_UTC)} IST
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1">
            <Database className="h-3 w-3 text-slate-400" />
            ERP {erp.synced} synced
            {erp.queued > 0 && ` · ${erp.queued} queued`}
            {erp.failed > 0 && ` · ${erp.failed} failed`}
          </span>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200">
        <div className="flex items-center gap-1" role="tablist" aria-label="Attendance views">
          <button
            id="attendance-logs-tab"
            type="button"
            role="tab"
            aria-selected={tab === 'logs'}
            aria-controls="attendance-logs-panel"
            onClick={() => {
              setTab('logs')
              setPage(1)
            }}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-[12px] font-medium transition ${
              tab === 'logs'
                ? 'border-brand-600 text-brand-800'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Attendance logs
            <span
              className={`rounded-full px-1.5 py-px text-[9.5px] font-semibold tabular-nums ${
                tab === 'logs'
                  ? 'bg-brand-100 text-brand-800'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {records.length}
            </span>
          </button>

          <button
            id="unmapped-queue-tab"
            type="button"
            role="tab"
            aria-selected={tab === 'unmapped'}
            aria-controls="unmapped-queue-panel"
            onClick={() => {
              setTab('unmapped')
              setPage(1)
            }}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-[12px] font-medium transition ${
              tab === 'unmapped'
                ? 'border-amber-500 text-amber-800'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Unmapped queue
            <span
              className={`rounded-full px-1.5 py-px text-[9.5px] font-semibold tabular-nums ${
                tab === 'unmapped'
                  ? 'bg-amber-100 text-amber-800'
                  : unmapped.length > 0
                    ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200'
                    : 'bg-slate-100 text-slate-500'
              }`}
            >
              {unmapped.length}
            </span>
          </button>
        </div>

        <p className="hidden text-[10px] text-slate-400 md:block">
          {tab === 'logs'
            ? `Showing ${filtered.length} of ${records.length} punches`
            : `${unmapped.length} templates awaiting resolution`}{' '}
          · Asia/Kolkata (UTC+05:30)
        </p>
      </div>

      {loadError ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Attendance data unavailable</p>
            <p className="mt-0.5 text-red-600">{loadError}</p>
            <button
              type="button"
              onClick={requestReload}
              disabled={loading}
              className="mt-1.5 font-medium text-red-800 underline underline-offset-2"
            >
              Retry request
            </button>
          </div>
        </div>
      ) : tab === 'logs' ? (
        <div
          id="attendance-logs-panel"
          role="tabpanel"
          aria-labelledby="attendance-logs-tab"
          className="space-y-3"
        >
          {dateError && (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700"
            >
              {dateError}
            </p>
          )}

          <AttendanceFilterBar
            filters={filters}
            dirty={dirty}
            onChange={updateFilters}
            onReset={resetFilters}
          />

          <AttendanceTable
            rows={pageWindow.rows}
            loading={loading}
            filtered={dirty}
            onSelect={setSelected}
            onResetFilters={resetFilters}
            pagination={
              !loading && filtered.length > 0 ? (
                <AttendancePagination
                  page={pageWindow.page}
                  pageCount={pageWindow.pageCount}
                  from={pageWindow.from}
                  to={pageWindow.to}
                  total={pageWindow.total}
                  onPageChange={changePage}
                />
              ) : undefined
            }
          />
        </div>
      ) : (
        <div
          id="unmapped-queue-panel"
          role="tabpanel"
          aria-labelledby="unmapped-queue-tab"
        >
          <UnmappedQueue
            records={unmapped}
            loading={loading}
            canManage={canManage}
            onInspect={setSelected}
            onMap={openMap}
            onResolve={openResolve}
            onShowLogs={() => {
              setTab('logs')
              setPage(1)
            }}
          />
        </div>
      )}

      <AttendancePunchDrawer
        punch={selected}
        onClose={() => setSelected(null)}
        onMap={openMap}
        onResolve={openResolve}
      />

      {mapTarget && (
        <MapEmployeeModal
          punch={mapTarget}
          employees={employees}
          onClose={() => setMapTarget(null)}
          onConfirm={handleMapConfirm}
        />
      )}

      {resolveTarget && (
        <ResolutionModal
          punch={resolveTarget}
          onClose={() => setResolveTarget(null)}
          onConfirm={handleResolveConfirm}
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
