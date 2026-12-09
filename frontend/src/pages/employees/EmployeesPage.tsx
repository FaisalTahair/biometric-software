import {
  CheckCircle2,
  Database,
  Info,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import {
  DEFAULT_EMPLOYEE_FILTERS,
  EMPLOYEE_PAGE_SIZE,
  EMPLOYEES_AS_OF_UTC,
  TEMPLATE_CAPACITY_LABEL,
  TEMPLATE_CAPACITY_NOTE,
  fetchEmployeeDataset,
  filterEmployees,
  findEmployeeByReference,
  formatClock,
  getEmployeeSummary,
  paginate,
  queueTemplatePush,
  sortEmployeesByName,
  updateEmployeeProfile,
} from '@/api'
import type {
  EmployeeFilters,
  EmployeeProfilePatch,
  EmployeeRecord,
  EmployeeSyncFilter,
  TemplateKind,
} from '@/api'
import { useAuth } from '@/store'

import { EmployeeDrawer } from './EmployeeDrawer'
import { EmployeeFilterBar } from './EmployeeFilterBar'
import { EmployeePagination } from './EmployeePagination'
import { EmployeeStats } from './EmployeeStats'
import { EmployeeTable } from './EmployeeTable'
import { TemplateSyncModal } from './TemplateSyncModal'

interface ToastState {
  tone: 'success' | 'info' | 'warning'
  message: string
}

function isSyncFilter(value: string | null): value is EmployeeSyncFilter {
  return (
    value === 'synced' ||
    value === 'pending_push' ||
    value === 'failed' ||
    value === 'not_enrolled'
  )
}

export function EmployeesPage() {
  const { user, can } = useAuth()
  const [searchParams] = useSearchParams()

  const paramEmployee = searchParams.get('employee') ?? ''
  const paramSync = searchParams.get('sync')

  const [employees, setEmployees] = useState<EmployeeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [filters, setFilters] = useState<EmployeeFilters>(() => ({
    ...DEFAULT_EMPLOYEE_FILTERS,
    sync: isSyncFilter(paramSync) ? paramSync : 'all',
  }))
  const [page, setPage] = useState(1)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pushTargetId, setPushTargetId] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    fetchEmployeeDataset()
      .then((dataset) => {
        if (cancelled) return
        setEmployees(dataset.employees)
        setLoading(false)
        if (paramEmployee) {
          const match = findEmployeeByReference(
            dataset.employees,
            paramEmployee,
          )
          if (match) setSelectedId(match.id)
        }
      })
      .catch(() => {
        if (cancelled) return
        setLoadError(
          'The employee roster could not be loaded from the LAN API.',
        )
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey, paramEmployee])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 6500)
    return () => window.clearTimeout(timer)
  }, [toast])

  const filtered = useMemo(
    () => sortEmployeesByName(filterEmployees(employees, filters)),
    [employees, filters],
  )
  const pageWindow = useMemo(
    () => paginate(filtered, page, EMPLOYEE_PAGE_SIZE),
    [filtered, page],
  )
  const summary = useMemo(() => getEmployeeSummary(employees), [employees])

  const selected =
    employees.find((employee) => employee.id === selectedId) ?? null
  const pushTarget =
    employees.find((employee) => employee.id === pushTargetId) ?? null
  const canManage = can('employees:manage')

  useEffect(() => {
    if (page !== pageWindow.page) setPage(pageWindow.page)
  }, [page, pageWindow.page])

  const dirty =
    filters.query.trim().length > 0 ||
    filters.department !== 'all' ||
    filters.shift !== 'all' ||
    filters.status !== 'all' ||
    filters.sync !== 'all'

  const updateFilters = (patch: Partial<EmployeeFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  const resetFilters = () => {
    setFilters({ ...DEFAULT_EMPLOYEE_FILTERS })
    setPage(1)
  }

  const handleSaveProfile = (patch: EmployeeProfilePatch) => {
    if (!selected || !user) return
    const actor = `${user.displayName} (${user.operatorId})`
    const target = selected

    setEmployees((current) =>
      current.map((employee) =>
        employee.id === target.id
          ? updateEmployeeProfile(employee, patch, actor)
          : employee,
      ),
    )
    setToast({
      tone: 'success',
      message: `${target.code} profile updated. Change recorded in the audit trail.`,
    })
  }

  const openPush = (employee: EmployeeRecord) => {
    setPushTargetId(employee.id)
    setSelectedId(null)
  }

  const handlePushConfirm = (
    modalities: TemplateKind[],
    reason: string,
  ) => {
    if (!pushTarget || !user) return
    const target = pushTarget
    const actor = `${user.displayName} (${user.operatorId})`
    const labels = modalities
      .map((kind) => (kind === 'face' ? 'Face' : 'Fingerprint'))
      .join(' + ')
    const affected = target.terminalSync.filter((row) =>
      modalities.includes(row.kind),
    ).length

    setEmployees((current) =>
      current.map((employee) =>
        employee.id === target.id
          ? queueTemplatePush(employee, {
              modalities,
              reason,
              requestedBy: actor,
            })
          : employee,
      ),
    )
    setPushTargetId(null)
    setToast({
      tone: 'success',
      message: `${labels} template push queued for ${target.code}. ${affected} terminals will publish on the next heartbeat.`,
    })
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
              Employees &amp; Biometrics
            </h1>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-brand-700 ring-1 ring-inset ring-brand-100">
              Module 3
            </span>
          </div>
          <p className="mt-0.5 text-[12px] text-slate-500">
            Roster, enrollment and terminal template sync · {TEMPLATE_CAPACITY_NOTE}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1">
            <Users className="h-3 w-3 text-slate-400" />
            <span className="font-medium tabular-nums">
              {loading ? '—' : summary.total.toLocaleString('en-IN')}
            </span>{' '}
            roster
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700">
            <UserCheck className="h-3 w-3" />
            {loading ? '—' : summary.active.toLocaleString('en-IN')} active
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1">
            <Database className="h-3 w-3 text-slate-400" />
            {TEMPLATE_CAPACITY_LABEL} cap / terminal
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[9.5px] text-slate-500">
            Roster synced {formatClock(EMPLOYEES_AS_OF_UTC)} IST
          </span>
        </div>
      </header>

      {loadError ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Employee data unavailable</p>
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
          <EmployeeStats summary={summary} loading={loading} />

          <EmployeeFilterBar
            filters={filters}
            dirty={dirty}
            onChange={updateFilters}
            onReset={resetFilters}
          />

          <EmployeeTable
            rows={pageWindow.rows}
            loading={loading}
            filtered={dirty}
            onSelect={(record) => setSelectedId(record.id)}
            onResetFilters={resetFilters}
            pagination={
              !loading && filtered.length > 0 ? (
                <EmployeePagination
                  page={pageWindow.page}
                  pageCount={pageWindow.pageCount}
                  from={pageWindow.from}
                  to={pageWindow.to}
                  total={pageWindow.total}
                  filtered={dirty}
                  onPageChange={setPage}
                />
              ) : undefined
            }
          />
        </>
      )}

      <EmployeeDrawer
        employee={selected}
        canManage={canManage}
        onClose={() => setSelectedId(null)}
        onSaveProfile={handleSaveProfile}
        onPushTemplates={openPush}
      />

      {pushTarget && (
        <TemplateSyncModal
          employee={pushTarget}
          onClose={() => setPushTargetId(null)}
          onConfirm={handlePushConfirm}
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
