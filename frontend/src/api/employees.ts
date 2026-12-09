/**
 * Employees & biometrics mock API — Module 3 only.
 *
 * Mirrors the planned FastAPI contract (GET /api/v1/employees, /employees/{code}/templates).
 * The roster mirrors the dashboard headcount (1,412) while template sync is generated
 * deterministically so filters, pagination and push actions remain testable.
 *
 * Capacity note: every terminal is specified for 5,000+ face templates and
 * 5,000+ fingerprint templates. The UI surfaces that scale in roster stats,
 * the detail drawer and the push confirmation dialog.
 */

import { ATTENDANCE_AS_OF_UTC, ATTENDANCE_EMPLOYEES } from './attendance'
import { TERMINALS } from './dashboard'
import type { ShiftCode } from './dashboard'

export type EmployeeStatus = 'active' | 'inactive'
export type TemplateStatus = 'synced' | 'pending_push' | 'failed' | 'not_enrolled'
export type TemplateKind = 'face' | 'fingerprint'
export type EmployeeSyncFilter = Exclude<TemplateStatus, never>

export const EMPLOYEES_AS_OF_UTC = ATTENDANCE_AS_OF_UTC
export const EMPLOYEE_PAGE_SIZE = 10
export const TEMPLATE_CAPACITY_PER_TERMINAL = 5000
export const TEMPLATE_CAPACITY_LABEL = '5,000+'
export const TEMPLATE_CAPACITY_NOTE =
  '5,000+ face · 5,000+ fingerprint capacity per terminal'

export const DEPARTMENTS = [
  'Production',
  'Quality Assurance',
  'Stores',
  'Maintenance',
  'Human Resources',
  'Security',
  'Finance',
  'IT & Systems',
  'Logistics',
  'Administration',
] as const

export type Department = (typeof DEPARTMENTS)[number]

export const DESIGNATIONS_BY_DEPARTMENT: Record<
  Department,
  readonly string[]
> = {
  Production: [
    'Line Operator',
    'Machine Operator',
    'Shift Supervisor',
    'Production Engineer',
    'Assembly Technician',
  ],
  'Quality Assurance': [
    'QA Inspector',
    'QA Engineer',
    'Lab Analyst',
    'Quality Supervisor',
  ],
  Stores: [
    'Store Keeper',
    'Inventory Clerk',
    'Stores Supervisor',
    'Dispatch Assistant',
  ],
  Maintenance: [
    'Maintenance Technician',
    'Electrician',
    'Mechanical Engineer',
    'Maintenance Supervisor',
  ],
  'Human Resources': [
    'HR Executive',
    'Payroll Officer',
    'HR Business Partner',
    'HR Manager',
  ],
  Security: [
    'Security Guard',
    'Security Supervisor',
    'CCTV Operator',
    'Gate Marshal',
  ],
  Finance: [
    'Accounts Executive',
    'Accountant',
    'Finance Manager',
    'Billing Clerk',
  ],
  'IT & Systems': [
    'IT Support Engineer',
    'Network Engineer',
    'Systems Administrator',
    'Helpdesk Analyst',
  ],
  Logistics: [
    'Dispatch Clerk',
    'Logistics Coordinator',
    'Warehouse Supervisor',
    'Transport Planner',
  ],
  Administration: [
    'Admin Executive',
    'Front Desk Officer',
    'Facility Coordinator',
    'Office Assistant',
  ],
}

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface TemplateSummary {
  kind: TemplateKind
  /** Null when the employee is not enrolled for this modality. */
  templateId: string | null
  status: TemplateStatus
  enrolled: boolean
  /** Number of stored samples/templates for the modality on the server. */
  templateCount: number
  quality: number | null
  enrolledAtUtc: string | null
  lastPushAtUtc: string | null
  lastError: string | null
}

export interface TerminalTemplateSync {
  terminalId: string
  kind: TemplateKind
  status: TemplateStatus
  syncedAtUtc: string | null
  queuedAtUtc: string | null
  lastError: string | null
}

export type EmployeeAuditAction =
  | 'template_enrolled'
  | 'template_synced'
  | 'template_push_queued'
  | 'profile_updated'

export interface EmployeeAuditEntry {
  id: string
  action: EmployeeAuditAction
  detail: string
  actor: string
  atUtc: string
}

export interface EmployeeRecord {
  id: string
  code: string
  name: string
  department: string
  designation: string
  shift: ShiftCode
  status: EmployeeStatus
  email: string
  phone: string
  /** Business date (IST) the employee joined. */
  joinedOn: string
  face: TemplateSummary
  fingerprint: TemplateSummary
  /** One row per terminal that carries an enrolled modality. */
  terminalSync: TerminalTemplateSync[]
  lastUpdatedAtUtc: string
  auditRef: string
  auditTrail: EmployeeAuditEntry[]
}

export interface EmployeeFilters {
  query: string
  department: string
  shift: ShiftCode | 'all'
  status: EmployeeStatus | 'all'
  sync: EmployeeSyncFilter | 'all'
}

export const DEFAULT_EMPLOYEE_FILTERS: EmployeeFilters = {
  query: '',
  department: 'all',
  shift: 'all',
  status: 'all',
  sync: 'all',
}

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

const MOCK_NOW_UTC = Date.parse(EMPLOYEES_AS_OF_UTC)

function isoDaysAgo(days: number, minutes = 0): string {
  return new Date(
    MOCK_NOW_UTC - days * 86_400_000 - minutes * 60_000,
  ).toISOString()
}

function compactDate(iso: string): string {
  return iso.slice(0, 10).replaceAll('-', '')
}

const FACE_TERMINALS = TERMINALS.filter((terminal) => terminal.mode === 'face')
const PRINT_TERMINALS = TERMINALS.filter(
  (terminal) => terminal.mode === 'fingerprint',
)

function kindLabel(kind: TemplateKind): string {
  return kind === 'face' ? 'Face' : 'Fingerprint'
}

function buildTerminalSync(
  kind: TemplateKind,
  intent: TemplateStatus,
  random: () => number,
  syncedDaysAgo: number,
): TerminalTemplateSync[] {
  const terminals = kind === 'face' ? FACE_TERMINALS : PRINT_TERMINALS

  if (intent === 'not_enrolled') {
    return terminals.map((terminal) => ({
      terminalId: terminal.id,
      kind,
      status: 'not_enrolled',
      syncedAtUtc: null,
      queuedAtUtc: null,
      lastError: null,
    }))
  }

  let pending = 0
  let failed = 0

  const rows: TerminalTemplateSync[] = terminals.map((terminal, index) => {
    let status: TemplateStatus
    if (intent === 'failed' && index === 0) {
      status = 'failed'
    } else if (intent === 'synced') {
      status = 'synced'
    } else if (intent === 'pending_push') {
      status = random() < 0.6 ? 'pending_push' : 'synced'
    } else {
      const roll = random()
      status = roll < 0.25 ? 'failed' : roll < 0.55 ? 'pending_push' : 'synced'
    }

    if (status === 'pending_push') pending += 1
    if (status === 'failed') failed += 1

    return {
      terminalId: terminal.id,
      kind,
      status,
      syncedAtUtc:
        status === 'synced'
          ? isoDaysAgo(syncedDaysAgo + (index % 3), 35 + index * 8)
          : null,
      queuedAtUtc:
        status === 'pending_push' ? isoDaysAgo(0, 55 + index * 11) : null,
      lastError:
        status === 'failed'
          ? `Template digest rejected by ${terminal.id} (checksum mismatch).`
          : null,
    }
  })

  if (intent === 'pending_push' && pending === 0) {
    rows[0] = {
      ...rows[0],
      status: 'pending_push',
      queuedAtUtc: isoDaysAgo(0, 60),
    }
  }
  if (intent === 'failed' && failed === 0) {
    rows[0] = {
      ...rows[0],
      status: 'failed',
      lastError: `Template digest rejected by ${rows[0].terminalId} (checksum mismatch).`,
    }
  }

  return rows
}

function summarizeTemplate(
  kind: TemplateKind,
  code: string,
  syncRows: readonly TerminalTemplateSync[],
  random: () => number,
  enrolledAtUtc: string,
  lastPushAtUtc: string,
): TemplateSummary {
  const enrolled = syncRows.some((row) => row.status !== 'not_enrolled')
  const status: TemplateStatus = !enrolled
    ? 'not_enrolled'
    : syncRows.some((row) => row.status === 'failed')
      ? 'failed'
      : syncRows.some((row) => row.status === 'pending_push')
        ? 'pending_push'
        : 'synced'

  const failedRow = syncRows.find((row) => row.status === 'failed')

  return {
    kind,
    templateId: enrolled
      ? `${kind === 'face' ? 'FACE' : 'FP'}-${code.replace('EMP-', '')}-01`
      : null,
    status,
    enrolled,
    templateCount: enrolled
      ? kind === 'face'
        ? 1 + (random() < 0.18 ? 1 : 0)
        : 2 + Math.floor(random() * 9)
      : 0,
    quality: enrolled
      ? Number(
          (
            (kind === 'face' ? 92 : 78) +
            random() * (kind === 'face' ? 7.8 : 21)
          ).toFixed(1),
        )
      : null,
    enrolledAtUtc: enrolled ? enrolledAtUtc : null,
    lastPushAtUtc: enrolled ? lastPushAtUtc : null,
    lastError:
      status === 'failed'
        ? (failedRow?.lastError ?? 'Template push failed on at least one terminal.')
        : null,
  }
}

interface EmployeeSeed {
  id: string
  code: string
  name: string
  department: Department
  designation: string
  shift: ShiftCode
  status: EmployeeStatus
  email: string
  phone: string
  joinedOn: string
  seed: number
  faceIntent: TemplateStatus
  fingerprintIntent: TemplateStatus
  lastUpdatedAtUtc: string
}

function emailFor(name: string): string {
  return `${name.toLowerCase().replace(/\s+/g, '.')}@meridian.example`
}

function phoneFor(seed: number): string {
  const digits = String(10_000_000 + ((seed * 7_919) % 89_999_999)).padStart(
    8,
    '0',
  )
  return `+91 98${digits.slice(0, 8)}`
}

function joinedOnFor(seed: number): string {
  const year = 2017 + (seed % 9)
  const month = 1 + ((seed * 5) % 12)
  const day = 1 + ((seed * 11) % 27)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function buildEmployee(seed: EmployeeSeed): EmployeeRecord {
  const random = mulberry32(seed.seed)
  const enrolledAtUtc = isoDaysAgo(60 + (seed.seed % 420), 15)
  const lastPushAtUtc = isoDaysAgo(seed.seed % 12, 45)

  const faceRows = buildTerminalSync(
    'face',
    seed.faceIntent,
    random,
    seed.seed % 9,
  )
  const fingerprintRows = buildTerminalSync(
    'fingerprint',
    seed.fingerprintIntent,
    random,
    (seed.seed + 3) % 11,
  )

  const face = summarizeTemplate(
    'face',
    seed.code,
    faceRows,
    random,
    enrolledAtUtc,
    lastPushAtUtc,
  )
  const fingerprint = summarizeTemplate(
    'fingerprint',
    seed.code,
    fingerprintRows,
    random,
    enrolledAtUtc,
    lastPushAtUtc,
  )

  const trail: EmployeeAuditEntry[] = []
  let trailSeq = 0

  if (face.enrolled && face.enrolledAtUtc) {
    trail.push({
      id: `${seed.id}-aud-${++trailSeq}`,
      action: 'template_enrolled',
      detail: `Face template enrolled via ${FACE_TERMINALS[seed.seed % FACE_TERMINALS.length].id}.`,
      actor: 'OP-2015',
      atUtc: face.enrolledAtUtc,
    })
  }
  if (fingerprint.enrolled && fingerprint.enrolledAtUtc) {
    trail.push({
      id: `${seed.id}-aud-${++trailSeq}`,
      action: 'template_enrolled',
      detail: `Fingerprint templates enrolled via ${PRINT_TERMINALS[seed.seed % PRINT_TERMINALS.length].id}.`,
      actor: 'OP-2088',
      atUtc: fingerprint.enrolledAtUtc,
    })
  }

  const lastSynced = [...faceRows, ...fingerprintRows]
    .filter((row) => row.status === 'synced' && row.syncedAtUtc)
    .sort((left, right) =>
      (right.syncedAtUtc ?? '').localeCompare(left.syncedAtUtc ?? ''),
    )[0]

  if (lastSynced?.syncedAtUtc) {
    trail.push({
      id: `${seed.id}-aud-${++trailSeq}`,
      action: 'template_synced',
      detail: `Template digest confirmed by ${lastSynced.terminalId}.`,
      actor: 'Edge sync',
      atUtc: lastSynced.syncedAtUtc,
    })
  }

  if (trail.length === 0) {
    trail.push({
      id: `${seed.id}-aud-${++trailSeq}`,
      action: 'profile_updated',
      detail: 'Employee record imported from the HR master feed.',
      actor: 'HR sync',
      atUtc: seed.lastUpdatedAtUtc,
    })
  }

  trail.sort((left, right) => right.atUtc.localeCompare(left.atUtc))

  return {
    id: seed.id,
    code: seed.code,
    name: seed.name,
    department: seed.department,
    designation: seed.designation,
    shift: seed.shift,
    status: seed.status,
    email: seed.email,
    phone: seed.phone,
    joinedOn: seed.joinedOn,
    face,
    fingerprint,
    terminalSync: [...faceRows, ...fingerprintRows].filter(
      (row) => row.status !== 'not_enrolled',
    ),
    lastUpdatedAtUtc: seed.lastUpdatedAtUtc,
    auditRef: `AUD-${compactDate(seed.lastUpdatedAtUtc)}-${seed.code.replace('EMP-', '')}`,
    auditTrail: trail.slice(0, 4),
  }
}

const SHIFTS: readonly ShiftCode[] = ['A', 'B', 'C']
const TOTAL_EMPLOYEE_TARGET = 1412

const FIXED_SEEDS: EmployeeSeed[] = ATTENDANCE_EMPLOYEES.map(
  (employee, index) => {
    const department = employee.department as Department
    const designations =
      DESIGNATIONS_BY_DEPARTMENT[department] ?? ['Staff Member']
    return {
      id: employee.id,
      code: employee.code,
      name: employee.name,
      department,
      designation: designations[index % designations.length],
      shift: SHIFTS[index % SHIFTS.length],
      status: 'active',
      email: emailFor(employee.name),
      phone: phoneFor(0x1000 + index),
      joinedOn: joinedOnFor(0x1000 + index),
      seed: 0xe001 + index * 131,
      faceIntent: index % 11 === 5 ? 'pending_push' : 'synced',
      fingerprintIntent:
        index % 13 === 7
          ? 'failed'
          : index % 17 === 9
            ? 'pending_push'
            : 'synced',
      lastUpdatedAtUtc: isoDaysAgo(index % 9, 60 + index * 23),
    }
  },
)

const FIRST_NAMES = [
  'Aarav',
  'Vivaan',
  'Aditya',
  'Vihaan',
  'Arjun',
  'Reyansh',
  'Muhammad',
  'Sai',
  'Arnav',
  'Ayaan',
  'Krishna',
  'Ishaan',
  'Shaurya',
  'Atharv',
  'Advik',
  'Pranav',
  'Dhruv',
  'Kabir',
  'Ritvik',
  'Anirudh',
  'Aarush',
  'Dev',
  'Rudra',
  'Yash',
  'Rohan',
  'Karan',
  'Siddharth',
  'Aman',
  'Naveen',
  'Manoj',
  'Sanjay',
  'Ajay',
  'Vijay',
  'Ravi',
  'Sunil',
  'Anil',
  'Rajesh',
  'Suresh',
  'Prakash',
  'Vinod',
  'Pooja',
  'Anjali',
  'Neha',
  'Priya',
  'Kavita',
  'Sneha',
  'Divya',
  'Aisha',
  'Ritu',
  'Meera',
  'Tanvi',
  'Riya',
  'Shreya',
  'Nisha',
  'Anita',
  'Swati',
  'Deepa',
] as const

const LAST_NAMES = [
  'Sharma',
  'Verma',
  'Patel',
  'Nair',
  'Menon',
  'Iyer',
  'Rao',
  'Kumar',
  'Singh',
  'Gupta',
  'Joshi',
  'Deshmukh',
  'Sheikh',
  'Kulkarni',
  'Agarwal',
  'Chawla',
  'Yadav',
  'Qureshi',
  'Pillai',
  'Krishnan',
  'Khan',
  'Bose',
  'Das',
  'Roy',
  'Mehra',
  'Bhalla',
  'Kapoor',
  'Malhotra',
  'Sethi',
  'Banerjee',
  'Ghosh',
  'Reddy',
  'Naidu',
  'Chowdhury',
  'Dutta',
  'Saxena',
  'Trivedi',
  'Bhatt',
  'Shetty',
  'Hegde',
] as const

function buildGeneratedNames(count: number): string[] {
  const used = new Set(FIXED_SEEDS.map((seed) => seed.name))
  const names: string[] = []
  const pool = FIRST_NAMES.length * LAST_NAMES.length
  const step = 37

  for (let cursor = 0; names.length < count && cursor <= pool * 2; cursor += 1) {
    const index = (cursor * step) % pool
    const first = FIRST_NAMES[index % FIRST_NAMES.length]
    const last = LAST_NAMES[Math.floor(index / FIRST_NAMES.length)]
    const name = `${first} ${last}`
    if (used.has(name)) continue
    used.add(name)
    names.push(name)
  }

  return names
}

function rollTemplateIntent(
  random: () => number,
  enrolledProbability: number,
): TemplateStatus {
  if (random() > enrolledProbability) return 'not_enrolled'
  const roll = random()
  return roll < 0.9 ? 'synced' : roll < 0.96 ? 'pending_push' : 'failed'
}

function buildGeneratedSeeds(count: number): EmployeeSeed[] {
  const names = buildGeneratedNames(count)

  return names.map((name, index) => {
    const random = mulberry32(0x5000 + index * 97)
    const department =
      DEPARTMENTS[Math.floor(random() * DEPARTMENTS.length)]
    const designations = DESIGNATIONS_BY_DEPARTMENT[department]
    const status: EmployeeStatus = random() < 0.93 ? 'active' : 'inactive'
    const shift = SHIFTS[Math.floor(random() * SHIFTS.length)]

    return {
      id: `emp-${2000 + index}`,
      code: `EMP-${2000 + index}`,
      name,
      department,
      designation: designations[Math.floor(random() * designations.length)],
      shift,
      status,
      email: emailFor(name),
      phone: phoneFor(index + 1),
      joinedOn: joinedOnFor(index + 7),
      seed: 0xa000 + index * 61,
      faceIntent: rollTemplateIntent(random, 0.97),
      fingerprintIntent: rollTemplateIntent(random, 0.85),
      lastUpdatedAtUtc: isoDaysAgo(
        Math.floor(random() * 18),
        Math.floor(random() * 1200),
      ),
    }
  })
}

const GENERATED_SEEDS = buildGeneratedSeeds(
  TOTAL_EMPLOYEE_TARGET - FIXED_SEEDS.length,
)

export const EMPLOYEES: readonly EmployeeRecord[] = [
  ...FIXED_SEEDS,
  ...GENERATED_SEEDS,
].map(buildEmployee)

/* ------------------------------------------------------------------ */
/* Dataset + query helpers                                             */
/* ------------------------------------------------------------------ */

export interface EmployeeDataset {
  employees: EmployeeRecord[]
  generatedAtUtc: string
  asOfUtc: string
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))

function cloneEmployee(employee: EmployeeRecord): EmployeeRecord {
  return {
    ...employee,
    face: { ...employee.face },
    fingerprint: { ...employee.fingerprint },
    terminalSync: employee.terminalSync.map((row) => ({ ...row })),
    auditTrail: employee.auditTrail.map((entry) => ({ ...entry })),
  }
}

export async function fetchEmployeeDataset(): Promise<EmployeeDataset> {
  await wait(320)
  return {
    employees: EMPLOYEES.map(cloneEmployee),
    generatedAtUtc: new Date().toISOString(),
    asOfUtc: EMPLOYEES_AS_OF_UTC,
  }
}

export function filterEmployees(
  records: readonly EmployeeRecord[],
  filters: EmployeeFilters,
): EmployeeRecord[] {
  const query = filters.query.trim().toLowerCase()

  return records.filter((record) => {
    if (
      filters.department !== 'all' &&
      record.department !== filters.department
    ) {
      return false
    }
    if (filters.shift !== 'all' && record.shift !== filters.shift) return false
    if (filters.status !== 'all' && record.status !== filters.status) return false
    if (filters.sync !== 'all') {
      const state = filters.sync
      const templateMatch =
        record.face.status === state || record.fingerprint.status === state
      const terminalMatch = record.terminalSync.some(
        (row) => row.status === state,
      )
      if (!templateMatch && !terminalMatch) return false
    }
    if (!query) return true

    return [
      record.name,
      record.code,
      record.id,
      record.department,
      record.designation,
      record.email,
      record.phone,
    ]
      .join(' ')
      .toLowerCase()
      .includes(query)
  })
}

export function sortEmployeesByName(
  records: readonly EmployeeRecord[],
): EmployeeRecord[] {
  return [...records].sort((left, right) =>
    left.name.localeCompare(right.name, 'en', { sensitivity: 'base' }),
  )
}

export function findEmployeeByReference(
  records: readonly EmployeeRecord[],
  reference: string,
): EmployeeRecord | undefined {
  const needle = reference.trim().toLowerCase()
  if (!needle) return undefined
  return records.find(
    (record) =>
      record.id.toLowerCase() === needle ||
      record.code.toLowerCase() === needle ||
      record.email.toLowerCase() === needle,
  )
}

export interface EmployeeSummary {
  total: number
  active: number
  inactive: number
  faceEnrolled: number
  fingerprintEnrolled: number
  fullyEnrolled: number
  templatesSynced: number
  templatesPending: number
  templatesFailed: number
  templatesNotEnrolled: number
  terminalRowsTotal: number
  terminalRowsSynced: number
  terminalRowsPending: number
  terminalRowsFailed: number
  syncPct: number
}

export function getEmployeeSummary(
  records: readonly EmployeeRecord[],
): EmployeeSummary {
  const summary: EmployeeSummary = {
    total: records.length,
    active: 0,
    inactive: 0,
    faceEnrolled: 0,
    fingerprintEnrolled: 0,
    fullyEnrolled: 0,
    templatesSynced: 0,
    templatesPending: 0,
    templatesFailed: 0,
    templatesNotEnrolled: 0,
    terminalRowsTotal: 0,
    terminalRowsSynced: 0,
    terminalRowsPending: 0,
    terminalRowsFailed: 0,
    syncPct: 0,
  }

  records.forEach((record) => {
    if (record.status === 'active') summary.active += 1
    else summary.inactive += 1

    if (record.face.enrolled) summary.faceEnrolled += 1
    if (record.fingerprint.enrolled) summary.fingerprintEnrolled += 1
    if (record.face.enrolled && record.fingerprint.enrolled) {
      summary.fullyEnrolled += 1
    }

    ;[record.face, record.fingerprint].forEach((template) => {
      switch (template.status) {
        case 'synced':
          summary.templatesSynced += 1
          break
        case 'pending_push':
          summary.templatesPending += 1
          break
        case 'failed':
          summary.templatesFailed += 1
          break
        case 'not_enrolled':
          summary.templatesNotEnrolled += 1
          break
      }
    })

    record.terminalSync.forEach((row) => {
      summary.terminalRowsTotal += 1
      if (row.status === 'synced') summary.terminalRowsSynced += 1
      else if (row.status === 'pending_push') summary.terminalRowsPending += 1
      else if (row.status === 'failed') summary.terminalRowsFailed += 1
    })
  })

  summary.syncPct =
    summary.terminalRowsTotal === 0
      ? 0
      : Number(
          (
            (summary.terminalRowsSynced / summary.terminalRowsTotal) *
            100
          ).toFixed(1),
        )

  return summary
}

export interface TerminalSyncCount {
  synced: number
  pending: number
  failed: number
  total: number
}

export function countTerminalSync(
  employee: EmployeeRecord,
): TerminalSyncCount {
  return employee.terminalSync.reduce<TerminalSyncCount>(
    (count, row) => {
      count.total += 1
      if (row.status === 'synced') count.synced += 1
      else if (row.status === 'pending_push') count.pending += 1
      else if (row.status === 'failed') count.failed += 1
      return count
    },
    { synced: 0, pending: 0, failed: 0, total: 0 },
  )
}

/* ------------------------------------------------------------------ */
/* Mock write actions                                                  */
/* ------------------------------------------------------------------ */

export interface TemplatePushInput {
  modalities: readonly TemplateKind[]
  reason: string
  requestedBy: string
  requestedAtUtc?: string
}

let auditSequence = 0

/**
 * Queues the selected template digests for every terminal of that modality.
 * The mock mirrors the edge behaviour: terminals publish on their next heartbeat.
 */
export function queueTemplatePush(
  employee: EmployeeRecord,
  input: TemplatePushInput,
): EmployeeRecord {
  const requestedAtUtc = input.requestedAtUtc ?? new Date().toISOString()
  const modalities = input.modalities.filter(
    (kind) => employee[kind].enrolled,
  )
  if (modalities.length === 0) return employee

  const affectedTerminals = employee.terminalSync.filter((row) =>
    modalities.includes(row.kind),
  ).length
  const reason = input.reason.trim()

  const terminalSync = employee.terminalSync.map((row) =>
    modalities.includes(row.kind)
      ? {
          ...row,
          status: 'pending_push' as const,
          queuedAtUtc: requestedAtUtc,
          lastError: null,
        }
      : row,
  )

  const updateTemplate = (template: TemplateSummary): TemplateSummary =>
    modalities.includes(template.kind)
      ? {
          ...template,
          status: 'pending_push',
          lastPushAtUtc: requestedAtUtc,
          lastError: null,
        }
      : template

  auditSequence += 1

  return {
    ...employee,
    face: updateTemplate(employee.face),
    fingerprint: updateTemplate(employee.fingerprint),
    terminalSync,
    lastUpdatedAtUtc: requestedAtUtc,
    auditRef: `AUD-${compactDate(requestedAtUtc)}-T${String(auditSequence).padStart(3, '0')}`,
    auditTrail: [
      {
        id: `evt-${auditSequence}`,
        action: 'template_push_queued' as const,
        detail: `${modalities.map(kindLabel).join(' + ')} template push queued to ${affectedTerminals} terminals. Reason: ${reason}`,
        actor: input.requestedBy,
        atUtc: requestedAtUtc,
      },
      ...employee.auditTrail,
    ].slice(0, 6),
  }
}

export type EmployeeProfilePatch = Partial<
  Pick<
    EmployeeRecord,
    | 'name'
    | 'department'
    | 'designation'
    | 'shift'
    | 'status'
    | 'email'
    | 'phone'
  >
>

/** Applies an HR edit and prepends the change to the audit trail. */
export function updateEmployeeProfile(
  employee: EmployeeRecord,
  patch: EmployeeProfilePatch,
  actor: string,
  updatedAtUtc: string = new Date().toISOString(),
): EmployeeRecord {
  const next: EmployeeRecord = { ...employee }
  const changes: string[] = []

  const name = patch.name?.trim()
  if (name && name !== employee.name) {
    next.name = name
    changes.push(`name → ${name}`)
  }
  if (patch.department && patch.department !== employee.department) {
    next.department = patch.department
    changes.push(`department → ${patch.department}`)
  }
  const designation = patch.designation?.trim()
  if (designation && designation !== employee.designation) {
    next.designation = designation
    changes.push(`designation → ${designation}`)
  }
  if (patch.shift && patch.shift !== employee.shift) {
    next.shift = patch.shift
    changes.push(`shift → ${patch.shift}`)
  }
  if (patch.status && patch.status !== employee.status) {
    next.status = patch.status
    changes.push(`status → ${patch.status}`)
  }
  const email = patch.email?.trim()
  if (email && email !== employee.email) {
    next.email = email
    changes.push(`email → ${email}`)
  }
  const phone = patch.phone?.trim()
  if (phone && phone !== employee.phone) {
    next.phone = phone
    changes.push(`phone → ${phone}`)
  }

  if (changes.length === 0) return employee

  auditSequence += 1
  next.lastUpdatedAtUtc = updatedAtUtc
  next.auditRef = `AUD-${compactDate(updatedAtUtc)}-E${String(auditSequence).padStart(3, '0')}`
  next.auditTrail = [
    {
      id: `evt-${auditSequence}`,
      action: 'profile_updated' as const,
      detail: `Profile updated: ${changes.join('; ')}.`,
      actor,
      atUtc: updatedAtUtc,
    },
    ...employee.auditTrail,
  ].slice(0, 6)

  return next
}
