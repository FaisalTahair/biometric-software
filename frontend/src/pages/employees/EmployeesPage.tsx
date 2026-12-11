import {
  CheckCircle2,
  Database,
  Info,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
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
  toApiError,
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

const CONTROL_CHAR = /[\u0000-\u001f\u007f]/
const CONTROL_CHAR_GLOBAL = /[\u0000-\u001f\u007f]/g
const MAX_QUERY_LENGTH = 80
const MAX_CHOICE_LENGTH = 48
const MAX_REFERENCE_LENGTH = 120
const MAX_PROFILE_TEXT_LENGTH = 120
const MAX_PUSH_REASON_LENGTH = 240
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const REQUIRED_PROFILE_KEYS = new Set([
  'name',
  'fullName',
  'displayName',
  'code',
  'employeeCode',
  'employeeId',
  'department',
  'designation',
])
const NAME_PROFILE_KEYS = new Set(['name', 'fullName', 'displayName'])
const EMAIL_KEY_PATTERN = /email/i
const NUMERIC_KEY_PATTERN = /(count|age|capacity|limit|score|weight)/i
const LOAD_ERROR_FALLBACK =
  'The employee roster could not be loaded from the LAN API.'

function sanitizeSearchInput(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(CONTROL_CHAR_GLOBAL, '').slice(0, maxLength)
}

function sanitizeChoice(value: unknown): string
function sanitizeChoice<T extends string>(value: T, fallback: T): T
function sanitizeChoice(value: unknown, fallback = 'all'): string {
  if (typeof value !== 'string') return fallback
  const cleaned = value
    .replace(CONTROL_CHAR_GLOBAL, '')
    .trim()
    .slice(0, MAX_CHOICE_LENGTH)
  return cleaned || fallback
}

function fieldLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (character) => character.toUpperCase())
}

function validateProfilePatch(patch: EmployeeProfilePatch): string | null {
  if (!patch || typeof patch !== 'object') {
    return 'Profile changes could not be read. Please retry.'
  }
  const entries = Object.entries(
    patch as unknown as Record<string, unknown>,
  )
  if (entries.length === 0) return 'No profile changes were detected.'

  for (const [key, value] of entries) {
    const label = fieldLabel(key)
    if (typeof value === 'string') {
      if (CONTROL_CHAR.test(value)) {
        return `${label} contains unsupported characters.`
      }
      const trimmed = value.trim()
      if (REQUIRED_PROFILE_KEYS.has(key) && trimmed.length === 0) {
        return `${label} is required.`
      }
      if (
        trimmed !== value &&
        (REQUIRED_PROFILE_KEYS.has(key) || EMAIL_KEY_PATTERN.test(key))
      ) {
        return `${label} cannot start or end with spaces.`
      }
      if (
        NAME_PROFILE_KEYS.has(key) &&
        trimmed.length > 0 &&
        trimmed.length < 2
      ) {
        return `${label} must be at least 2 characters.`
      }
      if (trimmed.length > MAX_PROFILE_TEXT_LENGTH) {
        return `${label} must be ${MAX_PROFILE_TEXT_LENGTH} characters or fewer.`
      }
      if (
        EMAIL_KEY_PATTERN.test(key) &&
        trimmed.length > 0 &&
        !EMAIL_PATTERN.test(trimmed)
      ) {
        return `Enter a valid email address for ${label.toLowerCase()}.`
      }
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        return `${label} must be a valid number.`
      }
      if (NUMERIC_KEY_PATTERN.test(key) && value < 0) {
        return `${label} cannot be negative.`
      }
    }
  }
  return null
}

// Strips stack traces and control characters from API failures before display.
function describeApiError(error: unknown, fallback: string): string {
  const normalized: unknown = toApiError(error)
  const raw =
    typeof normalized === 'string'
      ? normalized
      : normalized &&
          typeof normalized === 'object' &&
          'message' in normalized
        ? String((normalized as { message?: unknown }).message ?? '')
        : ''
  const firstLine = raw
    .replace(CONTROL_CHAR_GLOBAL, ' ')
    .split('\n')[0]
    .trim()
  return firstLine ? firstLine.slice(0, 180) : fallback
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
  const saveLockRef = useRef(false)
  const pushLockRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    fetchEmployeeDataset()
      .then((dataset) => {
        if (cancelled) return
        const roster = Array.isArray(dataset.employees)
          ? dataset.employees
          : []
        setEmployees(roster)
        setLoading(false)
        const reference = sanitizeSearchInput(
          paramEmployee,
          MAX_REFERENCE_LENGTH,
        ).trim()
        if (reference) {
          const match = findEmployeeByReference(roster, reference)
          if (match) setSelectedId(match.id)
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLoadError(describeApiError(error, LOAD_ERROR_FALLBACK))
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

  const safeFilters = useMemo<EmployeeFilters>(
    () => ({
      ...filters,
      query: sanitizeSearchInput(filters.query, MAX_QUERY_LENGTH).trim(),
      department: sanitizeChoice(filters.department),
      shift: sanitizeChoice(filters.shift, 'all'),
      status: sanitizeChoice(filters.status, 'all'),
      sync: isSyncFilter(filters.sync) ? filters.sync : 'all',
    }),
    [filters],
  )

  const filtered = useMemo(
    () => sortEmployeesByName(filterEmployees(employees, safeFilters)),
    [employees, safeFilters],
  )
  const safePage =
    Number.isFinite(page) && page > 0 ? Math.trunc(page) : 1
  const pageWindow = useMemo(
    () => paginate(filtered, safePage, EMPLOYEE_PAGE_SIZE),
    [filtered, safePage],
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
    safeFilters.query.length > 0 ||
    safeFilters.department !== 'all' ||
    safeFilters.shift !== 'all' ||
    safeFilters.status !== 'all' ||
    safeFilters.sync !== 'all'

  const updateFilters = (patch: Partial<EmployeeFilters>) => {
    setFilters((current) => {
      const next: EmployeeFilters = { ...current, ...patch }
      next.query = sanitizeSearchInput(next.query, MAX_QUERY_LENGTH)
      next.department = sanitizeChoice(next.department)
      next.shift = sanitizeChoice(next.shift, 'all')
      next.status = sanitizeChoice(next.status, 'all')
      next.sync = isSyncFilter(next.sync) ? next.sync : 'all'
      return next
    })
    setPage(1)
  }

  const resetFilters = () => {
    setFilters({ ...DEFAULT_EMPLOYEE_FILTERS })
    setPage(1)
  }

  const handleSaveProfile = (patch: EmployeeProfilePatch) => {
    if (saveLockRef.current) {
      setToast({
        tone: 'warning',
        message: 'A profile save is already in progress. Please wait.',
      })
      return
    }
    if (!user || !selected) {
      setToast({
        tone: 'warning',
        message: 'Select an employee and sign in before saving profile changes.',
      })
      return
    }
    const displayName =
      typeof user.displayName === 'string' ? user.displayName.trim() : ''
    const operatorId =
      typeof user.operatorId === 'string' ? user.operatorId.trim() : ''
    if (!displayName || !operatorId) {
      setToast({
        tone: 'warning',
        message: 'Your operator details are incomplete. Sign in again to save.',
      })
      return
    }
    const validationError = validateProfilePatch(patch)
    if (validationError) {
      setToast({ tone: 'warning', message: validationError })
      return
    }

    const actor = `${displayName} (${operatorId})`
    const target = selected
    saveLockRef.current = true
    try {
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
    } finally {
      saveLockRef.current = false
    }
  }

  const openPush = (employee: EmployeeRecord) => {
    setPushTargetId(employee.id)
    setSelectedId(null)
  }

  const handlePushConfirm = (
    modalities: TemplateKind[],
    reason: string,
  ) => {
    if (pushLockRef.current) {
      setToast({
        tone: 'warning',
        message: 'A template push is already being queued. Please wait.',
      })
      return
    }
    if (!pushTarget || !user) {
      setToast({
        tone: 'warning',
        message: 'Select an employee and sign in before pushing templates.',
      })
      return
    }
    const cleanModalities: TemplateKind[] = Array.isArray(modalities)
      ? Array.from(
          new Set(
            modalities.filter(
              (kind): kind is TemplateKind =>
                typeof kind === 'string' &&
                kind.length > 0 &&
                kind.length <= 32 &&
                !CONTROL_CHAR.test(kind),
            ),
          ),
        )
      : []
    if (cleanModalities.length === 0) {
      setToast({
        tone: 'warning',
        message: 'Select at least one biometric modality to push.',
      })
      return
    }
    const cleanReason =
      typeof reason === 'string'
        ? reason.replace(CONTROL_CHAR_GLOBAL, ' ').trim()
        : ''
    if (!cleanReason) {
      setToast({
        tone: 'warning',
        message: 'A reason is required before queueing a template push.',
      })
      return
    }
    if (cleanReason.length > MAX_PUSH_REASON_LENGTH) {
      setToast({
        tone: 'warning',
        message: `The reason must be ${MAX_PUSH_REASON_LENGTH} characters or fewer.`,
      })
      return
    }
    const displayName =
      typeof user.displayName === 'string' ? user.displayName.trim() : ''
    const operatorId =
      typeof user.operatorId === 'string' ? user.operatorId.trim() : ''
    if (!displayName || !operatorId) {
      setToast({
        tone: 'warning',
        message: 'Your operator details are incomplete. Sign in again to push.',
      })
      return
    }

    const target = pushTarget
    const actor = `${displayName} (${operatorId})`
    const labels = cleanModalities
      .map((kind) => (kind === 'face' ? 'Face' : 'Fingerprint'))
      .join(' + ')
    const affected = target.terminalSync.filter((row) =>
      cleanModalities.includes(row.kind),
    ).length

    pushLockRef.current = true
    try {
      setEmployees((current) =>
        current.map((employee) =>
          employee.id === target.id
            ? queueTemplatePush(employee, {
                modalities: cleanModalities,
                reason: cleanReason,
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
    } finally {
      pushLockRef.current = false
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
