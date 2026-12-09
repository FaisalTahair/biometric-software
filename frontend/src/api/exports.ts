/**
 * Exports & API / ERP integration mock API — Module 5 only.
 *
 * Shapes mirror the planned FastAPI contracts:
 *   GET  /api/v1/exports, POST /api/v1/exports
 *   GET  /api/v1/integrations/erp/queue, POST /api/v1/integrations/erp/queue/{id}/retry
 *   GET  /api/v1/integrations/tokens, POST /api/v1/integrations/tokens
 *   GET  /api/v1/integrations/webhooks, POST /api/v1/integrations/webhooks
 * All timestamps are stored as UTC ISO strings; readiness/formatting happens at the edge.
 */

import {
  ATTENDANCE_AS_OF_UTC,
  ATTENDANCE_PUNCHES,
  ATTENDANCE_RANGE_START,
  ATTENDANCE_TODAY,
} from './attendance'
import type { AttendancePunch, AttendanceStatus } from './attendance'
import { apiDownload, apiFetch } from './client'
import { DEPARTMENTS } from './employees'
import { TERMINALS } from './dashboard'
import type { ShiftCode } from './dashboard'

/* ------------------------------------------------------------------ */
/* Export presets & formats                                            */
/* ------------------------------------------------------------------ */

export type ExportFormat = 'csv' | 'xlsx' | 'json' | 'xml'
export type ExportTimeMode = 'ntp' | 'raw'
export type ExportTimeZone = 'Asia/Kolkata' | 'UTC'
export type ExportPresetId =
  | 'attendance_register'
  | 'payroll_input'
  | 'erp_punch_feed'
  | 'statutory_audit'

export interface ExportFormatOption {
  id: ExportFormat
  label: string
  extension: string
  description: string
}

export const EXPORT_FORMATS: readonly ExportFormatOption[] = [
  {
    id: 'csv',
    label: 'CSV',
    extension: 'csv',
    description: 'Delimited text for spreadsheets and ERP importers.',
  },
  {
    id: 'xlsx',
    label: 'XLSX',
    extension: 'xlsx',
    description: 'Workbook with typed columns for payroll review.',
  },
  {
    id: 'json',
    label: 'JSON',
    extension: 'json',
    description: 'Machine-readable feed for ERP / HRMS connectors.',
  },
  {
    id: 'xml',
    label: 'XML',
    extension: 'xml',
    description: 'Schema-tagged statutory extract.',
  },
]

export interface ExportPreset {
  id: ExportPresetId
  name: string
  shortName: string
  description: string
  defaultFormat: ExportFormat
  columns: readonly string[]
  /** Payroll-preset rows are aggregated per employee/day and exclude unverified punches. */
  payrollSensitive?: boolean
  /** ERP feed rows cannot carry unmapped templates. */
  requiresEmployeeMapping?: boolean
}

export const EXPORT_PRESETS: readonly ExportPreset[] = [
  {
    id: 'attendance_register',
    name: 'Attendance register',
    shortName: 'Register',
    description:
      'One row per punch with verification state, shift and audit reference. Default reconciliation extract.',
    defaultFormat: 'csv',
    columns: [
      'Employee code',
      'Employee name',
      'Department',
      'Terminal',
      'Punch type',
      'Shift',
      'Business date',
      'Punch time',
      'Verification',
      'Audit ref',
    ],
  },
  {
    id: 'payroll_input',
    name: 'Payroll input',
    shortName: 'Payroll',
    description:
      'Employee/day summary with first IN, last OUT, worked hours, late flag and approved overtime.',
    defaultFormat: 'xlsx',
    columns: [
      'Employee code',
      'Employee name',
      'Department',
      'Business date',
      'Shift',
      'First IN',
      'Last OUT',
      'Worked hours',
      'Late flag',
      'Approved OT',
    ],
    payrollSensitive: true,
  },
  {
    id: 'erp_punch_feed',
    name: 'ERP punch feed',
    shortName: 'ERP feed',
    description:
      'Flat machine-readable feed with event id, terminal and checksum for downstream ERP ingestion.',
    defaultFormat: 'json',
    columns: [
      'Event id',
      'Employee code',
      'Terminal id',
      'Punch type',
      'Timestamp',
      'Mode',
      'Checksum',
    ],
    requiresEmployeeMapping: true,
  },
  {
    id: 'statutory_audit',
    name: 'Statutory audit extract',
    shortName: 'Audit',
    description:
      'Immutable audit extract carrying raw and NTP timestamps, resolution notes and signatures.',
    defaultFormat: 'xml',
    columns: [
      'Audit ref',
      'Punch id',
      'Employee code',
      'Terminal id',
      'Raw time',
      'NTP time',
      'Status',
      'Resolution note',
    ],
  },
]

/* ------------------------------------------------------------------ */
/* Prescribed column-mapping hook                                      */
/* ------------------------------------------------------------------ */

/**
 * Buyers often prescribe their own field layout and file rules (for example
 * the ATC additional terms in GEM/2026/B/7906140). The console keeps the
 * canonical `ExportPreset.columns` schema and resolves a mapping profile at
 * generate time, so a backend integration can register a new profile without
 * touching the UI:
 *
 *   registerExportColumnMapping({
 *     id: 'buyer_x_v1',
 *     label: 'Buyer X prescribed layout',
 *     buyer: 'Buyer X',
 *     prescribedBy: 'GEM contract annexure',
 *     revision: 'v1',
 *     fileSuffix: 'buyer_x',
 *     rules: { ...EXPORT_ATC_RULES, id: 'buyer_x_rules' },
 *     templates: { attendance_register: [ ... ] },
 *     notes: [],
 *   })
 */
export type ExportColumnTransform =
  | 'none'
  | 'upper'
  | 'zero_pad'
  | 'date_ddmmyyyy'
  | 'timestamp_compact'

export interface PrescribedColumn {
  /** Canonical column label from `ExportPreset.columns`. */
  source: string
  /** Header emitted for the buyer-prescribed layout. */
  header: string
  required?: boolean
  transform?: ExportColumnTransform
  width?: number
  note?: string
}

export interface ExportFormatRules {
  id: string
  label: string
  description: string
  delimiter: string
  encoding: string
  lineEnding: 'CRLF' | 'LF'
  headerCase: 'UPPER' | 'AS_IS' | 'snake_case'
  datePattern: string
  timePattern: string
  timestampPattern: string
  nullToken: string
  quotePolicy: string
  trailingDelimiter: boolean
  fileNamePattern: string
  controls: readonly string[]
}

export const EXPORT_DEFAULT_RULES: ExportFormatRules = {
  id: 'gem_default_rules',
  label: 'GEM baseline layout',
  description:
    'Bid baseline extract used by the console previews and payroll review.',
  delimiter: ',',
  encoding: 'UTF-8',
  lineEnding: 'CRLF',
  headerCase: 'AS_IS',
  datePattern: 'YYYY-MM-DD',
  timePattern: 'HH:mm:ss',
  timestampPattern: 'YYYY-MM-DDTHH:mm:ssZ',
  nullToken: '',
  quotePolicy: 'Minimal RFC 4180 quoting',
  trailingDelimiter: false,
  fileNamePattern: '{preset}_{range}_{mode}_{zone}.{ext}',
  controls: [
    'Headers match the prescribed template labels',
    'ISO-8601 dates and timestamps',
    'Empty values emitted as empty fields',
  ],
}

export const EXPORT_ATC_RULES: ExportFormatRules = {
  id: 'atc_prescribed_rules',
  label: 'ATC prescribed format',
  description:
    'Additional Terms & Conditions layout for buyer ingestion: pipe-delimited, uppercase headers and compact timestamps.',
  delimiter: '|',
  encoding: 'UTF-8 (no BOM)',
  lineEnding: 'CRLF',
  headerCase: 'UPPER',
  datePattern: 'DD-MM-YYYY',
  timePattern: 'HH:mm:ss',
  timestampPattern: 'DDMMYYYYHHmmss',
  nullToken: 'NULL',
  quotePolicy: 'Never quoted; pipe-delimited fixed order',
  trailingDelimiter: true,
  fileNamePattern: 'ATC_{preset}_{range}_{mode}_{zone}.{ext}',
  controls: [
    'Headers upper-cased and emitted in the prescribed order',
    'Dates as DD-MM-YYYY; timestamps as DDMMYYYYHHmmss',
    'One trailing pipe after the final field',
    'Empty values written as NULL',
  ],
}

export interface ExportColumnMappingProfile {
  id: string
  label: string
  buyer: string
  prescribedBy: string
  revision: string
  /** Appended to the file name when this profile is selected. */
  fileSuffix: string
  rules: ExportFormatRules
  templates: Partial<Record<ExportPresetId, readonly PrescribedColumn[]>>
  notes: readonly string[]
}

const GEM_PRESCRIBED_TEMPLATES: Partial<
  Record<ExportPresetId, readonly PrescribedColumn[]>
> = Object.fromEntries(
  EXPORT_PRESETS.map((preset) => [
    preset.id,
    preset.columns.map((column) => ({
      source: column,
      header: column,
      required: true,
      transform: 'none' as const,
    })),
  ]),
) as Partial<Record<ExportPresetId, readonly PrescribedColumn[]>>

export const EXPORT_COLUMN_MAPPING_PROFILES: readonly ExportColumnMappingProfile[] =
  [
    {
      id: 'gem_default',
      label: 'GEM baseline layout',
      buyer: 'GEM / Buyer baseline',
      prescribedBy: 'Bid document GEM/2026/B/7906140',
      revision: 'rev 1',
      fileSuffix: '',
      rules: EXPORT_DEFAULT_RULES,
      templates: GEM_PRESCRIBED_TEMPLATES,
      notes: [
        'Canonical template order used for reconciliation.',
        'Replaced only when a buyer-prescribed mapping is selected.',
      ],
    },
    {
      id: 'atc_prescribed',
      label: 'ATC prescribed layout',
      buyer: 'ATC · additional terms',
      prescribedBy: 'Buyer ATC format annexure',
      revision: 'rev 2',
      fileSuffix: 'atc',
      rules: EXPORT_ATC_RULES,
      templates: {
        attendance_register: [
          {
            source: 'Employee code',
            header: 'EMP_CODE',
            required: true,
            transform: 'zero_pad',
            width: 6,
          },
          {
            source: 'Employee name',
            header: 'EMP_NAME',
            required: true,
            transform: 'upper',
          },
          { source: 'Department', header: 'DEPT' },
          {
            source: 'Business date',
            header: 'ATT_DATE',
            required: true,
            transform: 'date_ddmmyyyy',
          },
          {
            source: 'Punch time',
            header: 'PUNCH_TIME',
            required: true,
            transform: 'timestamp_compact',
          },
          { source: 'Punch type', header: 'IN_OUT' },
          { source: 'Shift', header: 'SHIFT' },
          { source: 'Terminal', header: 'TERMINAL_ID' },
          { source: 'Verification', header: 'VERIFY_STATE' },
          { source: 'Audit ref', header: 'AUDIT_REF' },
        ],
        payroll_input: [
          {
            source: 'Employee code',
            header: 'EMP_CODE',
            required: true,
            transform: 'zero_pad',
            width: 6,
          },
          {
            source: 'Employee name',
            header: 'EMP_NAME',
            required: true,
            transform: 'upper',
          },
          { source: 'Department', header: 'DEPT' },
          {
            source: 'Business date',
            header: 'ATT_DATE',
            required: true,
            transform: 'date_ddmmyyyy',
          },
          { source: 'Shift', header: 'SHIFT' },
          { source: 'First IN', header: 'FIRST_IN' },
          { source: 'Last OUT', header: 'LAST_OUT' },
          { source: 'Worked hours', header: 'WORK_HRS' },
          { source: 'Late flag', header: 'LATE' },
          { source: 'Approved OT', header: 'OT_APPROVED' },
        ],
        erp_punch_feed: [
          {
            source: 'Event id',
            header: 'EVENT_ID',
            required: true,
          },
          {
            source: 'Employee code',
            header: 'EMP_CODE',
            required: true,
            transform: 'zero_pad',
            width: 6,
          },
          { source: 'Terminal id', header: 'TERMINAL_ID' },
          { source: 'Punch type', header: 'IN_OUT' },
          {
            source: 'Timestamp',
            header: 'EVENT_TS',
            required: true,
            transform: 'timestamp_compact',
          },
          { source: 'Mode', header: 'BIOMETRIC_MODE' },
          { source: 'Checksum', header: 'CHECKSUM' },
        ],
        statutory_audit: [
          { source: 'Audit ref', header: 'AUDIT_REF', required: true },
          { source: 'Punch id', header: 'PUNCH_ID' },
          {
            source: 'Employee code',
            header: 'EMP_CODE',
            transform: 'zero_pad',
            width: 6,
          },
          { source: 'Terminal id', header: 'TERMINAL_ID' },
          {
            source: 'Raw time',
            header: 'RAW_TS',
            transform: 'timestamp_compact',
          },
          {
            source: 'NTP time',
            header: 'NTP_TS',
            transform: 'timestamp_compact',
          },
          { source: 'Status', header: 'STATUS' },
          { source: 'Resolution note', header: 'RESOLUTION' },
        ],
      },
      notes: [
        'Field order and headers follow the buyer ATC annexure.',
        'ATC ingestion rejects quoted fields; NULL marks missing values.',
      ],
    },
  ]

const columnMappingRegistry = new Map<string, ExportColumnMappingProfile>(
  EXPORT_COLUMN_MAPPING_PROFILES.map((profile) => [profile.id, profile]),
)

/** Extension point used when wiring a buyer-specific layout from the backend. */
export function registerExportColumnMapping(
  profile: ExportColumnMappingProfile,
): void {
  columnMappingRegistry.set(profile.id, profile)
}

export function unregisterExportColumnMapping(id: string): void {
  if (id === 'gem_default') return
  columnMappingRegistry.delete(id)
}

export function listExportColumnMappings(
  presetId?: ExportPresetId,
): ExportColumnMappingProfile[] {
  const profiles = [...columnMappingRegistry.values()]
  return presetId
    ? profiles.filter((profile) => Boolean(profile.templates[presetId]))
    : profiles
}

export function findExportColumnMapping(
  id: string,
): ExportColumnMappingProfile {
  return (
    columnMappingRegistry.get(id) ??
    columnMappingRegistry.get('gem_default') ??
    EXPORT_COLUMN_MAPPING_PROFILES[0]
  )
}

export interface ExportColumnMappingValidation {
  ok: boolean
  errors: string[]
  warnings: string[]
  unknownSources: string[]
  duplicateHeaders: string[]
  omittedSources: string[]
  columnCount: number
}

export function validateExportColumnMapping(
  presetId: ExportPresetId,
  mappingId: string,
): ExportColumnMappingValidation {
  const preset = findExportPreset(presetId)
  const profile = findExportColumnMapping(mappingId)
  const columns = profile.templates[presetId] ?? []
  const canonical = new Set(preset.columns)
  const unknownSources = columns
    .filter((column) => !canonical.has(column.source))
    .map((column) => column.source)
  const seen = new Set<string>()
  const duplicateHeaders: string[] = []
  columns.forEach((column) => {
    const key = column.header.trim().toUpperCase()
    if (seen.has(key)) duplicateHeaders.push(column.header)
    seen.add(key)
  })
  const emitted = new Set(columns.map((column) => column.source))
  const omittedSources = preset.columns.filter((column) => !emitted.has(column))

  const errors: string[] = []
  const warnings: string[] = []
  if (columns.length === 0) {
    errors.push('No columns are prescribed for this template.')
  }
  if (unknownSources.length > 0) {
    errors.push(
      `Unknown canonical field${unknownSources.length === 1 ? '' : 's'}: ${unknownSources.join(', ')}.`,
    )
  }
  if (duplicateHeaders.length > 0) {
    errors.push(`Duplicate headers: ${duplicateHeaders.join(', ')}.`)
  }
  if (columns.some((column) => column.header.trim().length === 0)) {
    errors.push('Every prescribed column needs a header.')
  }
  if (columns.some((column) => /[^\x20-\x7E]/.test(column.header))) {
    warnings.push('Non-ASCII characters in headers may break buyer parsers.')
  }
  if (omittedSources.length > 0) {
    warnings.push(
      `${omittedSources.length} canonical field${omittedSources.length === 1 ? '' : 's'} omitted by the prescribed layout.`,
    )
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    unknownSources,
    duplicateHeaders,
    omittedSources,
    columnCount: columns.length,
  }
}

export interface ResolvedExportColumnMapping {
  profile: ExportColumnMappingProfile
  columns: readonly PrescribedColumn[]
  rules: ExportFormatRules
  validation: ExportColumnMappingValidation
}

export function resolveExportColumnMapping(
  presetId: ExportPresetId,
  mappingId: string = 'gem_default',
): ResolvedExportColumnMapping {
  const profile = findExportColumnMapping(mappingId)
  return {
    profile,
    columns: profile.templates[presetId] ?? [],
    rules: profile.rules,
    validation: validateExportColumnMapping(presetId, profile.id),
  }
}

export interface ExportMappingSummary {
  id: string
  label: string
  buyer: string
  revision: string
  rulesLabel: string
  columnCount: number
  omittedColumns: number
  valid: boolean
  highlights: readonly string[]
}

export function summarizeExportColumnMapping(
  presetId: ExportPresetId,
  mappingId: string,
): ExportMappingSummary {
  const mapping = resolveExportColumnMapping(presetId, mappingId)
  const rules = mapping.rules
  return {
    id: mapping.profile.id,
    label: mapping.profile.label,
    buyer: mapping.profile.buyer,
    revision: mapping.profile.revision,
    rulesLabel: rules.label,
    columnCount: mapping.columns.length,
    omittedColumns: mapping.validation.omittedSources.length,
    valid: mapping.validation.ok,
    highlights: [
      `Delimiter ${rules.delimiter === '\t' ? 'TAB' : `“${rules.delimiter}”`}`,
      rules.encoding,
      `Headers ${rules.headerCase.replaceAll('_', ' ').toLowerCase()}`,
      `Date ${rules.datePattern}`,
      `Timestamp ${rules.timestampPattern}`,
      rules.lineEnding,
    ],
  }
}

export const EXPORT_TIME_MODES: readonly {
  id: ExportTimeMode
  label: string
  hint: string
}[] = [
  {
    id: 'ntp',
    label: 'NTP normalised',
    hint: 'Server-corrected punch instant (authoritative).',
  },
  {
    id: 'raw',
    label: 'Raw terminal',
    hint: 'Terminal RTC stamp before drift correction.',
  },
]

export const EXPORT_TIME_ZONES: readonly {
  id: ExportTimeZone
  label: string
  hint: string
}[] = [
  {
    id: 'Asia/Kolkata',
    label: 'IST · Asia/Kolkata',
    hint: 'Plant display timezone (UTC+05:30).',
  },
  {
    id: 'UTC',
    label: 'UTC · ISO 8601',
    hint: 'Unambiguous interchange format for ERP systems.',
  },
]

export interface ExportFilters {
  presetId: ExportPresetId
  format: ExportFormat
  fromDate: string
  toDate: string
  shift: ShiftCode | 'all'
  department: string
  terminalId: string
  timeMode: ExportTimeMode
  timeZone: ExportTimeZone
  includeHeaders: boolean
  includeAuditRefs: boolean
  /** Registered buyer/prescribed column mapping profile id. */
  columnMappingId: string
}

export const DEFAULT_EXPORT_FILTERS: ExportFilters = {
  presetId: 'attendance_register',
  format: 'csv',
  fromDate: ATTENDANCE_RANGE_START,
  toDate: ATTENDANCE_TODAY,
  shift: 'all',
  department: 'all',
  terminalId: 'all',
  timeMode: 'ntp',
  timeZone: 'Asia/Kolkata',
  includeHeaders: true,
  includeAuditRefs: true,
  columnMappingId: 'gem_default',
}

export const EXPORT_DEPARTMENTS: readonly string[] = [...DEPARTMENTS]

export const EXPORT_TERMINALS = TERMINALS.map((terminal) => ({
  id: terminal.id,
  label: `${terminal.id} · ${terminal.name}`,
}))

export function findExportPreset(id: ExportPresetId): ExportPreset {
  return EXPORT_PRESETS.find((preset) => preset.id === id) ?? EXPORT_PRESETS[0]
}

export function findExportFormat(id: ExportFormat): ExportFormatOption {
  return EXPORT_FORMATS.find((format) => format.id === id) ?? EXPORT_FORMATS[0]
}

/* ------------------------------------------------------------------ */
/* Export preview                                                      */
/* ------------------------------------------------------------------ */

export type ExportWarningTone = 'info' | 'warning' | 'danger'

export interface ExportWarning {
  code:
    | 'unmapped'
    | 'pending'
    | 'flagged'
    | 'approval'
    | 'payroll_lock'
    | 'raw_time'
    | 'timezone'
    | 'mapping'
    | 'empty'
  tone: ExportWarningTone
  message: string
}

export interface ExportPreview {
  recordCount: number
  excludedRecords: number
  estimatedBytes: number
  fileName: string
  scopeSummary: string
  warnings: ExportWarning[]
  blockers: string[]
  mapping: ExportMappingSummary
}

const FORMAT_BYTES: Record<ExportFormat, number> = {
  csv: 132,
  xlsx: 88,
  json: 214,
  xml: 266,
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

function shortDateKey(dateKey: string): string {
  const [, month, day] = dateKey.split('-')
  const index = Number(month) - 1
  return `${day} ${MONTHS[index] ?? month}`
}

export function describeExportScope(filters: ExportFilters): string {
  const parts = [
    `${shortDateKey(filters.fromDate)}–${shortDateKey(filters.toDate)}`,
  ]
  parts.push(filters.shift === 'all' ? 'All shifts' : `Shift ${filters.shift}`)
  parts.push(filters.department === 'all' ? 'All departments' : filters.department)
  parts.push(filters.terminalId === 'all' ? 'All terminals' : filters.terminalId)
  return parts.join(' · ')
}

function scopePunches(filters: ExportFilters): AttendancePunch[] {
  return ATTENDANCE_PUNCHES.filter((punch) => {
    if (
      punch.businessDate < filters.fromDate ||
      punch.businessDate > filters.toDate
    ) {
      return false
    }
    if (filters.shift !== 'all' && punch.shift !== filters.shift) return false
    if (
      filters.department !== 'all' &&
      punch.department !== filters.department
    ) {
      return false
    }
    if (
      filters.terminalId !== 'all' &&
      punch.terminalId !== filters.terminalId
    ) {
      return false
    }
    return true
  })
}

function payrollRowCount(punches: readonly AttendancePunch[]): number {
  const seen = new Set<string>()
  punches.forEach((punch) => {
    if (punch.status !== 'verified') return
    const key = `${punch.employeeId ?? punch.employeeCode}:${punch.businessDate}`
    seen.add(key)
  })
  return seen.size
}

function countStatus(
  punches: readonly AttendancePunch[],
  status: AttendanceStatus,
): number {
  return punches.reduce(
    (total, punch) => (punch.status === status ? total + 1 : total),
    0,
  )
}

export function exportFileName(filters: ExportFilters): string {
  const format = findExportFormat(filters.format)
  const range = `${filters.fromDate.replaceAll('-', '')}-${filters.toDate.replaceAll('-', '')}`
  const mode = filters.timeMode === 'raw' ? 'raw' : 'ntp'
  const zone = filters.timeZone === 'UTC' ? 'utc' : 'ist'
  const profile = findExportColumnMapping(filters.columnMappingId)
  const suffix = profile.fileSuffix ? `_${profile.fileSuffix}` : ''
  return `${filters.presetId}_${range}_${mode}_${zone}${suffix}.${format.extension}`
}

export function buildExportPreview(
  filters: ExportFilters,
  jobs: readonly SyncJob[],
): ExportPreview {
  const preset = findExportPreset(filters.presetId)
  const mapping = resolveExportColumnMapping(
    filters.presetId,
    filters.columnMappingId,
  )
  const scoped = scopePunches(filters)
  const unmapped = countStatus(scoped, 'unmapped')
  const pending = countStatus(scoped, 'pending')
  const flagged = countStatus(scoped, 'flagged')

  const excluded = preset.payrollSensitive
    ? unmapped + pending + flagged
    : preset.requiresEmployeeMapping
      ? unmapped
      : 0

  const recordCount = preset.payrollSensitive
    ? payrollRowCount(scoped)
    : scoped.length - excluded

  const warnings: ExportWarning[] = []
  const blockers: string[] = []

  if (recordCount <= 0) {
    blockers.push('No records match the selected date, shift and zone scope.')
  }

  if (unmapped > 0) {
    const excludesUnmapped = Boolean(
      preset.payrollSensitive || preset.requiresEmployeeMapping,
    )
    warnings.push({
      code: 'unmapped',
      tone: excludesUnmapped ? 'warning' : 'info',
      message: excludesUnmapped
        ? `${unmapped} unmapped punch${unmapped === 1 ? '' : 'es'} excluded — no active employee binding.`
        : `${unmapped} unmapped punch${unmapped === 1 ? '' : 'es'} included with a skipped status for review.`,
    })
  }

  if (pending > 0) {
    warnings.push({
      code: 'pending',
      tone: 'warning',
      message: `${pending} punch${pending === 1 ? '' : 'es'} awaiting server verification${
        preset.payrollSensitive ? ' — excluded from payroll rows' : ''
      }.`,
    })
  }

  if (flagged > 0) {
    warnings.push({
      code: 'flagged',
      tone: 'warning',
      message: `${flagged} flagged punch${flagged === 1 ? '' : 'es'} ${
        preset.payrollSensitive
          ? 'excluded until a supervisor clears the rule hit'
          : 'carry a review note'
      }.`,
    })
  }

  const awaitingApproval = jobs.filter(
    (job) => job.requiresSupervisorApproval && job.state !== 'sent',
  ).length
  if (awaitingApproval > 0) {
    warnings.push({
      code: 'approval',
      tone: 'warning',
      message: `${awaitingApproval} outbound batch${awaitingApproval === 1 ? '' : 'es'} still await supervisor approval before ERP delivery.`,
    })
  }

  const payrollLocked = jobs.filter(
    (job) => job.payrollLocked && job.state !== 'sent',
  ).length
  if (payrollLocked > 0) {
    warnings.push({
      code: 'payroll_lock',
      tone: 'danger',
      message:
        'Payroll period is locked. Exports are marked review-only until the lock is released.',
    })
  }

  if (filters.timeMode === 'raw') {
    warnings.push({
      code: 'raw_time',
      tone: 'warning',
      message:
        'Raw terminal timestamps selected — drift is not corrected; payroll systems may reject the file.',
    })
  }

  if (filters.timeZone === 'UTC') {
    warnings.push({
      code: 'timezone',
      tone: 'info',
      message: 'Timestamps are written in UTC (ISO 8601) for downstream interchange.',
    })
  }

  if (!mapping.validation.ok) {
    warnings.push({
      code: 'mapping',
      tone: 'danger',
      message: `Prescribed mapping “${mapping.profile.label}” has ${mapping.validation.errors.length} validation error${
        mapping.validation.errors.length === 1 ? '' : 's'
      }: ${mapping.validation.errors.join(' ')}`,
    })
  }

  const estimatedBytes =
    recordCount * FORMAT_BYTES[filters.format] +
    (filters.includeHeaders ? 480 : 0)

  return {
    recordCount,
    excludedRecords: excluded,
    estimatedBytes,
    fileName: exportFileName(filters),
    scopeSummary: describeExportScope(filters),
    warnings,
    blockers,
    mapping: summarizeExportColumnMapping(
      filters.presetId,
      filters.columnMappingId,
    ),
  }
}

export function formatExportSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

/* ------------------------------------------------------------------ */
/* Export history                                                      */
/* ------------------------------------------------------------------ */

export type ExportStatus = 'ready' | 'failed'

export interface ExportArtifact {
  id: string
  presetId: ExportPresetId
  presetName: string
  format: ExportFormat
  fileName: string
  /** Buyer-prescribed layout applied at generation time (when available). */
  columnMapping?: {
    id: string
    label: string
    rulesId: string
    delimiter: string
    headerCase: ExportFormatRules['headerCase']
  }
  recordCount: number
  sizeBytes: number
  timeMode: ExportTimeMode
  timeZone: ExportTimeZone
  scopeSummary: string
  status: ExportStatus
  requestedBy: string
  createdAtUtc: string
  auditRef: string
  reason: string
  signed: true
  expiresAtUtc: string
  downloadPath: string
  errorMessage: string | null
}

function isoMinutesBefore(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) - minutes * 60_000).toISOString()
}

function isoHoursBefore(iso: string, hours: number): string {
  return isoMinutesBefore(iso, hours * 60)
}

function compactDate(iso: string): string {
  return iso.slice(0, 10).replaceAll('-', '')
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0')
}

function buildSeedArtifact(
  id: string,
  presetId: ExportPresetId,
  format: ExportFormat,
  recordCount: number,
  sizeBytes: number,
  requestedBy: string,
  createdAtUtc: string,
  reason: string,
  scopeSummary: string,
  timeMode: ExportTimeMode = 'ntp',
  timeZone: ExportTimeZone = 'Asia/Kolkata',
): ExportArtifact {
  const preset = findExportPreset(presetId)
  const time = timeMode === 'raw' ? 'raw' : 'ntp'
  const zone = timeZone === 'UTC' ? 'utc' : 'ist'
  return {
    id,
    presetId,
    presetName: preset.name,
    format,
    fileName: `${presetId}_${compactDate(createdAtUtc)}_${time}_${zone}.${format}`,
    recordCount,
    sizeBytes,
    timeMode,
    timeZone,
    scopeSummary,
    status: 'ready',
    requestedBy,
    createdAtUtc,
    auditRef: `AUD-${compactDate(createdAtUtc)}-E${id.slice(-3)}`,
    reason,
    signed: true,
    expiresAtUtc: new Date(
      Date.parse(createdAtUtc) + 24 * 60 * 60_000,
    ).toISOString(),
    downloadPath: `/api/v1/exports/${id}/download`,
    errorMessage: null,
  }
}

export const EXPORT_HISTORY: readonly ExportArtifact[] = [
  buildSeedArtifact(
    'EXP-20261207-007',
    'payroll_input',
    'xlsx',
    63,
    10_480,
    'A. Sharma (OP-1001)',
    isoMinutesBefore(ATTENDANCE_AS_OF_UTC, 35),
    'Payroll W1 revision with overtime column mapping v1.4.',
    '01–07 Dec · All shifts · All departments · All terminals',
  ),
  buildSeedArtifact(
    'EXP-20261207-006',
    'attendance_register',
    'csv',
    84,
    12_688,
    'P. Nair (OP-1042)',
    isoHoursBefore(ATTENDANCE_AS_OF_UTC, 1),
    'Weekly attendance reconciliation before the payroll cutoff.',
    '01–07 Dec · All shifts · All departments · All terminals',
  ),
  buildSeedArtifact(
    'EXP-20261207-005',
    'payroll_input',
    'xlsx',
    61,
    10_042,
    'A. Sharma (OP-1001)',
    isoHoursBefore(ATTENDANCE_AS_OF_UTC, 3),
    'Payroll W1 draft for Finance review.',
    '01–06 Dec · All shifts · All departments · All terminals',
  ),
  buildSeedArtifact(
    'EXP-20261207-004',
    'erp_punch_feed',
    'json',
    57,
    15_588,
    'Edge scheduler',
    isoHoursBefore(ATTENDANCE_AS_OF_UTC, 5),
    'Scheduled ERP punch feed (automated, 15-minute cadence).',
    '06 Dec · Shift C · All departments · All terminals',
  ),
  buildSeedArtifact(
    'EXP-20261206-003',
    'statutory_audit',
    'xml',
    76,
    22_635,
    'P. Nair (OP-1042)',
    isoHoursBefore(ATTENDANCE_AS_OF_UTC, 22),
    'Statutory audit sample for the labour inspection file.',
    '01–06 Dec · All shifts · All departments · All terminals',
  ),
  buildSeedArtifact(
    'EXP-20261206-002',
    'attendance_register',
    'csv',
    76,
    11_476,
    'A. Sharma (OP-1001)',
    isoHoursBefore(ATTENDANCE_AS_OF_UTC, 28),
    'Nightly register export for the operations review.',
    '01–06 Dec · All shifts · All departments · All terminals',
  ),
  buildSeedArtifact(
    'EXP-20261205-001',
    'payroll_input',
    'xlsx',
    54,
    8_912,
    'P. Nair (OP-1042)',
    isoHoursBefore(ATTENDANCE_AS_OF_UTC, 50),
    'Payroll W1 advance review for Finance.',
    '01–05 Dec · All shifts · All departments · All terminals',
  ),
  {
    ...buildSeedArtifact(
      'EXP-20261207-008',
      'payroll_input',
      'xlsx',
      0,
      0,
      'A. Sharma (OP-1001)',
      isoMinutesBefore(ATTENDANCE_AS_OF_UTC, 55),
      'Payroll W1 revision with overtime column mapping v1.4.',
      '01–07 Dec · All shifts · All departments · All terminals',
    ),
    status: 'failed',
    errorMessage:
      'Column map “payroll_v1.4” was not found on the edge renderer. Re-export after the template catalogue sync completes.',
  },
]

/* ------------------------------------------------------------------ */
/* ERP sync queue                                                      */
/* ------------------------------------------------------------------ */

export type SyncTarget = 'erp' | 'hrms' | 'payroll'
export type SyncJobState = 'pending' | 'sent' | 'failed' | 'dead_letter'

export interface SyncJob {
  id: string
  batchRef: string
  target: SyncTarget
  dataset: string
  periodLabel: string
  recordCount: number
  state: SyncJobState
  attemptCount: number
  maxAttempts: number
  lastAttemptAtUtc: string | null
  nextRetryAtUtc: string | null
  failureCode: string | null
  failureMessage: string | null
  requiresSupervisorApproval: boolean
  payrollLocked: boolean
  createdAtUtc: string
  auditRef: string
}

function buildJob(
  sequence: number,
  target: SyncTarget,
  dataset: string,
  periodLabel: string,
  recordCount: number,
  state: SyncJobState,
  attemptCount: number,
  minutesAgo: number,
  options: {
    failureCode?: string
    failureMessage?: string
    approval?: boolean
    payrollLocked?: boolean
    nextRetryMinutes?: number
  } = {},
): SyncJob {
  const createdAtUtc = isoMinutesBefore(ATTENDANCE_AS_OF_UTC, minutesAgo)
  const lastAttemptAtUtc =
    state === 'pending' ? null : isoMinutesBefore(ATTENDANCE_AS_OF_UTC, Math.max(2, minutesAgo - 6))
  return {
    id: `SYN-20261207-${pad(sequence, 3)}`,
    batchRef: `${target.toUpperCase()}-1207-${pad(sequence, 2)}`,
    target,
    dataset,
    periodLabel,
    recordCount,
    state,
    attemptCount,
    maxAttempts: 5,
    lastAttemptAtUtc,
    nextRetryAtUtc:
      state === 'failed' || state === 'dead_letter'
        ? isoMinutesBefore(
            ATTENDANCE_AS_OF_UTC,
            -(options.nextRetryMinutes ?? (state === 'dead_letter' ? 0 : 5)),
          )
        : null,
    failureCode: options.failureCode ?? null,
    failureMessage: options.failureMessage ?? null,
    requiresSupervisorApproval: options.approval ?? false,
    payrollLocked: options.payrollLocked ?? false,
    createdAtUtc,
    auditRef: `AUD-20261207-R${pad(sequence, 3)}`,
  }
}

export const SYNC_JOBS: readonly SyncJob[] = [
  buildJob(
    14,
    'erp',
    'Attendance punch feed',
    '07 Dec · Shift B window',
    42,
    'pending',
    0,
    4,
  ),
  buildJob(
    13,
    'hrms',
    'Payroll input',
    'Dec 2026 · Week 1',
    128,
    'sent',
    1,
    18,
  ),
  buildJob(
    12,
    'erp',
    'Attendance punch feed',
    '07 Dec · Shift A',
    61,
    'failed',
    2,
    26,
    {
      failureCode: 'ERP_TIMEOUT',
      failureMessage:
        'ERP gateway timed out after 30 s while acknowledging batch ERP-1207-12. Safe to retry — idempotency key is preserved.',
      nextRetryMinutes: 4,
    },
  ),
  buildJob(
    11,
    'payroll',
    'Payroll input',
    'Dec 2026 · Week 1',
    214,
    'dead_letter',
    5,
    62,
    {
      failureCode: 'PAYROLL_PERIOD_LOCKED',
      failureMessage:
        'Payroll period 2026-12 is locked in the HRMS. Release requires supervisor approval before the batch can be replayed.',
      approval: true,
      payrollLocked: true,
    },
  ),
  buildJob(
    10,
    'hrms',
    'Employee master delta',
    '07 Dec · Nightly',
    12,
    'sent',
    1,
    74,
  ),
  buildJob(
    9,
    'erp',
    'Attendance punch feed',
    '06 Dec · Shift C',
    57,
    'sent',
    1,
    108,
  ),
  buildJob(
    8,
    'payroll',
    'Payroll input',
    'Dec 2026 · Week 1',
    208,
    'failed',
    1,
    132,
    {
      failureCode: 'SCHEMA_MISMATCH',
      failureMessage:
        'HRMS rejected the payroll column “approved_ot_hours”. Supervisor must approve the revised column map before retry.',
      approval: true,
      nextRetryMinutes: 12,
    },
  ),
  buildJob(
    7,
    'hrms',
    'Leave ledger',
    '06 Dec · Nightly',
    9,
    'sent',
    1,
    150,
  ),
  buildJob(
    6,
    'erp',
    'Attendance punch feed',
    '06 Dec · Shift B',
    48,
    'dead_letter',
    5,
    176,
    {
      failureCode: 'AUTH_REVOKED',
      failureMessage:
        'Connector credential was revoked while the batch was in flight. Generate a replacement token, then requeue the dead letter.',
    },
  ),
  buildJob(
    5,
    'payroll',
    'Payroll input',
    'Dec 2026 · Week 1',
    199,
    'sent',
    1,
    200,
  ),
]

export interface SyncQueueSummary {
  total: number
  pending: number
  sent: number
  failed: number
  deadLetter: number
  retryable: number
  awaitingApproval: number
  payrollLocked: number
  queuedRecords: number
}

export function getSyncQueueSummary(
  jobs: readonly SyncJob[],
): SyncQueueSummary {
  const summary: SyncQueueSummary = {
    total: jobs.length,
    pending: 0,
    sent: 0,
    failed: 0,
    deadLetter: 0,
    retryable: 0,
    awaitingApproval: 0,
    payrollLocked: 0,
    queuedRecords: 0,
  }

  jobs.forEach((job) => {
    if (job.state === 'pending') summary.pending += 1
    else if (job.state === 'sent') summary.sent += 1
    else if (job.state === 'failed') summary.failed += 1
    else summary.deadLetter += 1

    if (job.state === 'failed' || job.state === 'dead_letter') {
      summary.retryable += 1
    }
    if (job.requiresSupervisorApproval && job.state !== 'sent') {
      summary.awaitingApproval += 1
    }
    if (job.payrollLocked && job.state !== 'sent') {
      summary.payrollLocked += 1
    }
    if (job.state !== 'sent') summary.queuedRecords += job.recordCount
  })

  return summary
}

/* ------------------------------------------------------------------ */
/* Sync actions                                                        */
/* ------------------------------------------------------------------ */

export interface SyncActionInput {
  reason: string
  actor: string
  atUtc?: string
}

export interface SyncActionResult {
  job: SyncJob
  auditRef: string
  message: string
}

export async function retrySyncJob(
  job: SyncJob,
  input: SyncActionInput,
): Promise<SyncActionResult> {
  return apiFetch<SyncActionResult>(
    `/api/v1/exports/erp-queue/${encodeURIComponent(job.id)}/retry`,
    { method: 'POST', body: { reason: input.reason } },
  )
}

export async function approveSyncJob(
  job: SyncJob,
  input: SyncActionInput,
): Promise<SyncActionResult> {
  return apiFetch<SyncActionResult>(
    `/api/v1/exports/erp-queue/${encodeURIComponent(job.id)}/approve`,
    { method: 'POST', body: { reason: input.reason } },
  )
}

/* ------------------------------------------------------------------ */
/* Export generation                                                   */
/* ------------------------------------------------------------------ */

export interface GenerateExportInput {
  reason: string
  actor: string
  atUtc?: string
}

export interface GenerateExportResult {
  artifact: ExportArtifact
  auditRef: string
  message: string
}

export async function generateExportArtifact(
  filters: ExportFilters,
  _jobs: readonly SyncJob[],
  input: GenerateExportInput,
): Promise<GenerateExportResult> {
  return apiFetch<GenerateExportResult>('/api/v1/exports/generate', {
    method: 'POST',
    body: {
      presetId: filters.presetId,
      format: filters.format,
      timeMode: filters.timeMode,
      timeZone: filters.timeZone,
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      shift: filters.shift,
      department: filters.department,
      terminalId: filters.terminalId,
      columnMappingId: filters.columnMappingId,
      reason: input.reason.trim(),
    },
  })
}

/** Download the signed artifact generated by the LAN API. */
export async function downloadExportArtifact(
  artifact: ExportArtifact,
): Promise<void> {
  await apiDownload(
    artifact.downloadPath || `/api/v1/exports/artifacts/${artifact.id}/download`,
    artifact.fileName,
  )
}

/* ------------------------------------------------------------------ */
/* Scoped tokens & webhooks                                            */
/* ------------------------------------------------------------------ */

export type ConnectorStatus = 'active' | 'revoked' | 'disabled'

export interface ApiToken {
  id: string
  label: string
  prefix: string
  maskedSecret: string
  scopes: readonly string[]
  createdAtUtc: string
  lastUsedAtUtc: string | null
  expiresAtUtc: string | null
  status: 'active' | 'revoked'
  revokedAtUtc: string | null
}

export const TOKEN_SCOPES: readonly {
  id: string
  label: string
  description: string
}[] = [
  {
    id: 'attendance:read',
    label: 'Attendance read',
    description: 'GET /api/v1/attendance and punch detail endpoints.',
  },
  {
    id: 'employees:read',
    label: 'Employees read',
    description: 'Employee master and template status endpoints.',
  },
  {
    id: 'exports:read',
    label: 'Exports read',
    description: 'Download signed export artifacts and manifests.',
  },
  {
    id: 'devices:read',
    label: 'Devices read',
    description: 'Fleet health, heartbeat and clock offset telemetry.',
  },
]

export const API_TOKENS: readonly ApiToken[] = [
  {
    id: 'TOK-001',
    label: 'Payroll bridge (HRMS)',
    prefix: 'hrm_live',
    maskedSecret: 'hrm_live_••••••••7f3a',
    scopes: ['attendance:read', 'exports:read'],
    createdAtUtc: '2026-09-14T06:20:00Z',
    lastUsedAtUtc: isoMinutesBefore(ATTENDANCE_AS_OF_UTC, 23),
    expiresAtUtc: '2027-03-14T06:20:00Z',
    status: 'active',
    revokedAtUtc: null,
  },
  {
    id: 'TOK-002',
    label: 'ERP attendance connector',
    prefix: 'hrm_live',
    maskedSecret: 'hrm_live_••••••••c1d8',
    scopes: ['attendance:read', 'devices:read'],
    createdAtUtc: '2026-10-02T11:05:00Z',
    lastUsedAtUtc: isoHoursBefore(ATTENDANCE_AS_OF_UTC, 5),
    expiresAtUtc: null,
    status: 'active',
    revokedAtUtc: null,
  },
  {
    id: 'TOK-003',
    label: 'Legacy T&A sync',
    prefix: 'hrm_live',
    maskedSecret: 'hrm_live_••••••••44aa',
    scopes: ['attendance:read'],
    createdAtUtc: '2026-06-30T09:40:00Z',
    lastUsedAtUtc: isoHoursBefore(ATTENDANCE_AS_OF_UTC, 168),
    expiresAtUtc: '2026-11-30T00:00:00Z',
    status: 'revoked',
    revokedAtUtc: '2026-11-02T07:15:00Z',
  },
]

export interface WebhookEndpoint {
  id: string
  label: string
  url: string
  events: readonly string[]
  maskedSecret: string
  status: 'active' | 'disabled'
  createdAtUtc: string
  lastDeliveryAtUtc: string | null
  failureCount: number
}

export const WEBHOOK_EVENTS: readonly {
  id: string
  label: string
  description: string
}[] = [
  {
    id: 'export.ready',
    label: 'Export ready',
    description: 'Signed artifact generated and ready for download.',
  },
  {
    id: 'sync.failed',
    label: 'Sync failed',
    description: 'ERP/HRMS batch rejected or timed out.',
  },
  {
    id: 'sync.dead_letter',
    label: 'Dead letter',
    description: 'Batch exhausted its retries and needs operator action.',
  },
  {
    id: 'punch.flagged',
    label: 'Punch flagged',
    description: 'Rule engine flagged a punch for supervisor review.',
  },
]

export const WEBHOOKS: readonly WebhookEndpoint[] = [
  {
    id: 'WH-001',
    label: 'ERP attendance sink',
    url: 'https://erp.hq.lan/hooks/attendance',
    events: ['export.ready', 'sync.failed'],
    maskedSecret: 'whsec_••••••••9b2e',
    status: 'active',
    createdAtUtc: '2026-08-11T10:15:00Z',
    lastDeliveryAtUtc: isoMinutesBefore(ATTENDANCE_AS_OF_UTC, 48),
    failureCount: 0,
  },
  {
    id: 'WH-002',
    label: 'HRMS payroll notifier',
    url: 'https://hrms.hq.lan/hooks/payroll',
    events: ['sync.failed', 'sync.dead_letter'],
    maskedSecret: 'whsec_••••••••6a71',
    status: 'active',
    createdAtUtc: '2026-09-19T05:30:00Z',
    lastDeliveryAtUtc: isoMinutesBefore(ATTENDANCE_AS_OF_UTC, 62),
    failureCount: 1,
  },
  {
    id: 'WH-003',
    label: 'SIEM audit stream',
    url: 'https://siem.hq.lan/ingest/attendance',
    events: ['export.ready', 'punch.flagged'],
    maskedSecret: 'whsec_••••••••0d4c',
    status: 'disabled',
    createdAtUtc: '2026-07-04T13:45:00Z',
    lastDeliveryAtUtc: isoHoursBefore(ATTENDANCE_AS_OF_UTC, 96),
    failureCount: 4,
  },
]

/* ------------------------------------------------------------------ */
/* Connector mutations                                                 */
/* ------------------------------------------------------------------ */

export interface GenerateTokenInput {
  label: string
  scopes: readonly string[]
  expiresAtUtc: string | null
  actor: string
  atUtc?: string
}

export interface SecretResult<T> {
  record: T
  secret: string
  auditRef: string
  message: string
}

export async function generateApiToken(
  input: GenerateTokenInput,
): Promise<SecretResult<ApiToken>> {
  return apiFetch<SecretResult<ApiToken>>('/api/v1/exports/connectors/tokens', {
    method: 'POST',
    body: {
      label: input.label.trim(),
      scopes: [...input.scopes],
      expiresAtUtc: input.expiresAtUtc,
      reason: `Scoped API token “${input.label.trim()}” generated from the LAN console.`,
    },
  })
}

export interface ConnectorActionResult<T> {
  record: T
  auditRef: string
  message: string
}

export async function revokeApiToken(
  token: ApiToken,
  input: SyncActionInput,
): Promise<ConnectorActionResult<ApiToken>> {
  return apiFetch<ConnectorActionResult<ApiToken>>(
    `/api/v1/exports/connectors/tokens/${encodeURIComponent(token.id)}/revoke`,
    { method: 'POST', body: { reason: input.reason } },
  )
}

export interface CreateWebhookInput {
  label: string
  url: string
  events: readonly string[]
  actor: string
  atUtc?: string
}

export async function createWebhook(
  input: CreateWebhookInput,
): Promise<SecretResult<WebhookEndpoint>> {
  return apiFetch<SecretResult<WebhookEndpoint>>(
    '/api/v1/exports/connectors/webhooks',
    {
      method: 'POST',
      body: {
        label: input.label.trim(),
        url: input.url.trim(),
        events: [...input.events],
        reason: `Webhook “${input.label.trim()}” registered from the LAN console.`,
      },
    },
  )
}

export async function rotateWebhookSecret(
  webhook: WebhookEndpoint,
  _input: SyncActionInput,
): Promise<SecretResult<WebhookEndpoint>> {
  return apiFetch<SecretResult<WebhookEndpoint>>(
    `/api/v1/exports/connectors/webhooks/${encodeURIComponent(webhook.id)}/rotate`,
    { method: 'POST' },
  )
}

export async function disableWebhook(
  webhook: WebhookEndpoint,
  input: SyncActionInput,
): Promise<ConnectorActionResult<WebhookEndpoint>> {
  return apiFetch<ConnectorActionResult<WebhookEndpoint>>(
    `/api/v1/exports/connectors/webhooks/${encodeURIComponent(webhook.id)}/disable`,
    { method: 'POST', body: { reason: input.reason } },
  )
}

/* ------------------------------------------------------------------ */
/* Diagnostics                                                         */
/* ------------------------------------------------------------------ */

export type CheckStatus = 'pass' | 'warn' | 'fail'

export interface ConnectionCheck {
  id: string
  label: string
  status: CheckStatus
  detail: string
}

export interface ConnectionTestResult {
  kind: 'token' | 'webhook'
  id: string
  targetLabel: string
  status: 'healthy' | 'degraded' | 'failed'
  latencyMs: number
  checkedAtUtc: string
  checks: ConnectionCheck[]
  summary: string
}

export interface ErpDryRunResult {
  kind: 'erp'
  id: string
  targetLabel: string
  status: 'healthy' | 'degraded' | 'failed'
  latencyMs: number
  checkedAtUtc: string
  checks: ConnectionCheck[]
  summary: string
  batches: number
  records: number
  accepted: number
  warnings: number
  rejected: number
}

export type DiagnosticResult = ConnectionTestResult | ErpDryRunResult

export async function runConnectionTest(
  kind: 'token' | 'webhook',
  target: ApiToken | WebhookEndpoint,
  _atUtc: string = new Date().toISOString(),
): Promise<ConnectionTestResult> {
  return apiFetch<ConnectionTestResult>(
    `/api/v1/exports/connectors/${encodeURIComponent(target.id)}/dry-run`,
    { method: 'POST', query: { kind } },
  )
}

export async function runErpDryRun(
  _jobs: readonly SyncJob[],
  _atUtc: string = new Date().toISOString(),
): Promise<ErpDryRunResult> {
  return apiFetch<ErpDryRunResult>('/api/v1/exports/erp-queue/dry-run', {
    method: 'POST',
  })
}

/* ------------------------------------------------------------------ */
/* Dataset                                                             */
/* ------------------------------------------------------------------ */

export interface ExportDataset {
  history: ExportArtifact[]
  jobs: SyncJob[]
  tokens: ApiToken[]
  webhooks: WebhookEndpoint[]
  generatedAtUtc: string
  asOfUtc: string
}

export async function fetchExportDataset(): Promise<ExportDataset> {
  return apiFetch<ExportDataset>('/api/v1/exports')
}

export const EXPORTS_AS_OF_UTC = ATTENDANCE_AS_OF_UTC
export const EXPORT_HISTORY_PAGE_SIZE = 5
export const SYNC_QUEUE_PAGE_SIZE = 6
