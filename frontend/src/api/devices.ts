/**
 * Devices & Fleet mock API — Module 4 only.
 *
 * Shapes mirror the future FastAPI payloads (GET /api/v1/devices/*), so the UI
 * can swap these helpers for real fetch calls without touching components.
 * The fleet is pinned to the 12 terminals used by the dashboard and attendance
 * modules, then enriched with hardware, clock, storage and audit telemetry.
 */

import { ATTENDANCE_AS_OF_UTC, ATTENDANCE_EMPLOYEES } from './attendance'
import { TERMINALS } from './dashboard'
import type { BiometricMode, PunchDirection } from './dashboard'

export type DeviceStatus = 'online' | 'offline' | 'degraded'
export type DeviceClockState = 'synced' | 'drifting' | 'stale'
export type DeviceCommandKind = 'ntp_sync' | 'template_push' | 'restart'

export type DeviceAuditAction =
  | 'ntp_sync'
  | 'template_push'
  | 'restart'
  | 'usb_import'
  | 'heartbeat_lost'
  | 'clock_drift'

export const DEVICES_AS_OF_UTC = ATTENDANCE_AS_OF_UTC
export const DEVICE_PAGE_SIZE = 8

/** Bid capacity figures surfaced across the console. */
export const DEVICE_TEMPLATE_CAPACITY = 5000
export const DEVICE_ATTENDANCE_CAPACITY = 150_000
export const DEVICE_AUDIT_CAPACITY = 5000
export const DEVICE_TEMPLATE_CAPACITY_LABEL = '5,000+'
export const DEVICE_ATTENDANCE_CAPACITY_LABEL = '150,000+'
export const DEVICE_AUDIT_CAPACITY_LABEL = '5,000+'

/** Clock offsets at or above this threshold degrade the terminal. */
export const NTP_TOLERANCE_MS = 500

export const LATEST_FIRMWARE: Record<BiometricMode, string> = {
  face: '3.8.2',
  fingerprint: '2.9.4',
}

export interface DeviceTemplateUsage {
  face: number
  fingerprint: number
}

export interface DeviceStorageUsage {
  attendanceLogs: number
  auditLogs: number
}

export interface DeviceAuditEntry {
  id: string
  action: DeviceAuditAction
  detail: string
  actor: string
  atUtc: string
}

export interface DeviceRecord {
  id: string
  name: string
  mode: BiometricMode
  zone: string
  location: string
  model: string
  serial: string
  ipAddress: string
  macAddress: string
  status: DeviceStatus
  lastHeartbeatAtUtc: string
  lastSyncAtUtc: string
  lastTemplatePushAtUtc: string
  lastNtpSyncAtUtc: string
  lastRestartAtUtc: string | null
  lastUsbImportAtUtc: string | null
  uptimeSeconds: number
  queuedPunches: number
  firmwareVersion: string
  appVersion: string
  ntpOffsetMs: number
  rtcDriftPpm: number
  ntpServer: string
  templates: DeviceTemplateUsage
  templateTargets: DeviceTemplateUsage
  storage: DeviceStorageUsage
  pendingCommands: number
  auditRef: string
  auditTrail: DeviceAuditEntry[]
}

/* ------------------------------------------------------------------ */
/* Seed + deterministic build                                          */
/* ------------------------------------------------------------------ */

interface DeviceSeed {
  id: string
  zone: string
  model: string
  serial: string
  ipAddress: string
  macAddress: string
  firmwareVersion: string
  appVersion: string
  /** Templates still queued on the terminal (baseline minus on-device count). */
  templateDeficit: number
  attendanceLogs: number
  auditLogs: number
  uptimeSeconds: number
  queuedPunches: number
  rtcDriftPpm: number
  ntpLagMinutes: number
  pushLagHours: number
  degraded?: boolean
}

const DEVICE_SEEDS: readonly DeviceSeed[] = [
  {
    id: 'FG-01',
    zone: 'Gate 1',
    model: 'VisionFace V5',
    serial: 'VF5-24-1101',
    ipAddress: '10.20.4.101',
    macAddress: '3C:A1:8F:04:61:01',
    firmwareVersion: '3.8.2',
    appVersion: '2.4.1',
    templateDeficit: 0,
    attendanceLogs: 6482,
    auditLogs: 412,
    uptimeSeconds: 1_084_320,
    queuedPunches: 0,
    rtcDriftPpm: 18,
    ntpLagMinutes: 12,
    pushLagHours: 6,
  },
  {
    id: 'FG-02',
    zone: 'Block A',
    model: 'VisionFace V5',
    serial: 'VF5-24-1102',
    ipAddress: '10.20.4.102',
    macAddress: '3C:A1:8F:04:61:02',
    firmwareVersion: '3.8.2',
    appVersion: '2.4.1',
    templateDeficit: 13,
    attendanceLogs: 5214,
    auditLogs: 388,
    uptimeSeconds: 902_400,
    queuedPunches: 0,
    rtcDriftPpm: 22,
    ntpLagMinutes: 24,
    pushLagHours: 9,
  },
  {
    id: 'FG-03',
    zone: 'Block C',
    model: 'VisionFace V4',
    serial: 'VF4-23-0871',
    ipAddress: '10.20.4.103',
    macAddress: '3C:A1:8F:04:61:03',
    firmwareVersion: '3.7.9',
    appVersion: '2.3.4',
    templateDeficit: 0,
    attendanceLogs: 4860,
    auditLogs: 356,
    uptimeSeconds: 1_042_240,
    queuedPunches: 42,
    rtcDriftPpm: 34,
    ntpLagMinutes: 2880,
    pushLagHours: 31,
  },
  {
    id: 'FG-04',
    zone: 'Gate 1',
    model: 'VisionFace V5',
    serial: 'VF5-24-1104',
    ipAddress: '10.20.4.104',
    macAddress: '3C:A1:8F:04:61:04',
    firmwareVersion: '3.8.2',
    appVersion: '2.4.1',
    templateDeficit: 0,
    attendanceLogs: 7102,
    auditLogs: 421,
    uptimeSeconds: 1_240_560,
    queuedPunches: 0,
    rtcDriftPpm: 16,
    ntpLagMinutes: 9,
    pushLagHours: 5,
  },
  {
    id: 'FG-05',
    zone: 'Gate 2',
    model: 'VisionFace V5',
    serial: 'VF5-24-1105',
    ipAddress: '10.20.4.105',
    macAddress: '3C:A1:8F:04:61:05',
    firmwareVersion: '3.8.2',
    appVersion: '2.4.1',
    templateDeficit: 0,
    attendanceLogs: 2318,
    auditLogs: 214,
    uptimeSeconds: 604_800,
    queuedPunches: 0,
    rtcDriftPpm: 20,
    ntpLagMinutes: 18,
    pushLagHours: 12,
  },
  {
    id: 'FG-06',
    zone: 'Block B',
    model: 'VisionFace V5',
    serial: 'VF5-24-1106',
    ipAddress: '10.20.4.106',
    macAddress: '3C:A1:8F:04:61:06',
    firmwareVersion: '3.8.2',
    appVersion: '2.4.1',
    templateDeficit: 0,
    attendanceLogs: 8904,
    auditLogs: 468,
    uptimeSeconds: 1_512_000,
    queuedPunches: 0,
    rtcDriftPpm: 15,
    ntpLagMinutes: 7,
    pushLagHours: 4,
  },
  {
    id: 'FP-01',
    zone: 'Production',
    model: 'BioPrint T3',
    serial: 'BT3-24-2101',
    ipAddress: '10.20.4.107',
    macAddress: '3C:A1:8F:04:72:01',
    firmwareVersion: '2.9.4',
    appVersion: '2.4.1',
    templateDeficit: 0,
    attendanceLogs: 9842,
    auditLogs: 492,
    uptimeSeconds: 1_335_360,
    queuedPunches: 0,
    rtcDriftPpm: 26,
    ntpLagMinutes: 11,
    pushLagHours: 7,
  },
  {
    id: 'FP-02',
    zone: 'Production',
    model: 'BioPrint T3',
    serial: 'BT3-24-2102',
    ipAddress: '10.20.4.108',
    macAddress: '3C:A1:8F:04:72:02',
    firmwareVersion: '2.9.4',
    appVersion: '2.4.1',
    templateDeficit: 0,
    attendanceLogs: 6731,
    auditLogs: 402,
    uptimeSeconds: 998_400,
    queuedPunches: 0,
    rtcDriftPpm: 84,
    ntpLagMinutes: 3240,
    pushLagHours: 22,
    degraded: true,
  },
  {
    id: 'FP-03',
    zone: 'Stores',
    model: 'BioPrint T3',
    serial: 'BT3-24-2103',
    ipAddress: '10.20.4.109',
    macAddress: '3C:A1:8F:04:72:03',
    firmwareVersion: '2.9.4',
    appVersion: '2.4.1',
    templateDeficit: 24,
    attendanceLogs: 5902,
    auditLogs: 366,
    uptimeSeconds: 1_101_600,
    queuedPunches: 0,
    rtcDriftPpm: 29,
    ntpLagMinutes: 16,
    pushLagHours: 10,
  },
  {
    id: 'FP-04',
    zone: 'Workshop',
    model: 'BioPrint T2',
    serial: 'BT2-23-0977',
    ipAddress: '10.20.4.110',
    macAddress: '3C:A1:8F:04:72:04',
    firmwareVersion: '2.8.9',
    appVersion: '2.3.4',
    templateDeficit: 88,
    attendanceLogs: 3411,
    auditLogs: 298,
    uptimeSeconds: 864_000,
    queuedPunches: 18,
    rtcDriftPpm: 41,
    ntpLagMinutes: 10_080,
    pushLagHours: 52,
  },
  {
    id: 'FP-05',
    zone: 'Block D',
    model: 'BioPrint T3',
    serial: 'BT3-24-2105',
    ipAddress: '10.20.4.111',
    macAddress: '3C:A1:8F:04:72:05',
    firmwareVersion: '2.9.4',
    appVersion: '2.4.1',
    templateDeficit: 0,
    attendanceLogs: 1963,
    auditLogs: 187,
    uptimeSeconds: 501_120,
    queuedPunches: 0,
    rtcDriftPpm: 17,
    ntpLagMinutes: 22,
    pushLagHours: 14,
  },
  {
    id: 'FP-06',
    zone: 'Gate 1',
    model: 'BioPrint T3',
    serial: 'BT3-24-2106',
    ipAddress: '10.20.4.112',
    macAddress: '3C:A1:8F:04:72:06',
    firmwareVersion: '2.9.4',
    appVersion: '2.4.1',
    templateDeficit: 0,
    attendanceLogs: 4287,
    auditLogs: 341,
    uptimeSeconds: 1_187_040,
    queuedPunches: 0,
    rtcDriftPpm: 19,
    ntpLagMinutes: 8,
    pushLagHours: 6,
  },
]

const FACE_ROSTER_TEMPLATES = 1379
const FINGERPRINT_ROSTER_TEMPLATES = 1192

function compactDate(iso: string): string {
  return iso.slice(0, 10).replaceAll('-', '')
}

function minutesBefore(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) - minutes * 60_000).toISOString()
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0')
}

function buildAuditTrail(
  seed: DeviceSeed,
  device: Pick<
    DeviceRecord,
    | 'id'
    | 'status'
    | 'mode'
    | 'lastHeartbeatAtUtc'
    | 'lastNtpSyncAtUtc'
    | 'lastTemplatePushAtUtc'
    | 'ntpOffsetMs'
    | 'ntpServer'
    | 'templates'
    | 'templateTargets'
    | 'queuedPunches'
  >,
): DeviceAuditEntry[] {
  const entries: DeviceAuditEntry[] = [
    {
      id: `dev-aud-${seed.id}-1`,
      action: 'ntp_sync',
      detail: `NTP resync with ${device.ntpServer} completed; offset ${formatOffsetMs(device.ntpOffsetMs)}.`,
      actor: 'Edge sync',
      atUtc: device.lastNtpSyncAtUtc,
    },
    {
      id: `dev-aud-${seed.id}-2`,
      action: 'template_push',
      detail: `${device.templates[device.mode].toLocaleString('en-IN')} ${device.mode} templates confirmed on-device (target ${device.templateTargets[device.mode].toLocaleString('en-IN')}).`,
      actor: 'Edge sync',
      atUtc: device.lastTemplatePushAtUtc,
    },
  ]

  if (device.status === 'offline') {
    entries.push({
      id: `dev-aud-${seed.id}-3`,
      action: 'heartbeat_lost',
      detail: `Heartbeat lost. ${device.queuedPunches} punches buffered on-device; USB fallback import available.`,
      actor: 'Edge monitor',
      atUtc: device.lastHeartbeatAtUtc,
    })
  }

  if (device.status === 'degraded') {
    entries.push({
      id: `dev-aud-${seed.id}-4`,
      action: 'clock_drift',
      detail: `NTP drift ${formatOffsetMs(device.ntpOffsetMs)} exceeded the ${NTP_TOLERANCE_MS} ms tolerance; punched times normalised on ingest.`,
      actor: 'NTP monitor',
      atUtc: minutesBefore(device.lastHeartbeatAtUtc, 3),
    })
  }

  return entries.sort((left, right) => right.atUtc.localeCompare(left.atUtc))
}

function buildDevice(seed: DeviceSeed, index: number): DeviceRecord {
  const terminal = TERMINALS.find((item) => item.id === seed.id)
  if (!terminal) {
    throw new Error(`Unknown terminal ${seed.id}`)
  }

  const status: DeviceStatus =
    terminal.status === 'offline'
      ? 'offline'
      : seed.degraded
        ? 'degraded'
        : 'online'

  const targetTemplates =
    terminal.mode === 'face'
      ? FACE_ROSTER_TEMPLATES
      : FINGERPRINT_ROSTER_TEMPLATES

  const templates: DeviceTemplateUsage = {
    face: terminal.mode === 'face' ? targetTemplates - seed.templateDeficit : 0,
    fingerprint:
      terminal.mode === 'fingerprint'
        ? targetTemplates - seed.templateDeficit
        : 0,
  }

  const heartbeat = terminal.lastHeartbeatAtUtc
  const lastNtpSyncAtUtc = minutesBefore(heartbeat, seed.ntpLagMinutes)
  const lastTemplatePushAtUtc = minutesBefore(heartbeat, seed.pushLagHours * 60)

  const base = {
    id: terminal.id,
    name: terminal.name,
    mode: terminal.mode,
    zone: seed.zone,
    location: terminal.location,
    model: seed.model,
    serial: seed.serial,
    ipAddress: seed.ipAddress,
    macAddress: seed.macAddress,
    status,
    lastHeartbeatAtUtc: heartbeat,
    lastSyncAtUtc: heartbeat,
    lastTemplatePushAtUtc,
    lastNtpSyncAtUtc,
    lastRestartAtUtc: null,
    lastUsbImportAtUtc: null,
    uptimeSeconds: seed.uptimeSeconds,
    queuedPunches: seed.queuedPunches,
    firmwareVersion: seed.firmwareVersion,
    appVersion: seed.appVersion,
    ntpOffsetMs: terminal.ntpOffsetMs,
    rtcDriftPpm: seed.rtcDriftPpm,
    ntpServer: '10.20.4.1',
    templates,
    templateTargets: {
      face: terminal.mode === 'face' ? targetTemplates : 0,
      fingerprint:
        terminal.mode === 'fingerprint' ? targetTemplates : 0,
    },
    storage: {
      attendanceLogs: seed.attendanceLogs,
      auditLogs: seed.auditLogs,
    },
    pendingCommands: 0,
    auditRef: `AUD-${compactDate(DEVICES_AS_OF_UTC)}-D${pad(index + 1, 3)}`,
    auditTrail: [],
  } satisfies DeviceRecord

  return {
    ...base,
    auditTrail: buildAuditTrail(seed, base),
  }
}

export const DEVICES: readonly DeviceRecord[] = DEVICE_SEEDS.map(buildDevice)

export const DEVICE_ZONES: readonly string[] = [
  ...new Set(DEVICES.map((device) => device.zone)),
].sort((left, right) => left.localeCompare(right))

/* ------------------------------------------------------------------ */
/* Formatting + derived state                                          */
/* ------------------------------------------------------------------ */

export function formatOffsetMs(offsetMs: number): string {
  if (offsetMs === 0) return '0 ms'
  const sign = offsetMs > 0 ? '+' : '-'
  const absolute = Math.abs(offsetMs)
  if (absolute >= 1000) {
    return `${sign}${(absolute / 1000).toFixed(2)} s`
  }
  return `${sign}${absolute} ms`
}

export function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function deviceClockState(
  device: Pick<DeviceRecord, 'status' | 'ntpOffsetMs'>,
): DeviceClockState {
  if (device.status === 'offline') return 'stale'
  return Math.abs(device.ntpOffsetMs) >= NTP_TOLERANCE_MS
    ? 'drifting'
    : 'synced'
}

/** Raw terminal clock (before NTP normalisation) for the last heartbeat. */
export function rawClockUtc(device: DeviceRecord): string {
  return new Date(
    Date.parse(device.lastHeartbeatAtUtc) + device.ntpOffsetMs,
  ).toISOString()
}

export function heartbeatAgeMinutes(device: DeviceRecord): number {
  return Math.max(
    0,
    Math.round(
      (Date.parse(DEVICES_AS_OF_UTC) - Date.parse(device.lastHeartbeatAtUtc)) /
        60_000,
    ),
  )
}

export function formatAge(minutes: number): string {
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export function isFirmwareCurrent(device: DeviceRecord): boolean {
  return device.firmwareVersion === LATEST_FIRMWARE[device.mode]
}

export function pendingTemplateDelta(device: DeviceRecord): number {
  return device.templateTargets[device.mode] - device.templates[device.mode]
}

export function deviceTemplateCount(device: DeviceRecord): number {
  return device.templates[device.mode]
}

/* ------------------------------------------------------------------ */
/* Dataset + filtering                                                 */
/* ------------------------------------------------------------------ */

export interface DeviceDataset {
  devices: DeviceRecord[]
  generatedAtUtc: string
  asOfUtc: string
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))

function cloneDevice(device: DeviceRecord): DeviceRecord {
  return {
    ...device,
    templates: { ...device.templates },
    templateTargets: { ...device.templateTargets },
    storage: { ...device.storage },
    auditTrail: device.auditTrail.map((entry) => ({ ...entry })),
  }
}

export async function fetchDeviceDataset(): Promise<DeviceDataset> {
  await wait(280)
  return {
    devices: DEVICES.map(cloneDevice),
    generatedAtUtc: new Date().toISOString(),
    asOfUtc: DEVICES_AS_OF_UTC,
  }
}

export interface DeviceFilters {
  query: string
  status: DeviceStatus | 'all'
  zone: string
  mode: BiometricMode | 'all'
}

export const DEFAULT_DEVICE_FILTERS: DeviceFilters = {
  query: '',
  status: 'all',
  zone: 'all',
  mode: 'all',
}

export function filterDevices(
  devices: readonly DeviceRecord[],
  filters: DeviceFilters,
): DeviceRecord[] {
  const query = filters.query.trim().toLowerCase()

  return devices.filter((device) => {
    if (filters.status !== 'all' && device.status !== filters.status) {
      return false
    }
    if (filters.zone !== 'all' && device.zone !== filters.zone) return false
    if (filters.mode !== 'all' && device.mode !== filters.mode) return false
    if (!query) return true

    return [
      device.id,
      device.name,
      device.zone,
      device.location,
      device.model,
      device.serial,
      device.ipAddress,
      device.macAddress,
      device.firmwareVersion,
    ].some((value) => value.toLowerCase().includes(query))
  })
}

const STATUS_RANK: Record<DeviceStatus, number> = {
  offline: 0,
  degraded: 1,
  online: 2,
}

/** Unhealthy terminals first so fleet operators see incidents immediately. */
export function sortDevicesByHealth(
  devices: readonly DeviceRecord[],
): DeviceRecord[] {
  return [...devices].sort((left, right) => {
    const rank = STATUS_RANK[left.status] - STATUS_RANK[right.status]
    if (rank !== 0) return rank
    return left.id.localeCompare(right.id)
  })
}

export function findDeviceByReference(
  devices: readonly DeviceRecord[],
  reference: string,
): DeviceRecord | undefined {
  const value = reference.trim().toLowerCase()
  if (!value) return undefined
  return devices.find(
    (device) =>
      device.id.toLowerCase() === value ||
      device.ipAddress.toLowerCase() === value ||
      device.serial.toLowerCase() === value,
  )
}

/* ------------------------------------------------------------------ */
/* Summary                                                             */
/* ------------------------------------------------------------------ */

export interface DeviceSummary {
  total: number
  online: number
  degraded: number
  offline: number
  reachable: number
  fleetHealthPct: number
  clockSynced: number
  clockDrifting: number
  clockStale: number
  maxDriftMs: number
  maxDriftDeviceId: string | null
  faceTemplates: number
  fingerprintTemplates: number
  templateCapacity: number
  templateUtilisationPct: number
  attendanceLogs: number
  attendanceCapacity: number
  attendanceUtilisationPct: number
  auditLogs: number
  auditCapacity: number
  queuedPunches: number
  outdatedFirmware: number
}

export function getDeviceSummary(
  devices: readonly DeviceRecord[],
): DeviceSummary {
  const summary: DeviceSummary = {
    total: devices.length,
    online: 0,
    degraded: 0,
    offline: 0,
    reachable: 0,
    fleetHealthPct: 0,
    clockSynced: 0,
    clockDrifting: 0,
    clockStale: 0,
    maxDriftMs: 0,
    maxDriftDeviceId: null,
    faceTemplates: 0,
    fingerprintTemplates: 0,
    templateCapacity: devices.length * DEVICE_TEMPLATE_CAPACITY,
    templateUtilisationPct: 0,
    attendanceLogs: 0,
    attendanceCapacity: devices.length * DEVICE_ATTENDANCE_CAPACITY,
    attendanceUtilisationPct: 0,
    auditLogs: 0,
    auditCapacity: devices.length * DEVICE_AUDIT_CAPACITY,
    queuedPunches: 0,
    outdatedFirmware: 0,
  }

  devices.forEach((device) => {
    if (device.status === 'online') summary.online += 1
    else if (device.status === 'degraded') summary.degraded += 1
    else summary.offline += 1

    const clock = deviceClockState(device)
    if (clock === 'synced') summary.clockSynced += 1
    else if (clock === 'drifting') summary.clockDrifting += 1
    else summary.clockStale += 1

    const drift = Math.abs(device.ntpOffsetMs)
    const better =
      drift > summary.maxDriftMs ||
      (drift === summary.maxDriftMs && summary.maxDriftDeviceId === null)
    if (better) {
      summary.maxDriftMs = drift
      summary.maxDriftDeviceId = device.id
    }

    summary.faceTemplates += device.templates.face
    summary.fingerprintTemplates += device.templates.fingerprint
    summary.attendanceLogs += device.storage.attendanceLogs
    summary.auditLogs += device.storage.auditLogs
    summary.queuedPunches += device.queuedPunches
    if (!isFirmwareCurrent(device)) summary.outdatedFirmware += 1
  })

  summary.reachable = summary.online + summary.degraded
  summary.fleetHealthPct =
    summary.total === 0
      ? 0
      : Number(((summary.reachable / summary.total) * 100).toFixed(1))

  const templates = summary.faceTemplates + summary.fingerprintTemplates
  summary.templateUtilisationPct =
    summary.templateCapacity === 0
      ? 0
      : Number(((templates / summary.templateCapacity) * 100).toFixed(1))

  summary.attendanceUtilisationPct =
    summary.attendanceCapacity === 0
      ? 0
      : Number(
          ((summary.attendanceLogs / summary.attendanceCapacity) * 100).toFixed(
            1,
          ),
        )

  return summary
}

/* ------------------------------------------------------------------ */
/* Fleet commands                                                      */
/* ------------------------------------------------------------------ */

export interface DeviceCommandInput {
  kind: DeviceCommandKind
  reason: string
  actor: string
  atUtc?: string
}

export interface DeviceCommandResult {
  device: DeviceRecord
  queued: boolean
  auditRef: string
  message: string
}

let deviceAuditSequence = 500

function nextDeviceAuditRef(atUtc: string): string {
  deviceAuditSequence += 1
  return `AUD-${compactDate(atUtc)}-D${pad(deviceAuditSequence, 3)}`
}

/**
 * Applies a mocked fleet command.
 * Unreachable terminals queue the command instead of mutating telemetry; the
 * audit trail records both executions and queued work.
 */
export function applyDeviceCommand(
  device: DeviceRecord,
  input: DeviceCommandInput,
): DeviceCommandResult {
  const atUtc = input.atUtc ?? new Date().toISOString()
  const reason = input.reason.trim()
  const reachable = device.status !== 'offline'
  const delta = pendingTemplateDelta(device)

  const next: DeviceRecord = {
    ...device,
    templates: { ...device.templates },
    storage: { ...device.storage },
  }
  let queued = false
  let detail: string
  let message: string

  if (input.kind === 'ntp_sync') {
    if (!reachable) {
      queued = true
      next.pendingCommands += 1
      detail = `NTP resync queued; terminal offline since ${device.lastHeartbeatAtUtc}.`
      message = `NTP sync queued for ${device.id}. The command applies when the terminal reconnects.`
    } else {
      const previous = device.ntpOffsetMs
      const numericId = Number(device.id.slice(3)) || 1
      const corrected = ((numericId * 5) % 9) - 4
      next.ntpOffsetMs = corrected
      next.lastNtpSyncAtUtc = atUtc
      next.lastHeartbeatAtUtc = atUtc
      next.lastSyncAtUtc = atUtc
      next.rtcDriftPpm = Math.max(6, Math.round(device.rtcDriftPpm / 3))
      if (device.status === 'degraded') next.status = 'online'
      detail = `NTP resync with ${device.ntpServer} corrected the clock from ${formatOffsetMs(previous)} to ${formatOffsetMs(corrected)}.`
      message = `NTP clock synced for ${device.id}. Offset corrected from ${formatOffsetMs(previous)} to ${formatOffsetMs(corrected)}.`
    }
  } else if (input.kind === 'template_push') {
    const target = device.templateTargets[device.mode]
    if (!reachable) {
      queued = true
      next.pendingCommands += 1
      detail = `Template push queued (${delta} ${device.mode} templates pending); terminal offline.`
      message = `Template push queued for ${device.id}. ${delta} templates sync on reconnect.`
    } else {
      next.templates[device.mode] = target
      next.lastTemplatePushAtUtc = atUtc
      next.lastHeartbeatAtUtc = atUtc
      next.lastSyncAtUtc = atUtc
      detail =
        delta > 0
          ? `${delta} ${device.mode} templates pushed; terminal now holds ${target.toLocaleString('en-IN')} of ${DEVICE_TEMPLATE_CAPACITY_LABEL}.`
          : `Roster baseline re-pushed; ${target.toLocaleString('en-IN')} ${device.mode} templates confirmed on-device.`
      message =
        delta > 0
          ? `${delta} ${device.mode} templates pushed to ${device.id}. Terminal now holds ${target.toLocaleString('en-IN')} templates.`
          : `${device.id} template set re-pushed. Terminal already held the full roster baseline.`
    }
  } else {
    if (!reachable) {
      queued = true
      next.pendingCommands += 1
      detail = 'Restart queued; terminal offline — command runs on the next heartbeat.'
      message = `Restart queued for ${device.id}. It runs when the terminal reconnects.`
    } else {
      next.uptimeSeconds = 0
      next.lastRestartAtUtc = atUtc
      next.lastHeartbeatAtUtc = atUtc
      next.lastSyncAtUtc = atUtc
      detail = 'Remote restart executed; terminal rebooted and rejoined the fleet.'
      message = `Restart completed for ${device.id}. Terminal rejoined the fleet with a fresh uptime counter.`
    }
  }

  const auditRef = nextDeviceAuditRef(atUtc)
  const entry: DeviceAuditEntry = {
    id: `dev-evt-${deviceAuditSequence}`,
    action: input.kind,
    detail: `${detail} Reason: ${reason}`,
    actor: input.actor,
    atUtc,
  }

  next.auditRef = auditRef
  next.auditTrail = [entry, ...device.auditTrail].slice(0, 6)

  return { device: next, queued, auditRef, message }
}

/* ------------------------------------------------------------------ */
/* Offline USB fallback import                                         */
/* ------------------------------------------------------------------ */

export type UsbRowFlag = 'ok' | 'duplicate' | 'outlier'

export interface UsbImportRow {
  id: string
  employeeCode: string
  employeeName: string
  punchType: PunchDirection
  /** Timestamp as written by the terminal RTC (uncorrected). */
  rawAtUtc: string
  /** Timestamp after applying the terminal's NTP offset. */
  correctedAtUtc: string
  flag: UsbRowFlag
  note: string | null
}

export interface UsbBundle {
  deviceId: string
  fileName: string
  sizeBytes: number
  checksum: string
  exportedAtUtc: string
  rows: UsbImportRow[]
  accepted: number
  duplicates: number
  rejected: number
}

function checksumFor(value: string): string {
  let first = 0x811c9dc5
  let second = 0x9e3779b9
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    first = Math.imul(first ^ code, 16_777_619) >>> 0
    second = Math.imul(second + code, 2_246_822_519) >>> 0
  }
  const third = Math.imul(first ^ 0x5bf03635, 16_777_619) >>> 0
  const fourth = Math.imul(second ^ 0x27d4eb2f, 2_246_822_519) >>> 0
  // Eight 32-bit words render as 64 hex chars, matching the SHA-256 label.
  return [
    first,
    second,
    first ^ second,
    (first + second) >>> 0,
    third,
    fourth,
    third ^ fourth,
    (third + fourth) >>> 0,
  ]
    .map((part) => part.toString(16).padStart(8, '0'))
    .join('')
}

/**
 * Builds the deterministic "file" a field engineer would carry back on USB.
 * Counts derive from the terminal's offline queue, so FG-03 previews 42 rows.
 */
export function buildUsbBundle(device: DeviceRecord): UsbBundle {
  const seedBase = device.id
    .split('')
    .reduce((acc, char) => acc + char.charCodeAt(0) * 31, 7)
  const count =
    device.queuedPunches > 0 ? device.queuedPunches : 24 + (seedBase % 17)
  const exportedAtUtc = device.lastHeartbeatAtUtc
  const rawBase = Date.parse(exportedAtUtc)

  const rows: UsbImportRow[] = Array.from({ length: count }, (_, index) => {
    const employee =
      ATTENDANCE_EMPLOYEES[(seedBase + index * 3) % ATTENDANCE_EMPLOYEES.length]
    const rawMs = rawBase - (count - index) * 41 * 60_000
    const flag: UsbRowFlag =
      index > 0 && index % 11 === 5
        ? 'duplicate'
        : index === 7
          ? 'outlier'
          : 'ok'

    return {
      id: `${device.id}-usb-${pad(index + 1, 3)}`,
      employeeCode: employee.code,
      employeeName: employee.name,
      punchType: index % 2 === 0 ? 'IN' : 'OUT',
      rawAtUtc: new Date(rawMs).toISOString(),
      correctedAtUtc: new Date(rawMs - device.ntpOffsetMs).toISOString(),
      flag,
      note:
        flag === 'duplicate'
          ? 'Device event id already present in the edge-synced ledger.'
          : flag === 'outlier'
            ? 'Timestamp falls outside the shift window after drift correction.'
            : null,
    }
  })

  const accepted = rows.filter((row) => row.flag === 'ok').length
  const duplicates = rows.filter((row) => row.flag === 'duplicate').length
  const rejected = rows.filter((row) => row.flag === 'outlier').length

  return {
    deviceId: device.id,
    fileName: `${device.id}_OFFLINE_${compactDate(exportedAtUtc)}.csv`,
    sizeBytes: 1180 + count * 64,
    checksum: checksumFor(`${device.id}:${exportedAtUtc}:${count}`),
    exportedAtUtc,
    rows,
    accepted,
    duplicates,
    rejected,
  }
}

export interface UsbImportInput {
  reason: string
  actor: string
  atUtc?: string
}

export interface UsbImportResult {
  device: DeviceRecord
  accepted: number
  duplicates: number
  rejected: number
  auditRef: string
  message: string
}

/** Ingests the reviewed bundle and prepends an immutable audit entry. */
export function ingestUsbBundle(
  device: DeviceRecord,
  bundle: UsbBundle,
  input: UsbImportInput,
): UsbImportResult {
  const atUtc = input.atUtc ?? new Date().toISOString()
  const reason = input.reason.trim()
  const auditRef = nextDeviceAuditRef(atUtc)

  const next: DeviceRecord = {
    ...device,
    templates: { ...device.templates },
    storage: {
      ...device.storage,
      attendanceLogs: Math.min(
        device.storage.attendanceLogs + bundle.accepted,
        DEVICE_ATTENDANCE_CAPACITY,
      ),
    },
    queuedPunches: Math.max(0, device.queuedPunches - bundle.rows.length),
    lastUsbImportAtUtc: atUtc,
    lastSyncAtUtc: atUtc,
    pendingCommands: device.pendingCommands,
    auditRef,
    auditTrail: [
      {
        id: `dev-evt-${deviceAuditSequence}`,
        action: 'usb_import' as const,
        detail: `${bundle.accepted} punches imported from ${bundle.fileName} (${bundle.duplicates} duplicates skipped, ${bundle.rejected} rejected). Reason: ${reason}`,
        actor: input.actor,
        atUtc,
      },
      ...device.auditTrail,
    ].slice(0, 6),
  }

  return {
    device: next,
    accepted: bundle.accepted,
    duplicates: bundle.duplicates,
    rejected: bundle.rejected,
    auditRef,
    message: `${bundle.accepted} punches ingested from ${bundle.fileName}. ${bundle.duplicates} duplicates skipped, ${bundle.rejected} rejected.`,
  }
}
