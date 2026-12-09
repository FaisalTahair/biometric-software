/**
 * Admin, Audit, Update Center & Backup mock API — Module 6 only.
 *
 * Shapes mirror the future FastAPI contracts:
 *   GET  /api/v1/admin/users
 *   POST /api/v1/admin/users/{id}/role
 *   GET  /api/v1/audit/logs
 *   POST /api/v1/audit/exports
 *   GET  /api/v1/admin/releases
 *   POST /api/v1/admin/releases/{id}/stage|advance|rollback
 *   GET  /api/v1/admin/backups
 *   POST /api/v1/admin/backups
 *   POST /api/v1/admin/backups/{id}/restore-check
 *
 * Timestamps are UTC ISO strings; readiness and IST formatting happen at the edge.
 * The audit log is generated deterministically so the demo is stable across reloads.
 */

import type { Role } from '@/store'

import { ATTENDANCE_AS_OF_UTC } from './attendance'
import { apiDownload, apiFetch } from './client'
import { DEVICES, LATEST_FIRMWARE } from './devices'
import { TERMINALS } from './dashboard'

export type AdminActorRole = Role | 'system'

export const ADMIN_AS_OF_UTC = ATTENDANCE_AS_OF_UTC
export const CONSOLE_RUNNING_VERSION = '0.2.0'
export const ADMIN_ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  hr_attendance_manager: 'HR / Attendance Manager',
  device_operator: 'Device Operator',
  auditor: 'Auditor',
}
export const ACTOR_ROLE_LABELS: Record<AdminActorRole, string> = {
  ...ADMIN_ROLE_LABELS,
  system: 'System',
}

/* ------------------------------------------------------------------ */
/* Time & deterministic helpers                                       */
/* ------------------------------------------------------------------ */

function isoMinutesBefore(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) - minutes * 60_000).toISOString()
}

function isoHoursBefore(iso: string, hours: number): string {
  return isoMinutesBefore(iso, hours * 60)
}

function isoDaysBefore(iso: string, days: number): string {
  return isoMinutesBefore(iso, days * 24 * 60)
}

function compactDate(iso: string): string {
  return iso.slice(0, 10).replaceAll('-', '')
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0')
}

function hashString(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619) >>> 0
  }
  return hash
}

const HEX = '0123456789abcdef'

function hex8(value: number): string {
  let out = ''
  let current = value >>> 0
  for (let index = 0; index < 8; index += 1) {
    out += HEX[current & 0xf]
    current >>>= 4
  }
  return out
}

/** Deterministic 64-character hex digest used for mock SHA-256 display. */
export function mockSha256(seed: string): string {
  const chunks: string[] = []
  for (let index = 0; index < 8; index += 1) {
    chunks.push(hex8(hashString(`${seed}:${index}`)))
  }
  return chunks.join('').slice(0, 64)
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)] ?? items[0]
}

export function formatStorageBytes(bytes: number): string {
  if (bytes >= 1024 ** 4) return `${(bytes / 1024 ** 4).toFixed(1)} TB`
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

/* ------------------------------------------------------------------ */
/* Console users & RBAC                                               */
/* ------------------------------------------------------------------ */

export type UserStatus = 'active' | 'disabled'

export interface ConsoleUser {
  id: string
  username: string
  displayName: string
  email: string
  operatorId: string
  role: Role
  status: UserStatus
  mfaEnabled: boolean
  createdAtUtc: string
  lastLoginAtUtc: string | null
  roleAssignedAtUtc: string
  passwordChangedAtUtc: string
  site: string
  note: string
}

export const CONSOLE_USERS: readonly ConsoleUser[] = [
  {
    id: 'usr-super-admin',
    username: 'admin',
    displayName: 'A. Sharma',
    email: 'admin@biometric.lan',
    operatorId: 'OP-1001',
    role: 'super_admin',
    status: 'active',
    mfaEnabled: true,
    createdAtUtc: '2025-03-18T04:20:00Z',
    lastLoginAtUtc: isoMinutesBefore(ADMIN_AS_OF_UTC, 18),
    roleAssignedAtUtc: '2025-03-18T04:20:00Z',
    passwordChangedAtUtc: '2026-11-02T06:10:00Z',
    site: 'HQ Campus',
    note: 'Primary console owner; holds break-glass recovery key.',
  },
  {
    id: 'usr-super-backup',
    username: 'admin.backup',
    displayName: 'N. Rao',
    email: 'n.rao@biometric.lan',
    operatorId: 'OP-1002',
    role: 'super_admin',
    status: 'active',
    mfaEnabled: true,
    createdAtUtc: '2025-03-18T05:05:00Z',
    lastLoginAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 2),
    roleAssignedAtUtc: '2025-03-18T05:05:00Z',
    passwordChangedAtUtc: '2026-09-21T11:30:00Z',
    site: 'HQ Campus',
    note: 'Secondary administrator for change windows.',
  },
  {
    id: 'usr-hr-manager',
    username: 'hr.manager',
    displayName: 'P. Nair',
    email: 'hr@biometric.lan',
    operatorId: 'OP-1042',
    role: 'hr_attendance_manager',
    status: 'active',
    mfaEnabled: true,
    createdAtUtc: '2025-04-02T06:40:00Z',
    lastLoginAtUtc: isoMinutesBefore(ADMIN_AS_OF_UTC, 52),
    roleAssignedAtUtc: '2025-04-02T06:40:00Z',
    passwordChangedAtUtc: '2026-10-12T08:15:00Z',
    site: 'HQ Campus',
    note: 'Owns payroll cutoff approvals and attendance corrections.',
  },
  {
    id: 'usr-hr-payroll',
    username: 'hr.payroll',
    displayName: 'S. Venkatesh',
    email: 's.venkatesh@biometric.lan',
    operatorId: 'OP-1068',
    role: 'hr_attendance_manager',
    status: 'active',
    mfaEnabled: false,
    createdAtUtc: '2025-06-11T09:10:00Z',
    lastLoginAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 1),
    roleAssignedAtUtc: '2025-06-11T09:10:00Z',
    passwordChangedAtUtc: '2026-08-30T05:45:00Z',
    site: 'HQ Campus',
    note: 'Payroll liaison; MFA enrolment pending this quarter.',
  },
  {
    id: 'usr-device-operator',
    username: 'operator',
    displayName: 'R. Kumar',
    email: 'ops@biometric.lan',
    operatorId: 'OP-2015',
    role: 'device_operator',
    status: 'active',
    mfaEnabled: true,
    createdAtUtc: '2025-04-14T03:30:00Z',
    lastLoginAtUtc: isoMinutesBefore(ADMIN_AS_OF_UTC, 7),
    roleAssignedAtUtc: '2025-04-14T03:30:00Z',
    passwordChangedAtUtc: '2026-07-19T10:05:00Z',
    site: 'HQ Campus',
    note: 'Day-shift fleet owner for gates and production lines.',
  },
  {
    id: 'usr-ops-night',
    username: 'ops.night',
    displayName: 'K. Das',
    email: 'k.das@biometric.lan',
    operatorId: 'OP-2033',
    role: 'device_operator',
    status: 'active',
    mfaEnabled: true,
    createdAtUtc: '2025-09-02T12:20:00Z',
    lastLoginAtUtc: isoMinutesBefore(ADMIN_AS_OF_UTC, 190),
    roleAssignedAtUtc: '2025-09-02T12:20:00Z',
    passwordChangedAtUtc: '2026-11-18T15:40:00Z',
    site: 'HQ Campus',
    note: 'Night-shift terminal checks and USB ingest.',
  },
  {
    id: 'usr-ops-trainee',
    username: 'ops.trainee',
    displayName: 'T. Joseph',
    email: 't.joseph@biometric.lan',
    operatorId: 'OP-2077',
    role: 'device_operator',
    status: 'disabled',
    mfaEnabled: false,
    createdAtUtc: '2026-08-01T06:00:00Z',
    lastLoginAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 26),
    roleAssignedAtUtc: '2026-08-01T06:00:00Z',
    passwordChangedAtUtc: '2026-08-01T06:00:00Z',
    site: 'HQ Campus',
    note: 'Disabled after the training rotation ended.',
  },
  {
    id: 'usr-auditor',
    username: 'auditor',
    displayName: 'M. Iyer',
    email: 'audit@biometric.lan',
    operatorId: 'OP-3007',
    role: 'auditor',
    status: 'active',
    mfaEnabled: true,
    createdAtUtc: '2025-05-20T07:45:00Z',
    lastLoginAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 1),
    roleAssignedAtUtc: '2025-05-20T07:45:00Z',
    passwordChangedAtUtc: '2026-06-05T09:20:00Z',
    site: 'HQ Campus',
    note: 'Internal audit and statutory compliance evidence owner.',
  },
  {
    id: 'usr-auditor-ext',
    username: 'auditor.ext',
    displayName: 'L. Fernandes',
    email: 'l.fernandes@audit-partner.in',
    operatorId: 'OP-3012',
    role: 'auditor',
    status: 'disabled',
    mfaEnabled: true,
    createdAtUtc: '2026-02-10T08:30:00Z',
    lastLoginAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 74),
    roleAssignedAtUtc: '2026-02-10T08:30:00Z',
    passwordChangedAtUtc: '2026-02-10T08:30:00Z',
    site: 'External · VPN',
    note: 'External auditor; access closed after the FY26 audit.',
  },
]

export interface AdminRoleDefinition {
  id: Role
  label: string
  description: string
  scope: string
  permissions: readonly string[]
}

export const ADMIN_ROLE_DEFINITIONS: readonly AdminRoleDefinition[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    description:
      'Unrestricted console control, including users, audit, updates and backups.',
    scope: 'All modules · all sites',
    permissions: [
      'User & role administration',
      'Audit export & integrity review',
      'Stage, install and roll back releases',
      'Create backups and verify restores',
    ],
  },
  {
    id: 'hr_attendance_manager',
    label: 'HR / Attendance Manager',
    description:
      'Attendance corrections, payroll extracts and employee master control.',
    scope: 'Attendance · Employees · Exports',
    permissions: [
      'Correct and approve punches',
      'Manage employee master & templates',
      'Generate payroll and statutory exports',
      'Admin read-only · no compliance export',
    ],
  },
  {
    id: 'device_operator',
    label: 'Device Operator',
    description:
      'Terminal fleet health, on-site maintenance and USB ingestion.',
    scope: 'Devices · Attendance · Exports',
    permissions: [
      'NTP sync, template push and restart',
      'USB ingest and offline queue review',
      'Read-only exports and connectors',
      'Admin read-only · no compliance export',
    ],
  },
  {
    id: 'auditor',
    label: 'Auditor',
    description:
      'Read-only across records, exports and admin views; can generate sealed compliance exports.',
    scope: 'Read-only · all modules · audit export',
    permissions: [
      'Review attendance and employee records',
      'Inspect immutable audit trail',
      'Generate sealed compliance exports',
      'Read-only elsewhere · no mutations',
    ],
  },
]

export function isLastActiveSuperAdmin(
  users: readonly ConsoleUser[],
  user: ConsoleUser,
): boolean {
  if (user.role !== 'super_admin' || user.status !== 'active') return false
  return (
    users.filter(
      (candidate) =>
        candidate.role === 'super_admin' && candidate.status === 'active',
    ).length <= 1
  )
}

/* ------------------------------------------------------------------ */
/* Immutable audit log                                                */
/* ------------------------------------------------------------------ */

export type AuditOutcome = 'success' | 'denied' | 'failed'
export type AuditModule =
  | 'auth'
  | 'users'
  | 'roles'
  | 'attendance'
  | 'employees'
  | 'devices'
  | 'exports'
  | 'integrations'
  | 'updates'
  | 'backups'
  | 'system'

export interface AuditLogEntry {
  id: string
  timestampUtc: string
  actorName: string
  actorOperatorId: string
  actorRole: AdminActorRole
  module: AuditModule
  action: string
  actionLabel: string
  targetResource: string
  outcome: AuditOutcome
  reason: string | null
  sourceIp: string
  checksum: string
}

interface AuditActionSeed {
  code: string
  label: string
  module: AuditModule
  sensitive: boolean
}

const AUDIT_ACTIONS: readonly AuditActionSeed[] = [
  { code: 'auth.login', label: 'Successful sign-in', module: 'auth', sensitive: false },
  { code: 'auth.logout', label: 'Session ended', module: 'auth', sensitive: false },
  { code: 'auth.failed_login', label: 'Rejected sign-in attempt', module: 'auth', sensitive: false },
  { code: 'auth.password_change', label: 'Password changed', module: 'auth', sensitive: true },
  { code: 'users.create', label: 'Console user created', module: 'users', sensitive: true },
  { code: 'users.update', label: 'Console user profile updated', module: 'users', sensitive: true },
  { code: 'users.disable', label: 'Console user disabled', module: 'users', sensitive: true },
  { code: 'users.enable', label: 'Console user enabled', module: 'users', sensitive: true },
  { code: 'users.role_change', label: 'Role assignment changed', module: 'roles', sensitive: true },
  { code: 'users.password_reset', label: 'Password reset issued', module: 'users', sensitive: true },
  { code: 'attendance.correct', label: 'Punch corrected', module: 'attendance', sensitive: true },
  { code: 'attendance.approve', label: 'Punch approved', module: 'attendance', sensitive: false },
  { code: 'attendance.flag_resolve', label: 'Flag resolved', module: 'attendance', sensitive: true },
  { code: 'attendance.unmapped_map', label: 'Unmapped punch linked', module: 'attendance', sensitive: true },
  { code: 'employees.enroll', label: 'Biometric enrolment', module: 'employees', sensitive: true },
  { code: 'employees.template_delete', label: 'Template deleted', module: 'employees', sensitive: true },
  { code: 'devices.ntp_sync', label: 'NTP resynchronisation', module: 'devices', sensitive: false },
  { code: 'devices.template_push', label: 'Template push', module: 'devices', sensitive: false },
  { code: 'devices.restart', label: 'Terminal restart', module: 'devices', sensitive: false },
  { code: 'devices.usb_import', label: 'USB bundle ingested', module: 'devices', sensitive: false },
  { code: 'exports.generate', label: 'Export generated', module: 'exports', sensitive: false },
  { code: 'exports.download', label: 'Signed export downloaded', module: 'exports', sensitive: false },
  { code: 'integrations.token_revoke', label: 'API token revoked', module: 'integrations', sensitive: true },
  { code: 'integrations.webhook_update', label: 'Webhook endpoint changed', module: 'integrations', sensitive: true },
  { code: 'updates.stage', label: 'Release staged', module: 'updates', sensitive: true },
  { code: 'updates.download', label: 'Package download verified', module: 'updates', sensitive: false },
  { code: 'updates.verify', label: 'Package verification', module: 'updates', sensitive: false },
  { code: 'updates.install', label: 'Release installed', module: 'updates', sensitive: true },
  { code: 'updates.rollback', label: 'Release rolled back', module: 'updates', sensitive: true },
  { code: 'backups.create', label: 'Backup snapshot created', module: 'backups', sensitive: true },
  { code: 'backups.restore_check', label: 'Restore check run', module: 'backups', sensitive: true },
  { code: 'audit.export', label: 'Compliance export generated', module: 'system', sensitive: true },
  { code: 'system.retention', label: 'Retention policy reviewed', module: 'system', sensitive: true },
]

const REASON_TEMPLATES: readonly string[] = [
  'Quarterly access review — role aligned to least-privilege policy.',
  'Payroll cutoff correction approved by the HR manager.',
  'Clock drift exceeded the 500 ms tolerance; NTP resync required.',
  'Compliance evidence request from internal audit.',
  'Vendor package verified against the published SHA-256 manifest.',
  'Pre-update safety snapshot before the console rollout.',
  'Supervisor requested re-verification after a rule-engine flag.',
  'Employee separation received; access must be revoked today.',
  'Routine maintenance window approved by the site administrator.',
  'Statutory inspection sample required a signed audit extract.',
  'Biometric template replacement after a failed quality check.',
  'Fleet remediation after the offline gate terminal reconnected.',
]

const DEVICE_TARGETS = TERMINALS.map(
  (terminal) => `${terminal.id} · ${terminal.name}`,
)

const USER_TARGETS = CONSOLE_USERS.map(
  (user) => `${user.displayName} (${user.operatorId})`,
)

const EMPLOYEE_TARGETS = [
  'EMP-0421 · P. Nair · Human Resources',
  'EMP-0218 · R. Kumar · Production',
  'EMP-0339 · S. Venkatesh · Finance',
  'EMP-0147 · K. Das · Security',
  'EMP-0502 · M. Iyer · Quality Assurance',
  'EMP-0620 · T. Joseph · Stores',
  'EMP-0284 · A. Sharma · Administration',
]

const RELEASE_TARGETS = [
  'Console 0.2.1 · HQ node',
  'Edge agent 2.4.2 · all terminals',
  'Face firmware 3.8.3 · Gate ring',
  'Fingerprint firmware 2.9.5 · Stores ring',
]

function targetFor(action: AuditActionSeed, random: () => number): string {
  switch (action.module) {
    case 'users':
    case 'roles':
      return pick(USER_TARGETS, random)
    case 'attendance':
      return `Punch PCH-${1200 + Math.floor(random() * 480)} · ${pick(EMPLOYEE_TARGETS, random)}`
    case 'employees':
      return pick(EMPLOYEE_TARGETS, random)
    case 'devices':
      return pick(DEVICE_TARGETS, random)
    case 'exports':
      return `Artifact EXP-2026120${1 + Math.floor(random() * 6)}-0${11 + Math.floor(random() * 20)}`
    case 'integrations':
      return pick(
        [
          'Token · Payroll bridge (HRMS)',
          'Token · ERP attendance connector',
          'Webhook · ERP attendance sink',
          'Webhook · HRMS payroll notifier',
        ],
        random,
      )
    case 'updates':
      return pick(RELEASE_TARGETS, random)
    case 'backups':
      return `var_data/backups/console_2026-12-0${1 + Math.floor(random() * 7)}T01-00-00Z.tar.zst`
    case 'system':
      return pick(
        [
          'Retention policy · raw punch photos',
          'Audit range 01–07 Dec 2026',
          'License & support register',
        ],
        random,
      )
    default:
      return 'LAN console session'
  }
}

function outcomeFor(action: AuditActionSeed, random: () => number): AuditOutcome {
  if (action.code === 'auth.failed_login') return 'denied'
  if (action.code === 'updates.install' && random() < 0.08) return 'failed'
  if (action.code === 'backups.restore_check' && random() < 0.07) return 'failed'
  if (action.sensitive && random() < 0.025) return 'denied'
  return 'success'
}

const AUDIT_ACTOR_POOL: readonly {
  name: string
  operatorId: string
  role: AdminActorRole
}[] = [
  ...CONSOLE_USERS.map((user) => ({
    name: user.displayName,
    operatorId: user.operatorId,
    role: user.role as AdminActorRole,
  })),
  { name: 'Edge scheduler', operatorId: 'SYS-EDGE', role: 'system' },
  { name: 'Backup agent', operatorId: 'SYS-BACKUP', role: 'system' },
]

function buildAuditLog(): AuditLogEntry[] {
  const random = mulberry32(0x9e3779b9)
  const unsorted: Omit<AuditLogEntry, 'id'>[] = []
  const total = 5128

  for (let index = 0; index < total; index += 1) {
    const isRecent = index < 240
    const minutesAgo = isRecent
      ? 2 + Math.floor(random() * 10_078)
      : 8 * 1440 + Math.floor(random() * 1075 * 1440)
    const timestampUtc = isoMinutesBefore(ADMIN_AS_OF_UTC, minutesAgo)

    const action = pick(AUDIT_ACTIONS, random)
    const actor =
      action.module === 'updates' || action.module === 'backups'
        ? random() < 0.35
          ? pick(AUDIT_ACTOR_POOL.slice(-2), random)
          : pick(AUDIT_ACTOR_POOL.slice(0, 8), random)
        : pick(AUDIT_ACTOR_POOL.slice(0, 8), random)

    const outcome = outcomeFor(action, random)
    const needsReason = action.sensitive || outcome !== 'success' || random() < 0.18
    const reason = needsReason ? pick(REASON_TEMPLATES, random) : null
    const sourceIp =
      actor.role === 'system'
        ? '127.0.0.1'
        : `10.20.4.${20 + Math.floor(random() * 80)}`

    unsorted.push({
      timestampUtc,
      actorName: actor.name,
      actorOperatorId: actor.operatorId,
      actorRole: actor.role,
      module: action.module,
      action: action.code,
      actionLabel: `${action.label}${
        outcome === 'failed'
          ? ' · failed'
          : outcome === 'denied'
            ? ' · denied'
            : ''
      }`,
      targetResource: targetFor(action, random),
      outcome,
      reason,
      sourceIp,
      checksum: mockSha256(`${action.code}:${timestampUtc}:${actor.operatorId}`).slice(0, 16),
    })
  }

  return unsorted
    .sort((left, right) => right.timestampUtc.localeCompare(left.timestampUtc))
    .map((entry, index) => ({
      ...entry,
      id: `AUD-${compactDate(entry.timestampUtc)}-${pad(total - index, 4)}`,
      actionLabel: entry.actionLabel,
    }))
}

export const AUDIT_LOGS: readonly AuditLogEntry[] = buildAuditLog()
export const AUDIT_CAPACITY = 5000
export const AUDIT_CAPACITY_LABEL = '5,000+'

export const AUDIT_RETENTION = {
  capacityLabel: AUDIT_CAPACITY_LABEL,
  retained: AUDIT_LOGS.length,
  oldestUtc: AUDIT_LOGS[AUDIT_LOGS.length - 1]?.timestampUtc ?? ADMIN_AS_OF_UTC,
  newestUtc: AUDIT_LOGS[0]?.timestampUtc ?? ADMIN_AS_OF_UTC,
  sealStatus: 'verified' as const,
  chainHead: mockSha256('audit-chain-head-2026-12-07'),
  lastSealedAtUtc: ADMIN_AS_OF_UTC,
  archivedBeyondYears: 3,
}

export interface AuditFilters {
  query: string
  module: AuditModule | 'all'
  role: AdminActorRole | 'all'
  outcome: AuditOutcome | 'all'
  fromDate: string
  toDate: string
}

export const DEFAULT_AUDIT_FILTERS: AuditFilters = {
  query: '',
  module: 'all',
  role: 'all',
  outcome: 'all',
  fromDate: '2026-12-01',
  toDate: '2026-12-07',
}

function auditTimestamp(entry: AuditLogEntry): string {
  return (
    entry.timestampUtc ??
    (entry as AuditLogEntry & { timestamp_utc?: string }).timestamp_utc ??
    ''
  )
}

export function filterAuditLogs(
  entries: readonly AuditLogEntry[],
  filters: AuditFilters,
): AuditLogEntry[] {
  const query = filters.query.trim().toLowerCase()
  return entries
    .filter((entry): entry is AuditLogEntry => Boolean(entry))
    .filter((entry) => {
      const date = auditTimestamp(entry).slice(0, 10)
      if (date < filters.fromDate || date > filters.toDate) return false
      if (filters.module !== 'all' && entry.module !== filters.module) return false
      if (filters.role !== 'all' && entry.actorRole !== filters.role) return false
      if (filters.outcome !== 'all' && entry.outcome !== filters.outcome) {
        return false
      }
      if (!query) return true
      return [
        entry.id,
        entry.actorName,
        entry.actorOperatorId,
        entry.action,
        entry.actionLabel,
        entry.targetResource,
        entry.reason ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(query)
    })
}

export interface AuditSummary {
  total: number
  last24h: number
  failed: number
  denied: number
  sensitive: number
  newestUtc: string
  oldestUtc: string
}

export function getAuditSummary(
  entries: readonly AuditLogEntry[],
): AuditSummary {
  const last24hCutoff = Date.parse(isoDaysBefore(ADMIN_AS_OF_UTC, 1))
  return entries
    .filter((entry): entry is AuditLogEntry => Boolean(entry))
    .reduce<AuditSummary>(
      (summary, entry) => {
        summary.total += 1
        const timestamp = auditTimestamp(entry)
        if (timestamp && Date.parse(timestamp) >= last24hCutoff) {
          summary.last24h += 1
        }
        if (entry.outcome === 'failed') summary.failed += 1
        if (entry.outcome === 'denied') summary.denied += 1
        if (entry.reason) summary.sensitive += 1
        if (timestamp && timestamp > summary.newestUtc) {
          summary.newestUtc = timestamp
        }
        if (timestamp && (!summary.oldestUtc || timestamp < summary.oldestUtc)) {
          summary.oldestUtc = timestamp
        }
        return summary
      },
      {
        total: 0,
        last24h: 0,
        failed: 0,
        denied: 0,
        sensitive: 0,
        newestUtc: '',
        oldestUtc: '',
      },
    )
}

/* ------------------------------------------------------------------ */
/* Compliance exports                                                 */
/* ------------------------------------------------------------------ */

export type ComplianceExportFormat = 'csv' | 'json' | 'pdf'
export type ComplianceExportStatus = 'ready' | 'failed'

export interface ComplianceExport {
  id: string
  format: ComplianceExportFormat
  fileName: string
  recordCount: number
  sizeBytes: number
  sha256: string
  scopeSummary: string
  requestedBy: string
  createdAtUtc: string
  status: ComplianceExportStatus
  auditRef: string
  downloadPath: string
}

function buildComplianceExport(
  id: string,
  format: ComplianceExportFormat,
  recordCount: number,
  requestedBy: string,
  createdAtUtc: string,
  scopeSummary: string,
): ComplianceExport {
  const bytesPerRecord = format === 'pdf' ? 342 : format === 'json' ? 524 : 188
  return {
    id,
    format,
    fileName: `audit_${format}_${compactDate(createdAtUtc)}_${id.slice(-3)}.${format}`,
    recordCount,
    sizeBytes: recordCount * bytesPerRecord,
    sha256: mockSha256(`compliance:${id}`),
    scopeSummary,
    requestedBy,
    createdAtUtc,
    status: 'ready',
    auditRef: `AUD-${compactDate(createdAtUtc)}-C${id.slice(-3)}`,
    downloadPath: `/api/v1/audit/exports/${id}/download`,
  }
}

export const COMPLIANCE_EXPORTS: readonly ComplianceExport[] = [
  buildComplianceExport(
    'CMP-20261207-004',
    'json',
    238,
    'A. Sharma (OP-1001)',
    isoMinutesBefore(ADMIN_AS_OF_UTC, 50),
    '01–07 Dec 2026 · all modules · successful + failed',
  ),
  buildComplianceExport(
    'CMP-20261205-003',
    'csv',
    1204,
    'M. Iyer (OP-3007)',
    isoDaysBefore(ADMIN_AS_OF_UTC, 2),
    '24 Nov–05 Dec 2026 · users, roles, exports',
  ),
  buildComplianceExport(
    'CMP-20261130-002',
    'pdf',
    3860,
    'A. Sharma (OP-1001)',
    isoDaysBefore(ADMIN_AS_OF_UTC, 7),
    '01 Nov–30 Nov 2026 · full compliance pack',
  ),
  buildComplianceExport(
    'CMP-20261115-001',
    'csv',
    512,
    'M. Iyer (OP-3007)',
    isoDaysBefore(ADMIN_AS_OF_UTC, 22),
    '01–15 Nov 2026 · access administration only',
  ),
]

/* ------------------------------------------------------------------ */
/* Update & Release Center                                            */
/* ------------------------------------------------------------------ */

export type ReleaseComponent =
  | 'console'
  | 'edge_agent'
  | 'face_firmware'
  | 'fingerprint_firmware'

export type RolloutState =
  | 'available'
  | 'queued'
  | 'downloading'
  | 'verifying'
  | 'installed'
  | 'failed_rolled_back'

export const RELEASE_COMPONENT_LABELS: Record<ReleaseComponent, string> = {
  console: 'LAN console',
  edge_agent: 'Edge agent',
  face_firmware: 'Face firmware',
  fingerprint_firmware: 'Fingerprint firmware',
}

export interface ReleasePackage {
  id: string
  component: ReleaseComponent
  version: string
  releaseDate: string
  targetScope: string
  changelog: readonly string[]
  sha256: string
  sizeBytes: number
  signature: 'verified' | 'unverified' | 'failed'
  signedBy: string
  stagingTarget: string
  state: RolloutState
  progressPct: number
  requiresRestart: boolean
  stagedAtUtc: string | null
  installedAtUtc: string | null
  auditRef: string | null
  notes: string
}

export const RELEASES: readonly ReleasePackage[] = [
  {
    id: 'PKG-20261206-01',
    component: 'console',
    version: '0.2.1',
    releaseDate: '2026-12-06',
    targetScope: 'HQ LAN console node (1)',
    changelog: [
      'Adds scoped API-token rotation reminders.',
      'Improves 1366×768 table density and keyboard focus order.',
      'Fixes audit export pagination at the 5,000-entry boundary.',
    ],
    sha256: mockSha256('console-0.2.1'),
    sizeBytes: 26_214_400,
    signature: 'verified',
    signedBy: 'Vendor release key · RSA-4096',
    stagingTarget: 'Canary · console node only',
    state: 'available',
    progressPct: 0,
    requiresRestart: true,
    stagedAtUtc: null,
    installedAtUtc: null,
    auditRef: null,
    notes: 'Signed package verified locally; ready for the change window.',
  },
  {
    id: 'PKG-20261207-02',
    component: 'edge_agent',
    version: '2.4.2',
    releaseDate: '2026-12-07',
    targetScope: 'All terminals (12)',
    changelog: [
      'Reduces heartbeat payload size by 18%.',
      'Hardens USB bundle checksum handling.',
      'Adds store-and-forward retry for offline queues.',
    ],
    sha256: mockSha256('edge-2.4.2'),
    sizeBytes: 8_912_896,
    signature: 'verified',
    signedBy: 'Vendor release key · RSA-4096',
    stagingTarget: 'Ring 1 · Gate terminals (6)',
    state: 'queued',
    progressPct: 5,
    requiresRestart: false,
    stagedAtUtc: isoMinutesBefore(ADMIN_AS_OF_UTC, 42),
    installedAtUtc: null,
    auditRef: 'AUD-20261207-5102',
    notes: 'Staged for the 14:30 maintenance window.',
  },
  {
    id: 'PKG-20261207-03',
    component: 'face_firmware',
    version: '3.8.3',
    releaseDate: '2026-12-05',
    targetScope: 'Face terminals (6)',
    changelog: [
      'Improves liveness detection under cafeteria lighting.',
      'Fixes a rare template-cache lock at 1,192 templates.',
      'Adds signed NTP server pinning.',
    ],
    sha256: mockSha256('face-3.8.3'),
    sizeBytes: 42_467_328,
    signature: 'verified',
    signedBy: 'Vendor release key · RSA-4096',
    stagingTarget: 'Ring 2 · Block A/B (4 terminals)',
    state: 'downloading',
    progressPct: 38,
    requiresRestart: true,
    stagedAtUtc: isoHoursBefore(ADMIN_AS_OF_UTC, 2),
    installedAtUtc: null,
    auditRef: 'AUD-20261207-5098',
    notes: 'Downloading from the LAN package mirror.',
  },
  {
    id: 'PKG-20261207-04',
    component: 'fingerprint_firmware',
    version: '2.9.5',
    releaseDate: '2026-12-04',
    targetScope: 'Fingerprint terminals (6)',
    changelog: [
      'Speeds up 1:N matching by 9% on the FP-04 hardware.',
      'Adds anti-spoof scoring for dry-finger captures.',
      'Fixes an off-by-one in the enrolment quality score.',
    ],
    sha256: mockSha256('fp-2.9.5'),
    sizeBytes: 18_874_368,
    signature: 'verified',
    signedBy: 'Vendor release key · RSA-4096',
    stagingTarget: 'Ring 3 · Stores / QA / Security (6)',
    state: 'verifying',
    progressPct: 84,
    requiresRestart: true,
    stagedAtUtc: isoHoursBefore(ADMIN_AS_OF_UTC, 5),
    installedAtUtc: null,
    auditRef: 'AUD-20261207-5081',
    notes: 'Verifying SHA-256 against the vendor manifest.',
  },
  {
    id: 'PKG-20261128-05',
    component: 'edge_agent',
    version: '2.4.1',
    releaseDate: '2026-11-24',
    targetScope: 'All terminals (12)',
    changelog: [
      'Adds offline command queue visibility.',
      'Fixes template push accounting on reconnects.',
    ],
    sha256: mockSha256('edge-2.4.1'),
    sizeBytes: 8_650_752,
    signature: 'verified',
    signedBy: 'Vendor release key · RSA-4096',
    stagingTarget: 'Full fleet',
    state: 'installed',
    progressPct: 100,
    requiresRestart: false,
    stagedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 9),
    installedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 9),
    auditRef: 'AUD-20261128-4310',
    notes: 'Installed fleet-wide; 10 of 12 terminals acknowledged.',
  },
  {
    id: 'PKG-20261120-06',
    component: 'face_firmware',
    version: '3.8.2',
    releaseDate: '2026-11-15',
    targetScope: 'Face terminals (6)',
    changelog: [
      'Improves face capture in low-light gate lanes.',
      'Fixes template capacity reporting.',
    ],
    sha256: mockSha256('face-3.8.2'),
    sizeBytes: 41_943_040,
    signature: 'verified',
    signedBy: 'Vendor release key · RSA-4096',
    stagingTarget: 'Full face fleet',
    state: 'installed',
    progressPct: 100,
    requiresRestart: true,
    stagedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 17),
    installedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 17),
    auditRef: 'AUD-20261120-3980',
    notes: 'FG-03 remains on 3.7.9 pending a hardware service visit.',
  },
  {
    id: 'PKG-20261115-07',
    component: 'fingerprint_firmware',
    version: '2.9.4',
    releaseDate: '2026-11-10',
    targetScope: 'Fingerprint terminals (6)',
    changelog: [
      'Adds template compression for large enrolments.',
      'Stabilises the FP-02 optical sensor driver.',
    ],
    sha256: mockSha256('fp-2.9.4'),
    sizeBytes: 18_350_080,
    signature: 'verified',
    signedBy: 'Vendor release key · RSA-4096',
    stagingTarget: 'Full fingerprint fleet',
    state: 'installed',
    progressPct: 100,
    requiresRestart: true,
    stagedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 22),
    installedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 22),
    auditRef: 'AUD-20261115-3642',
    notes: 'FP-04 remains on 2.8.9 pending sensor replacement.',
  },
  {
    id: 'PKG-20261102-08',
    component: 'edge_agent',
    version: '2.3.9',
    releaseDate: '2026-10-28',
    targetScope: 'All terminals (12)',
    changelog: [
      'Experimental heartbeat batching.',
      'Adds diagnostic counters for offline queues.',
    ],
    sha256: mockSha256('edge-2.3.9'),
    sizeBytes: 8_388_608,
    signature: 'failed',
    signedBy: 'Signature mismatch · rejected',
    stagingTarget: 'Ring 1 · Gate terminals (6)',
    state: 'failed_rolled_back',
    progressPct: 100,
    requiresRestart: false,
    stagedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 35),
    installedAtUtc: null,
    auditRef: 'AUD-20261102-2841',
    notes:
      'Heartbeat regression on three terminals; automatic rollback to 2.3.4 completed.',
  },
]

function isInFlight(state: RolloutState): boolean {
  return state === 'queued' || state === 'downloading' || state === 'verifying'
}

export interface VersionMatrixRow {
  component: ReleaseComponent
  label: string
  consoleVersion: string | null
  terminalVersion: string | null
  terminalsCurrent: number
  terminalsTotal: number
  latestVersion: string
  status: 'current' | 'update_ready' | 'mixed' | 'deploying'
  detail: string
}

function latestVersionFor(
  releases: readonly ReleasePackage[],
  component: ReleaseComponent,
): ReleasePackage | undefined {
  return releases
    .filter((release) => release.component === component)
    .sort((left, right) => right.version.localeCompare(left.version, undefined, { numeric: true }))[0]
}

export function getVersionMatrix(
  releases: readonly ReleasePackage[],
): VersionMatrixRow[] {
  const faceDevices = DEVICES.filter((device) => device.mode === 'face')
  const fingerprintDevices = DEVICES.filter(
    (device) => device.mode === 'fingerprint',
  )
  const appCurrent = DEVICES.filter(
    (device) => device.appVersion === '2.4.1',
  ).length
  const faceCurrent = faceDevices.filter(
    (device) => device.firmwareVersion === LATEST_FIRMWARE.face,
  ).length
  const fpCurrent = fingerprintDevices.filter(
    (device) => device.firmwareVersion === LATEST_FIRMWARE.fingerprint,
  ).length

  const consolePkg = latestVersionFor(releases, 'console')
  const edgePkg = latestVersionFor(releases, 'edge_agent')
  const facePkg = latestVersionFor(releases, 'face_firmware')
  const fpPkg = latestVersionFor(releases, 'fingerprint_firmware')

  const statusFor = (
    current: number,
    total: number,
    latest: ReleasePackage | undefined,
  ): VersionMatrixRow['status'] => {
    if (latest && isInFlight(latest.state)) return 'deploying'
    if (current >= total) return 'current'
    if (current === 0) return 'update_ready'
    return 'mixed'
  }

  return [
    {
      component: 'console',
      label: RELEASE_COMPONENT_LABELS.console,
      consoleVersion: CONSOLE_RUNNING_VERSION,
      terminalVersion: null,
      terminalsCurrent: consolePkg && consolePkg.version === CONSOLE_RUNNING_VERSION ? 1 : 0,
      terminalsTotal: 1,
      latestVersion: consolePkg?.version ?? CONSOLE_RUNNING_VERSION,
      status: statusFor(
        consolePkg && consolePkg.version === CONSOLE_RUNNING_VERSION ? 1 : 0,
        1,
        consolePkg,
      ),
      detail: 'HQ console node · single instance',
    },
    {
      component: 'edge_agent',
      label: RELEASE_COMPONENT_LABELS.edge_agent,
      consoleVersion: null,
      terminalVersion: '2.4.1',
      terminalsCurrent: appCurrent,
      terminalsTotal: DEVICES.length,
      latestVersion: edgePkg?.version ?? '2.4.1',
      status: statusFor(appCurrent, DEVICES.length, edgePkg),
      detail: 'FG-03 and FP-04 on 2.3.4',
    },
    {
      component: 'face_firmware',
      label: RELEASE_COMPONENT_LABELS.face_firmware,
      consoleVersion: null,
      terminalVersion: LATEST_FIRMWARE.face,
      terminalsCurrent: faceCurrent,
      terminalsTotal: faceDevices.length,
      latestVersion: facePkg?.version ?? LATEST_FIRMWARE.face,
      status: statusFor(faceCurrent, faceDevices.length, facePkg),
      detail: 'FG-03 on 3.7.9 · service visit pending',
    },
    {
      component: 'fingerprint_firmware',
      label: RELEASE_COMPONENT_LABELS.fingerprint_firmware,
      consoleVersion: null,
      terminalVersion: LATEST_FIRMWARE.fingerprint,
      terminalsCurrent: fpCurrent,
      terminalsTotal: fingerprintDevices.length,
      latestVersion: fpPkg?.version ?? LATEST_FIRMWARE.fingerprint,
      status: statusFor(fpCurrent, fingerprintDevices.length, fpPkg),
      detail: 'FP-04 on 2.8.9 · sensor replacement pending',
    },
  ]
}

export interface ReleaseSummary {
  total: number
  available: number
  inFlight: number
  installed: number
  failed: number
  unsigned: number
  restartsPending: number
}

export function getReleaseSummary(
  releases: readonly ReleasePackage[],
): ReleaseSummary {
  return releases.reduce<ReleaseSummary>(
    (summary, release) => {
      summary.total += 1
      if (release.state === 'available') summary.available += 1
      if (isInFlight(release.state)) summary.inFlight += 1
      if (release.state === 'installed') summary.installed += 1
      if (release.state === 'failed_rolled_back') summary.failed += 1
      if (release.signature !== 'verified') summary.unsigned += 1
      if (
        release.requiresRestart &&
        (release.state === 'installed' || isInFlight(release.state))
      ) {
        summary.restartsPending += 1
      }
      return summary
    },
    {
      total: 0,
      available: 0,
      inFlight: 0,
      installed: 0,
      failed: 0,
      unsigned: 0,
      restartsPending: 0,
    },
  )
}

/* ------------------------------------------------------------------ */
/* Backups & retention                                                */
/* ------------------------------------------------------------------ */

export type RestoreStatus = 'verified' | 'pending' | 'failed'

export interface RestoreCheck {
  status: RestoreStatus
  checkedAtUtc: string | null
  durationSec: number | null
  detail: string
}

export type BackupKind = 'scheduled' | 'manual' | 'pre_restore'

export interface BackupSnapshot {
  id: string
  fileName: string
  kind: BackupKind
  createdAtUtc: string
  sizeBytes: number
  scope: string
  encrypted: boolean
  retentionDays: number
  expiresAtUtc: string
  storage: string
  sha256: string
  includes: readonly string[]
  restoreCheck: RestoreCheck
  auditRef: string
}

const BACKUP_SCOPE = [
  'PostgreSQL attendance database',
  'Biometric template store',
  'Audit log segments',
  'Console configuration',
  'Raw punch photo archive',
]

function backupFile(stampUtc: string): string {
  const stamp = stampUtc.slice(0, 19).replaceAll(':', '-')
  return `var_data/backups/console_${stamp}Z.tar.zst`
}

function buildBackup(
  id: string,
  kind: BackupKind,
  createdAtUtc: string,
  sizeBytes: number,
  restoreCheck: RestoreCheck,
  _note: string,
): BackupSnapshot {
  return {
    id,
    fileName: backupFile(createdAtUtc),
    kind,
    createdAtUtc,
    sizeBytes,
    scope: 'Full console state',
    encrypted: true,
    retentionDays: kind === 'manual' ? 30 : 90,
    expiresAtUtc: new Date(
      Date.parse(createdAtUtc) + (kind === 'manual' ? 30 : 90) * 86_400_000,
    ).toISOString(),
    storage: 'var_data/backups/ · BACKUP-VOL-01',
    sha256: mockSha256(`backup:${id}`),
    includes: BACKUP_SCOPE,
    restoreCheck,
    auditRef: `AUD-${compactDate(createdAtUtc)}-B${id.slice(-3)}`,
  }
}

export const BACKUPS: readonly BackupSnapshot[] = [
  buildBackup(
    'BKP-20261207-001',
    'scheduled',
    isoMinutesBefore(ADMIN_AS_OF_UTC, 525),
    46_137_438_208,
    {
      status: 'verified',
      checkedAtUtc: isoMinutesBefore(ADMIN_AS_OF_UTC, 498),
      durationSec: 112,
      detail:
        'SQLite integrity check, manifest checksum and 40 sample punch photos verified.',
    },
    'Nightly scheduled snapshot',
  ),
  buildBackup(
    'BKP-20261206-002',
    'scheduled',
    isoDaysBefore(ADMIN_AS_OF_UTC, 1) .slice(0, 11) + '01:00:00Z',
    45_982_876_160,
    {
      status: 'verified',
      checkedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 1),
      durationSec: 98,
      detail: 'Full restore-check passed; photo archive sample matched by checksum.',
    },
    'Nightly scheduled snapshot',
  ),
  buildBackup(
    'BKP-20261205-003',
    'pre_restore',
    isoDaysBefore(ADMIN_AS_OF_UTC, 2).slice(0, 11) + '18:40:00Z',
    44_318_294_016,
    {
      status: 'verified',
      checkedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 2),
      durationSec: 143,
      detail: 'Pre-restore safety snapshot for the audit database replay.',
    },
    'Captured before a controlled restore rehearsal.',
  ),
  buildBackup(
    'BKP-20261201-004',
    'scheduled',
    isoDaysBefore(ADMIN_AS_OF_UTC, 6).slice(0, 11) + '01:00:00Z',
    43_829_428_224,
    {
      status: 'failed',
      checkedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 5),
      durationSec: 64,
      detail:
        'Photo-archive sample failed the checksum comparison; retained for investigation, re-check required.',
    },
    'Monthly boundary snapshot; restore check flagged a photo segment.',
  ),
  buildBackup(
    'BKP-20261130-005',
    'manual',
    isoDaysBefore(ADMIN_AS_OF_UTC, 7).slice(0, 11) + '14:20:00Z',
    43_115_528_192,
    {
      status: 'verified',
      checkedAtUtc: isoDaysBefore(ADMIN_AS_OF_UTC, 7),
      durationSec: 106,
      detail: 'Manual compliance snapshot verified before the audit-pack export.',
    },
    'Manual snapshot requested by internal audit.',
  ),
  buildBackup(
    'BKP-20261123-006',
    'scheduled',
    isoDaysBefore(ADMIN_AS_OF_UTC, 14).slice(0, 11) + '01:00:00Z',
    41_774_694_400,
    {
      status: 'pending',
      checkedAtUtc: null,
      durationSec: null,
      detail: 'Restore check queued behind the current maintenance window.',
    },
    'Retained for the monthly archive set.',
  ),
]

export const BACKUP_VOLUME_BYTES = 2 * 1024 ** 4
export const BACKUP_ROOT = 'var_data/backups/'

export interface BackupSummary {
  total: number
  verified: number
  pending: number
  failed: number
  usedBytes: number
  freeBytes: number
  volumeBytes: number
  lastBackupAtUtc: string | null
  lastCheckAtUtc: string | null
}

export function getBackupSummary(
  backups: readonly BackupSnapshot[],
): BackupSummary {
  const usedBytes = backups.reduce(
    (total, backup) => total + backup.sizeBytes,
    0,
  )
  const lastBackup = backups
    .map((backup) => backup.createdAtUtc)
    .sort((left, right) => right.localeCompare(left))[0]
  const lastCheck = backups
    .map((backup) => backup.restoreCheck.checkedAtUtc)
    .filter((value): value is string => Boolean(value))
    .sort((left, right) => right.localeCompare(left))[0]

  return {
    total: backups.length,
    verified: backups.filter((backup) => backup.restoreCheck.status === 'verified')
      .length,
    pending: backups.filter((backup) => backup.restoreCheck.status === 'pending')
      .length,
    failed: backups.filter((backup) => backup.restoreCheck.status === 'failed')
      .length,
    usedBytes,
    freeBytes: Math.max(0, BACKUP_VOLUME_BYTES - usedBytes),
    volumeBytes: BACKUP_VOLUME_BYTES,
    lastBackupAtUtc: lastBackup ?? null,
    lastCheckAtUtc: lastCheck ?? null,
  }
}

export interface RetentionRule {
  id: string
  dataClass: string
  volume: string
  activeWindow: string
  archiveWindow: string
  archiveTier: string
  purge: string
  legalHold: boolean
  sizeLabel: string
}

export const RETENTION_RULES: readonly RetentionRule[] = [
  {
    id: 'retention-photos',
    dataClass: 'Raw punch photos',
    volume: '158,420 images · 150,000+',
    activeWindow: '90 days hot storage',
    archiveWindow: '3 years',
    archiveTier: 'NAS-02 · encrypted cold archive',
    purge: 'Auto-purge after the archive window; legal hold suspends deletion.',
    legalHold: false,
    sizeLabel: '1.2 TB',
  },
  {
    id: 'retention-attendance',
    dataClass: 'Attendance logs',
    volume: '150,000+ records',
    activeWindow: '24 months in PostgreSQL',
    archiveWindow: '3 years (yearly partitions)',
    archiveTier: 'Compressed cold partition',
    purge: 'Purged after 3 years unless a statutory hold is active.',
    legalHold: false,
    sizeLabel: '42 GB',
  },
  {
    id: 'retention-audit',
    dataClass: 'Audit logs',
    volume: '5,000+ entries',
    activeWindow: '3 years immutable (WORM)',
    archiveWindow: '3 years',
    archiveTier: 'Append-only object store',
    purge: 'No purge while the 3-year contract lifecycle is active.',
    legalHold: true,
    sizeLabel: '1.8 GB',
  },
  {
    id: 'retention-templates',
    dataClass: 'Biometric templates',
    volume: '5,000+ templates',
    activeWindow: 'Employment + 30 days',
    archiveWindow: 'No archive · privacy by design',
    archiveTier: 'Encrypted template store',
    purge: 'Deleted on separation plus 30 days; never exported in raw form.',
    legalHold: false,
    sizeLabel: '310 MB',
  },
  {
    id: 'retention-backups',
    dataClass: 'Console backups',
    volume: '6 snapshots · var_data/backups/',
    activeWindow: '90 days nightly',
    archiveWindow: '12 monthly + 3 yearly',
    archiveTier: 'BACKUP-VOL-01 + offline replica',
    purge: 'Expired snapshots pruned after the archive copy is sealed.',
    legalHold: false,
    sizeLabel: '418 GB',
  },
]

export const LICENSE_STATUS = {
  bidNo: 'GEM/2026/B/7906140',
  contractRef: 'GEM-AMC-2026-7906140',
  product: 'Off-Device LAN Web Console · Biometric Attendance',
  vendor: 'M/s SecureID Systems Pvt. Ltd.',
  startDate: '2025-04-01',
  endDate: '2028-03-31',
  daysRemaining: 480,
  termYears: 3,
  supportTier: 'Comprehensive AMC · 8×5 on-site',
  sla: '4-hour on-site response · 99.5% uptime',
  renewalStatus: 'Active · renewal review due 2028-01-31',
  coveredTerminals: 12,
  coveredTemplates: '5,000+',
  coveredLogs: '150,000+ attendance · 5,000+ audit',
  licenseKeyMasked: 'GEM-7906140-••••-3Y',
  storageIncluded: '2 TB encrypted backup volume',
  compliance: '3-year lifecycle · statutory retention',
} as const

/* ------------------------------------------------------------------ */
/* Mutations                                                          */
/* ------------------------------------------------------------------ */

export interface AdminActor {
  name: string
  operatorId: string
  role: Role
}

export interface AdminActionInput {
  reason: string
  actor: AdminActor
  atUtc?: string
}

export interface AdminActionResult<T> {
  record: T
  auditEntry: AuditLogEntry
  auditRef: string
  message: string
}

export async function assignUserRole(
  user: ConsoleUser,
  role: Role,
  input: AdminActionInput,
): Promise<AdminActionResult<ConsoleUser>> {
  return apiFetch<AdminActionResult<ConsoleUser>>(
    `/api/v1/admin/users/${encodeURIComponent(user.id)}/role`,
    { method: 'PATCH', body: { role, reason: input.reason } },
  )
}

export async function setUserStatus(
  user: ConsoleUser,
  status: UserStatus,
  input: AdminActionInput,
): Promise<AdminActionResult<ConsoleUser>> {
  return apiFetch<AdminActionResult<ConsoleUser>>(
    `/api/v1/admin/users/${encodeURIComponent(user.id)}/toggle-status`,
    { method: 'POST', body: { status, reason: input.reason } },
  )
}

export interface ComplianceExportInput extends AdminActionInput {
  format: ComplianceExportFormat
}

export async function createComplianceExport(
  _entries: readonly AuditLogEntry[],
  filters: AuditFilters,
  input: ComplianceExportInput,
): Promise<AdminActionResult<ComplianceExport>> {
  return apiFetch<AdminActionResult<ComplianceExport>>(
    '/api/v1/admin/audit-logs/export',
    {
      method: 'POST',
      body: {
        format: input.format,
        fromDate: filters.fromDate || null,
        toDate: filters.toDate || null,
        module: filters.module,
        reason: input.reason,
      },
    },
  )
}

/** Download the sealed audit extract served by the LAN API. */
export async function downloadComplianceExport(
  record: ComplianceExport,
): Promise<void> {
  await apiDownload(
    record.downloadPath ||
      `/api/v1/admin/audit-logs/exports/${record.id}/download`,
    record.fileName,
  )
}

/* ------------------------------------------------------------------ */
/* Release actions                                                    */
/* ------------------------------------------------------------------ */

export interface ReleaseActionInput extends AdminActionInput {
  target?: string
}

export async function stageRelease(
  release: ReleasePackage,
  input: ReleaseActionInput,
): Promise<AdminActionResult<ReleasePackage>> {
  return apiFetch<AdminActionResult<ReleasePackage>>(
    `/api/v1/admin/updates/${encodeURIComponent(release.id)}/rollout`,
    {
      method: 'POST',
      body: {
        action: 'stage',
        target: input.target?.trim() || null,
        reason: input.reason,
      },
    },
  )
}

export async function advanceRelease(
  release: ReleasePackage,
  input: AdminActionInput,
): Promise<AdminActionResult<ReleasePackage>> {
  return apiFetch<AdminActionResult<ReleasePackage>>(
    `/api/v1/admin/updates/${encodeURIComponent(release.id)}/rollout`,
    { method: 'POST', body: { action: 'advance', reason: input.reason } },
  )
}

export async function rollbackRelease(
  release: ReleasePackage,
  input: AdminActionInput,
): Promise<AdminActionResult<ReleasePackage>> {
  return apiFetch<AdminActionResult<ReleasePackage>>(
    `/api/v1/admin/updates/${encodeURIComponent(release.id)}/rollout`,
    { method: 'POST', body: { action: 'rollback', reason: input.reason } },
  )
}

/* ------------------------------------------------------------------ */
/* Backup actions                                                     */
/* ------------------------------------------------------------------ */

export async function createBackupSnapshot(
  input: AdminActionInput,
): Promise<AdminActionResult<BackupSnapshot>> {
  return apiFetch<AdminActionResult<BackupSnapshot>>(
    '/api/v1/admin/backups/snapshot',
    { method: 'POST', body: { reason: input.reason } },
  )
}

export async function runRestoreCheck(
  backup: BackupSnapshot,
  input: AdminActionInput,
): Promise<AdminActionResult<BackupSnapshot>> {
  return apiFetch<AdminActionResult<BackupSnapshot>>(
    `/api/v1/admin/backups/${encodeURIComponent(backup.id)}/restore-check`,
    { method: 'POST', body: { reason: input.reason } },
  )
}

export interface RetentionPolicyPatch {
  activeWindow?: string
  archiveWindow?: string
  archiveTier?: string
  purge?: string
  legalHold?: boolean
  sizeLabel?: string
}

export async function updateRetentionPolicy(
  policy: RetentionRule,
  patch: RetentionPolicyPatch,
  reason: string,
): Promise<AdminActionResult<RetentionRule>> {
  return apiFetch<AdminActionResult<RetentionRule>>(
    `/api/v1/admin/retention/${encodeURIComponent(policy.id)}`,
    { method: 'PATCH', body: { ...patch, reason } },
  )
}

/* ------------------------------------------------------------------ */
/* Dataset                                                            */
/* ------------------------------------------------------------------ */

export interface AdminDataset {
  users: ConsoleUser[]
  auditLogs: AuditLogEntry[]
  complianceExports: ComplianceExport[]
  releases: ReleasePackage[]
  backups: BackupSnapshot[]
  generatedAtUtc: string
  asOfUtc: string
}

export async function fetchAdminDataset(): Promise<AdminDataset> {
  return apiFetch<AdminDataset>('/api/v1/admin')
}

/* ------------------------------------------------------------------ */
/* Mock data boundary                                                 */
/* ------------------------------------------------------------------ */

/** The console now reads the live dataset; retained for compatibility. */
export const ADMIN_DATASET_SOURCE = 'lan-api' as const

export function resetAdminMockData(): void {
  // No-op: Module 6 state is authoritative in the on-premise database.
}

export const ADMIN_AUDIT_PAGE_SIZE = 12
