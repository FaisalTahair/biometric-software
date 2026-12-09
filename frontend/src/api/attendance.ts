/**
 * Attendance logs mock API — Module 2 only.
 *
 * Mirrors the planned FastAPI contract (GET /api/v1/attendance, /attendance/unmapped).
 * Records span several business days so date-range filters and pagination are testable.
 */

import { DISPLAY_TIME_ZONE, TERMINALS } from './dashboard'
import type { BiometricMode, PunchDirection, ShiftCode } from './dashboard'

export type AttendanceStatus = 'verified' | 'pending' | 'flagged' | 'unmapped'
export type ErpSyncStatus = 'synced' | 'queued' | 'failed' | 'skipped'
export type UnmappedResolutionAction = 'mapped' | 'flagged' | 'ignored'

export const ATTENDANCE_TODAY = '2026-12-07'
export const ATTENDANCE_RANGE_START = '2026-12-01'
export const ATTENDANCE_PAGE_SIZE = 10

/** Fixed "server now" used by the mock generator and queue ageing (15:15 IST). */
export const ATTENDANCE_AS_OF_UTC = '2026-12-07T09:45:00Z'
const MOCK_NOW_UTC = Date.parse(ATTENDANCE_AS_OF_UTC)

export interface UnmappedResolution {
  action: UnmappedResolutionAction
  templateId: string
  reason: string
  resolvedBy: string
  resolvedAtUtc: string
  employeeId?: string
}

export interface EmployeeOption {
  id: string
  code: string
  name: string
  department: string
}

export interface AttendancePunch {
  id: string
  punchId: string
  deviceEventId: string
  employeeId: string | null
  employeeCode: string
  employeeName: string
  department: string
  mode: BiometricMode
  terminalId: string
  terminalName: string
  terminalLocation: string
  punchType: PunchDirection
  shift: ShiftCode
  businessDate: string
  occurredAtUtc: string
  ntpTimeUtc: string
  receivedAtUtc: string
  clockOffsetMs: number
  timeZone: string
  status: AttendanceStatus
  statusNote?: string
  matchScore: number | null
  method: '1:1' | '1:N' | 'none'
  photoRef: string | null
  auditRef: string
  erp: {
    status: ErpSyncStatus
    batchId?: string
    syncedAtUtc?: string
    message?: string
  }
  source: 'edge_sync' | 'live_stream'
  unmapped?: {
    templateId: string
    firstSeenAtUtc: string
    occurrences: number
  }
  resolution?: UnmappedResolution
}

export interface AttendanceFilters {
  fromDate: string
  toDate: string
  terminalId: string
  shift: ShiftCode | 'all'
  mode: BiometricMode | 'all'
  status: AttendanceStatus | 'all'
  query: string
}

export const DEFAULT_ATTENDANCE_FILTERS: AttendanceFilters = {
  fromDate: ATTENDANCE_RANGE_START,
  toDate: ATTENDANCE_TODAY,
  terminalId: 'all',
  shift: 'all',
  mode: 'all',
  status: 'all',
  query: '',
}

export const ATTENDANCE_EMPLOYEES: readonly EmployeeOption[] = [
  { id: 'emp-1042', code: 'EMP-1042', name: 'Priya Nair', department: 'Production' },
  { id: 'emp-1088', code: 'EMP-1088', name: 'Rakesh Kumar', department: 'Production' },
  { id: 'emp-1120', code: 'EMP-1120', name: 'Ananya Deshmukh', department: 'Quality Assurance' },
  { id: 'emp-1156', code: 'EMP-1156', name: 'Suresh Menon', department: 'Stores' },
  { id: 'emp-1203', code: 'EMP-1203', name: 'Farhan Sheikh', department: 'Maintenance' },
  { id: 'emp-1219', code: 'EMP-1219', name: 'Kavita Joshi', department: 'Human Resources' },
  { id: 'emp-1244', code: 'EMP-1244', name: 'Vikram Rao', department: 'Security' },
  { id: 'emp-1277', code: 'EMP-1277', name: 'Neha Verma', department: 'Production' },
  { id: 'emp-1301', code: 'EMP-1301', name: 'Arjun Pillai', department: 'Production' },
  { id: 'emp-1330', code: 'EMP-1330', name: 'Meera Krishnan', department: 'Quality Assurance' },
  { id: 'emp-1355', code: 'EMP-1355', name: 'Sandeep Yadav', department: 'Stores' },
  { id: 'emp-1362', code: 'EMP-1362', name: 'Ritu Agarwal', department: 'Production' },
  { id: 'emp-1388', code: 'EMP-1388', name: 'Imran Qureshi', department: 'Maintenance' },
  { id: 'emp-1401', code: 'EMP-1401', name: 'Deepak Chawla', department: 'Production' },
  { id: 'emp-1407', code: 'EMP-1407', name: 'Sneha Kulkarni', department: 'Quality Assurance' },
  { id: 'emp-1412', code: 'EMP-1412', name: 'Harish Patel', department: 'Stores' },
  { id: 'emp-1420', code: 'EMP-1420', name: 'Aisha Khan', department: 'Human Resources' },
  { id: 'emp-1425', code: 'EMP-1425', name: 'Nikhil Jain', department: 'Maintenance' },
  { id: 'emp-1433', code: 'EMP-1433', name: 'Divya Iyer', department: 'Production' },
  { id: 'emp-1440', code: 'EMP-1440', name: 'Rahul Bose', department: 'Security' },
]

/* ------------------------------------------------------------------ */
/* Deterministic mock generation                                       */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number): () => number {
  let state = seed
  return () => {
    state += 0x6d2b79f5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const dateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: DISPLAY_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function businessDateOf(iso: string): string {
  return dateKeyFormatter.format(new Date(iso))
}

const FACE_TERMINALS = TERMINALS.filter((terminal) => terminal.mode === 'face')
const PRINT_TERMINALS = TERMINALS.filter((terminal) => terminal.mode === 'fingerprint')

function buildAttendancePunches(): AttendancePunch[] {
  const random = mulberry32(0x5eed2026)
  const records: AttendancePunch[] = []
  const perDay = [22, 14, 12, 10, 10, 9, 7] // 07 Dec → 01 Dec
  let serial = 0

  perDay.forEach((count, dayIndex) => {
    const day = 7 - dayIndex
    const isToday = day === 7

    for (let index = 0; index < count; index += 1) {
      const shiftRoll = random()
      const shift: ShiftCode = isToday
        ? random() < 0.55
          ? 'A'
          : 'B'
        : shiftRoll < 0.42
          ? 'A'
          : shiftRoll < 0.86
            ? 'B'
            : 'C'

      let hour: number
      if (shift === 'A') {
        hour = 6 + Math.floor(random() * 8)
      } else if (shift === 'B') {
        hour = isToday
          ? 14 + (random() < 0.45 ? 1 : 0)
          : 14 + Math.floor(random() * 8)
      } else {
        hour = random() < 0.5 ? 22 + Math.floor(random() * 2) : Math.floor(random() * 5)
      }

      let minute = Math.floor(random() * 60)
      if (isToday && hour >= 15) {
        hour = 15
        minute = Math.min(minute, 12)
      }

      const second = Math.floor(random() * 60)
      const occurred = new Date(
        Date.UTC(2026, 11, day, hour - 5, minute - 30, second),
      )
      const occurredIso = occurred.toISOString()
      const dateKey = businessDateOf(occurredIso)
      const mmdd = dateKey.slice(5).replace('-', '')

      const mode: BiometricMode = random() < 0.55 ? 'face' : 'fingerprint'
      const terminalPool = mode === 'face' ? FACE_TERMINALS : PRINT_TERMINALS
      const terminal = terminalPool[Math.floor(random() * terminalPool.length)]
      const clockOffsetMs =
        terminal.id === 'FP-02'
          ? 2140
          : Math.round((random() - 0.5) * 40)

      const isUnmapped = serial % 15 === 4
      const statusRoll = random()
      const status: AttendanceStatus = isUnmapped
        ? 'unmapped'
        : statusRoll < 0.8
          ? 'verified'
          : statusRoll < 0.91
            ? 'pending'
            : 'flagged'

      const employee =
        ATTENDANCE_EMPLOYEES[
          Math.floor(random() * ATTENDANCE_EMPLOYEES.length)
        ]

      const matchScore =
        status === 'verified'
          ? Number((96 + random() * 3.7).toFixed(1))
          : status === 'flagged'
            ? Number((55 + random() * 33).toFixed(1))
            : null

      const method: AttendancePunch['method'] =
        status === 'pending' ? 'none' : mode === 'face' ? '1:N' : '1:1'
      const templateId = `TPL-${8842 + Math.floor(serial / 15)}`

      const ntpIso = new Date(occurred.getTime() + clockOffsetMs).toISOString()
      const receivedIso = new Date(occurred.getTime() + 280 + random() * 900).toISOString()
      const ageMinutes = (MOCK_NOW_UTC - occurred.getTime()) / 60000

      let erp: AttendancePunch['erp']
      if (status === 'unmapped') {
        erp = { status: 'skipped', message: 'Blocked: template is not mapped to an employee.' }
      } else if (status === 'flagged') {
        erp = { status: 'skipped', message: 'Excluded from ERP until the flag is resolved.' }
      } else if (serial % 29 === 11) {
        erp = { status: 'failed', message: 'ERP rejected the batch: duplicate punch reference.' }
      } else if (status === 'pending' || ageMinutes < 20) {
        erp = { status: 'queued', batchId: `ERP-${mmdd}-0${1 + (serial % 4)}` }
      } else {
        erp = {
          status: 'synced',
          batchId: `ERP-${mmdd}-0${1 + (serial % 4)}`,
          syncedAtUtc: new Date(
            occurred.getTime() + 4 * 60000 + random() * 16 * 60000,
          ).toISOString(),
        }
      }

      const occurrences = 2 + Math.floor(random() * 5)

      records.push({
        id: `att-${String(serial + 1).padStart(3, '0')}`,
        punchId: `PCH-${mmdd}-${String(1000 + serial)}`,
        deviceEventId: `${terminal.id.replace('-', '')}-${mmdd}-${String(4000 + serial)}`,
        employeeId: status === 'unmapped' ? null : employee.id,
        employeeCode: status === 'unmapped' ? templateId : employee.code,
        employeeName: status === 'unmapped' ? 'Unmapped template' : employee.name,
        department: status === 'unmapped' ? '—' : employee.department,
        mode,
        terminalId: terminal.id,
        terminalName: terminal.name,
        terminalLocation: terminal.location,
        punchType: random() < 0.5 ? 'IN' : 'OUT',
        shift,
        businessDate: dateKey,
        occurredAtUtc: occurredIso,
        ntpTimeUtc: ntpIso,
        receivedAtUtc: receivedIso,
        clockOffsetMs,
        timeZone: DISPLAY_TIME_ZONE,
        status,
        statusNote:
          status === 'pending'
            ? 'Awaiting server-side verification.'
            : status === 'flagged'
              ? 'Rule engine flagged overlapping punches within 2 minutes.'
              : status === 'unmapped'
                ? 'Template is not linked to an active employee record.'
                : undefined,
        matchScore,
        method,
        photoRef: `punch_photos/${dateKey.replaceAll('-', '/')}/${terminal.id}/${String(serial + 1).padStart(4, '0')}.jpg`,
        auditRef: `AUD-${dateKey.replaceAll('-', '')}-${String(1000 + serial)}`,
        erp,
        source: ageMinutes < 15 ? 'live_stream' : 'edge_sync',
        unmapped:
          status === 'unmapped'
            ? {
                templateId,
                firstSeenAtUtc: new Date(
                  occurred.getTime() - occurrences * 47 * 60000,
                ).toISOString(),
                occurrences,
              }
            : undefined,
      })

      serial += 1
    }
  })

  return records.sort(
    (left, right) =>
      new Date(right.occurredAtUtc).getTime() - new Date(left.occurredAtUtc).getTime(),
  )
}

export const ATTENDANCE_PUNCHES: readonly AttendancePunch[] = buildAttendancePunches()

/* ------------------------------------------------------------------ */
/* Query helpers                                                       */
/* ------------------------------------------------------------------ */

export interface ErpSummary {
  total: number
  synced: number
  queued: number
  failed: number
  skipped: number
}

export interface AttendanceDataset {
  records: AttendancePunch[]
  employees: readonly EmployeeOption[]
  generatedAtUtc: string
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))

export async function fetchAttendanceDataset(): Promise<AttendanceDataset> {
  await wait(320)
  return {
    records: [...ATTENDANCE_PUNCHES],
    employees: ATTENDANCE_EMPLOYEES,
    generatedAtUtc: new Date().toISOString(),
  }
}

export function filterAttendance(
  records: readonly AttendancePunch[],
  filters: AttendanceFilters,
): AttendancePunch[] {
  const query = filters.query.trim().toLowerCase()

  return records.filter((record) => {
    if (record.businessDate < filters.fromDate) return false
    if (record.businessDate > filters.toDate) return false
    if (filters.terminalId !== 'all' && record.terminalId !== filters.terminalId) {
      return false
    }
    if (filters.shift !== 'all' && record.shift !== filters.shift) return false
    if (filters.mode !== 'all' && record.mode !== filters.mode) return false
    if (filters.status !== 'all' && record.status !== filters.status) return false
    if (!query) return true

    return [
      record.employeeName,
      record.employeeCode,
      record.punchId,
      record.deviceEventId,
      record.terminalName,
      record.terminalId,
    ]
      .join(' ')
      .toLowerCase()
      .includes(query)
  })
}

export function getUnmappedQueue(
  records: readonly AttendancePunch[],
): AttendancePunch[] {
  return records.filter((record) => record.status === 'unmapped')
}

export function getErpSummary(records: readonly AttendancePunch[]): ErpSummary {
  return records.reduce<ErpSummary>(
    (summary, record) => {
      summary.total += 1
      summary[record.erp.status] += 1
      return summary
    },
    { total: 0, synced: 0, queued: 0, failed: 0, skipped: 0 },
  )
}

/** Oldest unresolved templates first — the work queue is FIFO by first sighting. */
export function sortUnmappedOldestFirst(
  records: readonly AttendancePunch[],
): AttendancePunch[] {
  return [...records].sort((left, right) => {
    const leftAt = left.unmapped?.firstSeenAtUtc ?? left.occurredAtUtc
    const rightAt = right.unmapped?.firstSeenAtUtc ?? right.occurredAtUtc
    return leftAt.localeCompare(rightAt)
  })
}

export interface PageWindow<T> {
  rows: T[]
  page: number
  pageCount: number
  total: number
  from: number
  to: number
}

export function paginate<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number = ATTENDANCE_PAGE_SIZE,
): PageWindow<T> {
  const total = items.length
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(1, requestedPage), pageCount)
  const start = (page - 1) * pageSize
  const rows = items.slice(start, start + pageSize)

  return {
    rows: [...rows],
    page,
    pageCount,
    total,
    from: total === 0 ? 0 : start + 1,
    to: Math.min(total, start + pageSize),
  }
}

export type ResolveAttendancePunchInput =
  | {
      action: 'mapped'
      employee: EmployeeOption
      reason: string
      resolvedBy: string
      resolvedAtUtc?: string
    }
  | {
      action: 'flagged' | 'ignored'
      reason: string
      resolvedBy: string
      resolvedAtUtc?: string
    }

/**
 * Applies a mocked maker-checker resolution to an unmapped punch.
 * Mapped punches re-enter the ERP queue; flagged/ignored punches stay out of sync.
 */
export function resolveAttendancePunch(
  record: AttendancePunch,
  input: ResolveAttendancePunchInput,
): AttendancePunch {
  if (record.status !== 'unmapped') return record

  const resolvedAtUtc = input.resolvedAtUtc ?? new Date().toISOString()
  const reason = input.reason.trim()
  const templateId = record.unmapped?.templateId ?? record.employeeCode
  const resolution: UnmappedResolution = {
    action: input.action,
    templateId,
    reason,
    resolvedBy: input.resolvedBy,
    resolvedAtUtc,
  }

  if (input.action === 'mapped') {
    const employee = input.employee
    return {
      ...record,
      employeeId: employee.id,
      employeeCode: employee.code,
      employeeName: employee.name,
      department: employee.department,
      status: 'verified',
      method: record.mode === 'face' ? '1:N' : '1:1',
      statusNote: `Mapped from template ${templateId} by ${input.resolvedBy}. Requeued for ERP sync.`,
      erp: {
        status: 'queued',
        batchId: `ERP-${record.businessDate.slice(5).replace('-', '')}-M${record.id.slice(-3)}`,
        message: 'Requeued after manual template mapping.',
      },
      resolution: { ...resolution, employeeId: employee.id },
    }
  }

  const ignored = input.action === 'ignored'
  return {
    ...record,
    status: 'flagged',
    statusNote: ignored
      ? `Ignored from the unmapped queue by ${input.resolvedBy}: ${reason}`
      : `Flagged from the unmapped queue by ${input.resolvedBy}: ${reason}`,
    erp: {
      status: 'skipped',
      message: ignored
        ? 'Ignored by operator; not sent to ERP.'
        : 'Flagged for review; not sent to ERP.',
    },
    resolution,
  }
}

/* ------------------------------------------------------------------ */
/* Display formatters                                                  */
/* ------------------------------------------------------------------ */

const businessDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'short',
  day: '2-digit',
  month: 'short',
})

export function formatBusinessDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  if (!year || !month || !day) return dateKey
  return businessDateFormatter.format(new Date(Date.UTC(year, month - 1, day)))
}

export function formatElapsed(
  fromIso: string,
  toIso: string = ATTENDANCE_AS_OF_UTC,
): string {
  const minutes = Math.max(
    0,
    Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000),
  )
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours < 24) {
    return rest === 0 ? `${hours} h` : `${hours} h ${rest} m`
  }
  const days = Math.floor(hours / 24)
  const remHours = hours % 24
  return remHours === 0 ? `${days} d` : `${days} d ${remHours} h`
}
