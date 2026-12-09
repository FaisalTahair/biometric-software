/**
 * Dashboard mock API — Module 1 only.
 *
 * Shapes mirror the future FastAPI payloads (GET /api/v1/dashboard/*), so the UI can
 * swap these helpers for real fetch calls without touching components.
 * All timestamps are stored as UTC ISO strings; display conversion happens at the edge.
 */

export type BiometricMode = 'face' | 'fingerprint'
export type PunchDirection = 'IN' | 'OUT'
export type ShiftCode = 'A' | 'B' | 'C'
export type VerificationStatus = 'verified' | 'manual_override' | 'failed' | 'pending'
export type TerminalStatus = 'online' | 'offline'
export type AlertSeverity = 'critical' | 'warning' | 'info'
export type AlertKind = 'device_offline' | 'ntp_drift' | 'unmapped_punch' | 'update'

export const DISPLAY_TIME_ZONE = 'Asia/Kolkata'
export const DISPLAY_TIME_ZONE_LABEL = 'Asia/Kolkata (IST · UTC+05:30)'

export const SHIFT_WINDOWS: Record<ShiftCode, string> = {
  A: '06:00–14:00',
  B: '14:00–22:00',
  C: '22:00–06:00',
}

export interface Terminal {
  id: string
  name: string
  location: string
  mode: BiometricMode
  status: TerminalStatus
  lastHeartbeatAtUtc: string
  /** Milliseconds the terminal clock leads (+) or trails (–) the server NTP reference. */
  ntpOffsetMs: number
}

export interface PunchVerification {
  status: VerificationStatus
  /** Biometric match score, 0–100. Null while the edge unit is still verifying. */
  score: number | null
  method: '1:1' | '1:N' | 'none'
  note?: string
}

export interface Punch {
  id: string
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
  /** NTP-normalised punch instant (authoritative for reporting). */
  occurredAtUtc: string
  /** Raw stamp reported by the terminal before normalisation. */
  ntpTimeUtc: string
  receivedAtUtc: string
  clockOffsetMs: number
  timeZone: string
  verification: PunchVerification
  photoRef: string | null
  auditRef: string
  receivedVia: 'edge_sync' | 'live_stream'
}

export interface DashboardKpi {
  headcount: number
  present: number
  lateArrivals: number
  lateDelta: number
  absentees: number
  onLeave: number
  enrolledCapacity: number
  onlineTerminals: number
  totalTerminals: number
  fleetHealthPct: number
  attendancePct: number
  asOfUtc: string
}

export type AlertAction =
  | { kind: 'punch'; punchId: string; label: string }
  | { kind: 'route'; to: string; label: string }

export interface DashboardAlert {
  id: string
  severity: AlertSeverity
  kind: AlertKind
  code: string
  title: string
  description: string
  raisedAtUtc: string
  terminalId?: string
  action: AlertAction
}

export interface DashboardSnapshot {
  kpi: DashboardKpi
  alerts: DashboardAlert[]
  punches: Punch[]
  terminals: Terminal[]
  asOfUtc: string
}

/* ------------------------------------------------------------------ */
/* Terminals                                                           */
/* ------------------------------------------------------------------ */

export const TERMINALS: readonly Terminal[] = [
  {
    id: 'FG-01',
    name: 'Main Gate Face',
    location: 'Gate 1 · HQ Campus',
    mode: 'face',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:41Z',
    ntpOffsetMs: 6,
  },
  {
    id: 'FG-02',
    name: 'Reception Face',
    location: 'Block A · Lobby',
    mode: 'face',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:38Z',
    ntpOffsetMs: -4,
  },
  {
    id: 'FG-03',
    name: 'HR Block Face',
    location: 'Block C · HR',
    mode: 'face',
    status: 'offline',
    lastHeartbeatAtUtc: '2026-12-07T09:17:12Z',
    ntpOffsetMs: 11,
  },
  {
    id: 'FG-04',
    name: 'Exit Gate Face',
    location: 'Gate 1 · Exit',
    mode: 'face',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:33Z',
    ntpOffsetMs: 3,
  },
  {
    id: 'FG-05',
    name: 'Visitor Gate Face',
    location: 'Gate 2 · Visitors',
    mode: 'face',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:29Z',
    ntpOffsetMs: 8,
  },
  {
    id: 'FG-06',
    name: 'Cafeteria Face',
    location: 'Block B · Cafeteria',
    mode: 'face',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:31Z',
    ntpOffsetMs: 5,
  },
  {
    id: 'FP-01',
    name: 'Line A Fingerprint',
    location: 'Production · Line A',
    mode: 'fingerprint',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:44Z',
    ntpOffsetMs: 9,
  },
  {
    id: 'FP-02',
    name: 'Line B Fingerprint',
    location: 'Production · Line B',
    mode: 'fingerprint',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:36Z',
    ntpOffsetMs: 2140,
  },
  {
    id: 'FP-03',
    name: 'Stores Fingerprint',
    location: 'Stores · Gate 2',
    mode: 'fingerprint',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:40Z',
    ntpOffsetMs: -18,
  },
  {
    id: 'FP-04',
    name: 'Workshop Fingerprint',
    location: 'Workshop · Bay 3',
    mode: 'fingerprint',
    status: 'offline',
    lastHeartbeatAtUtc: '2026-12-07T08:53:18Z',
    ntpOffsetMs: 4,
  },
  {
    id: 'FP-05',
    name: 'QA Lab Fingerprint',
    location: 'Block D · QA Lab',
    mode: 'fingerprint',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:27Z',
    ntpOffsetMs: 2,
  },
  {
    id: 'FP-06',
    name: 'Security Desk Fingerprint',
    location: 'Gate 1 · Security',
    mode: 'fingerprint',
    status: 'online',
    lastHeartbeatAtUtc: '2026-12-07T09:35:35Z',
    ntpOffsetMs: 7,
  },
]

/* ------------------------------------------------------------------ */
/* KPI + alerts                                                        */
/* ------------------------------------------------------------------ */

export const DASHBOARD_KPI: DashboardKpi = {
  headcount: 1412,
  present: 1284,
  lateArrivals: 37,
  lateDelta: 6,
  absentees: 128,
  onLeave: 42,
  enrolledCapacity: 1500,
  onlineTerminals: 10,
  totalTerminals: 12,
  fleetHealthPct: 83,
  attendancePct: 90.9,
  asOfUtc: '2026-12-07T09:36:00Z',
}

export const ACTIVE_ALERTS: readonly DashboardAlert[] = [
  {
    id: 'alt-001',
    severity: 'critical',
    kind: 'device_offline',
    code: 'DEV-FG03',
    title: 'Terminal FG-03 offline',
    description:
      'HR Block Face has not sent a heartbeat for 18 min. Up to 42 punches may be queued on-device.',
    raisedAtUtc: '2026-12-07T09:35:10Z',
    terminalId: 'FG-03',
    action: { kind: 'route', to: '/devices?terminal=FG-03', label: 'Open device' },
  },
  {
    id: 'alt-002',
    severity: 'critical',
    kind: 'unmapped_punch',
    code: 'PUNCH-8842',
    title: 'Unmapped punch TPL-8842',
    description:
      'Fingerprint template matched no active employee on FP-03. Punch held for manual review.',
    raisedAtUtc: '2026-12-07T09:14:20Z',
    terminalId: 'FP-03',
    action: { kind: 'punch', punchId: 'p-0004', label: 'Review punch' },
  },
  {
    id: 'alt-003',
    severity: 'warning',
    kind: 'ntp_drift',
    code: 'NTP-FP02',
    title: 'NTP drift on FP-02',
    description:
      'Terminal clock is 2.14 s ahead of the server. Punches are stored normalised to server NTP.',
    raisedAtUtc: '2026-12-07T08:41:03Z',
    terminalId: 'FP-02',
    action: { kind: 'route', to: '/devices?terminal=FP-02', label: 'Inspect sync' },
  },
  {
    id: 'alt-004',
    severity: 'info',
    kind: 'update',
    code: 'UPD-4.2.1',
    title: 'Update package staged',
    description:
      'Firmware 4.2.1 is ready for 6 fingerprint terminals. Rollout window tonight at 22:30 IST.',
    raisedAtUtc: '2026-12-07T07:10:44Z',
    action: { kind: 'route', to: '/admin?tab=updates', label: 'Open updates' },
  },
]

/* ------------------------------------------------------------------ */
/* Punch feed                                                          */
/* ------------------------------------------------------------------ */

export const INITIAL_PUNCHES: readonly Punch[] = [
  {
    id: 'p-0001',
    deviceEventId: 'FP01-1207-000511',
    employeeId: 'emp-1388',
    employeeCode: 'EMP-1388',
    employeeName: 'Imran Qureshi',
    department: 'Maintenance',
    mode: 'fingerprint',
    terminalId: 'FP-01',
    terminalName: 'Line A Fingerprint',
    terminalLocation: 'Production · Line A',
    punchType: 'IN',
    shift: 'B',
    occurredAtUtc: '2026-12-07T09:33:41.482Z',
    ntpTimeUtc: '2026-12-07T09:33:41.491Z',
    receivedAtUtc: '2026-12-07T09:33:42.104Z',
    clockOffsetMs: 9,
    timeZone: DISPLAY_TIME_ZONE,
    verification: { status: 'verified', score: 98.9, method: '1:1' },
    photoRef: 'punch_photos/2026/12/07/FP-01/9c4e2a17.jpg',
    auditRef: 'AUD-2026-1207-0511',
    receivedVia: 'live_stream',
  },
  {
    id: 'p-0002',
    deviceEventId: 'FG01-1207-000487',
    employeeId: 'emp-1362',
    employeeCode: 'EMP-1362',
    employeeName: 'Ritu Agarwal',
    department: 'Production',
    mode: 'face',
    terminalId: 'FG-01',
    terminalName: 'Main Gate Face',
    terminalLocation: 'Gate 1 · HQ Campus',
    punchType: 'IN',
    shift: 'B',
    occurredAtUtc: '2026-12-07T09:28:07.913Z',
    ntpTimeUtc: '2026-12-07T09:28:07.919Z',
    receivedAtUtc: '2026-12-07T09:28:08.552Z',
    clockOffsetMs: 6,
    timeZone: DISPLAY_TIME_ZONE,
    verification: { status: 'verified', score: 99.4, method: '1:1' },
    photoRef: 'punch_photos/2026/12/07/FG-01/3ad9f012.jpg',
    auditRef: 'AUD-2026-1207-0487',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0003',
    deviceEventId: 'FP03-1207-000344',
    employeeId: 'emp-1355',
    employeeCode: 'EMP-1355',
    employeeName: 'Sandeep Yadav',
    department: 'Stores',
    mode: 'fingerprint',
    terminalId: 'FP-03',
    terminalName: 'Stores Fingerprint',
    terminalLocation: 'Stores · Gate 2',
    punchType: 'OUT',
    shift: 'B',
    occurredAtUtc: '2026-12-07T09:21:33.077Z',
    ntpTimeUtc: '2026-12-07T09:21:33.059Z',
    receivedAtUtc: '2026-12-07T09:21:33.401Z',
    clockOffsetMs: -18,
    timeZone: DISPLAY_TIME_ZONE,
    verification: { status: 'verified', score: 98.1, method: '1:1' },
    photoRef: 'punch_photos/2026/12/07/FP-03/77be1c90.jpg',
    auditRef: 'AUD-2026-1207-0344',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0004',
    deviceEventId: 'FP03-1207-000340',
    employeeId: null,
    employeeCode: 'TPL-8842',
    employeeName: 'Unmapped template',
    department: '—',
    mode: 'fingerprint',
    terminalId: 'FP-03',
    terminalName: 'Stores Fingerprint',
    terminalLocation: 'Stores · Gate 2',
    punchType: 'IN',
    shift: 'B',
    occurredAtUtc: '2026-12-07T09:14:09.266Z',
    ntpTimeUtc: '2026-12-07T09:14:09.248Z',
    receivedAtUtc: '2026-12-07T09:14:09.731Z',
    clockOffsetMs: -18,
    timeZone: DISPLAY_TIME_ZONE,
    verification: {
      status: 'failed',
      score: null,
      method: '1:N',
      note: 'Template TPL-8842 is not mapped to an active employee.',
    },
    photoRef: 'punch_photos/2026/12/07/FP-03/8842-raw.bmp',
    auditRef: 'AUD-2026-1207-0340',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0005',
    deviceEventId: 'FG02-1207-000298',
    employeeId: 'emp-1330',
    employeeCode: 'EMP-1330',
    employeeName: 'Meera Krishnan',
    department: 'Quality Assurance',
    mode: 'face',
    terminalId: 'FG-02',
    terminalName: 'Reception Face',
    terminalLocation: 'Block A · Lobby',
    punchType: 'IN',
    shift: 'B',
    occurredAtUtc: '2026-12-07T09:08:44.602Z',
    ntpTimeUtc: '2026-12-07T09:08:44.598Z',
    receivedAtUtc: '2026-12-07T09:08:45.118Z',
    clockOffsetMs: -4,
    timeZone: DISPLAY_TIME_ZONE,
    verification: {
      status: 'failed',
      score: 41.2,
      method: '1:1',
      note: 'Liveness check failed. Retry required at the terminal.',
    },
    photoRef: 'punch_photos/2026/12/07/FG-02/b41f7c25.jpg',
    auditRef: 'AUD-2026-1207-0298',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0006',
    deviceEventId: 'FP02-1207-000276',
    employeeId: 'emp-1301',
    employeeCode: 'EMP-1301',
    employeeName: 'Arjun Pillai',
    department: 'Production',
    mode: 'fingerprint',
    terminalId: 'FP-02',
    terminalName: 'Line B Fingerprint',
    terminalLocation: 'Production · Line B',
    punchType: 'IN',
    shift: 'B',
    occurredAtUtc: '2026-12-07T09:01:52.140Z',
    ntpTimeUtc: '2026-12-07T09:01:54.280Z',
    receivedAtUtc: '2026-12-07T09:01:52.611Z',
    clockOffsetMs: 2140,
    timeZone: DISPLAY_TIME_ZONE,
    verification: { status: 'verified', score: 97.6, method: '1:1' },
    photoRef: 'punch_photos/2026/12/07/FP-02/5e207ab3.jpg',
    auditRef: 'AUD-2026-1207-0276',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0007',
    deviceEventId: 'FG04-1207-000254',
    employeeId: 'emp-1277',
    employeeCode: 'EMP-1277',
    employeeName: 'Neha Verma',
    department: 'Production',
    mode: 'face',
    terminalId: 'FG-04',
    terminalName: 'Exit Gate Face',
    terminalLocation: 'Gate 1 · Exit',
    punchType: 'OUT',
    shift: 'A',
    occurredAtUtc: '2026-12-07T08:52:10.845Z',
    ntpTimeUtc: '2026-12-07T08:52:10.848Z',
    receivedAtUtc: '2026-12-07T08:52:11.302Z',
    clockOffsetMs: 3,
    timeZone: DISPLAY_TIME_ZONE,
    verification: { status: 'verified', score: 98.8, method: '1:1' },
    photoRef: 'punch_photos/2026/12/07/FG-04/c81d4f66.jpg',
    auditRef: 'AUD-2026-1207-0254',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0008',
    deviceEventId: 'FP06-1207-000231',
    employeeId: 'emp-1244',
    employeeCode: 'EMP-1244',
    employeeName: 'Vikram Rao',
    department: 'Security',
    mode: 'fingerprint',
    terminalId: 'FP-06',
    terminalName: 'Security Desk Fingerprint',
    terminalLocation: 'Gate 1 · Security',
    punchType: 'IN',
    shift: 'B',
    occurredAtUtc: '2026-12-07T08:42:27.019Z',
    ntpTimeUtc: '2026-12-07T08:42:27.026Z',
    receivedAtUtc: '2026-12-07T08:42:27.588Z',
    clockOffsetMs: 7,
    timeZone: DISPLAY_TIME_ZONE,
    verification: {
      status: 'pending',
      score: null,
      method: '1:1',
      note: 'Queued on edge unit; awaiting server acknowledgement.',
    },
    photoRef: null,
    auditRef: 'AUD-2026-1207-0231',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0009',
    deviceEventId: 'FG02-1207-000219',
    employeeId: 'emp-1219',
    employeeCode: 'EMP-1219',
    employeeName: 'Kavita Joshi',
    department: 'Human Resources',
    mode: 'face',
    terminalId: 'FG-02',
    terminalName: 'Reception Face',
    terminalLocation: 'Block A · Lobby',
    punchType: 'IN',
    shift: 'B',
    occurredAtUtc: '2026-12-07T08:36:58.377Z',
    ntpTimeUtc: '2026-12-07T08:36:58.373Z',
    receivedAtUtc: '2026-12-07T08:36:58.912Z',
    clockOffsetMs: -4,
    timeZone: DISPLAY_TIME_ZONE,
    verification: { status: 'verified', score: 99.0, method: '1:1' },
    photoRef: 'punch_photos/2026/12/07/FG-02/1a77c408.jpg',
    auditRef: 'AUD-2026-1207-0219',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0010',
    deviceEventId: 'FP01-1207-000207',
    employeeId: 'emp-1203',
    employeeCode: 'EMP-1203',
    employeeName: 'Farhan Sheikh',
    department: 'Maintenance',
    mode: 'fingerprint',
    terminalId: 'FP-01',
    terminalName: 'Line A Fingerprint',
    terminalLocation: 'Production · Line A',
    punchType: 'IN',
    shift: 'B',
    occurredAtUtc: '2026-12-07T08:35:39.744Z',
    ntpTimeUtc: '2026-12-07T08:35:39.753Z',
    receivedAtUtc: '2026-12-07T08:35:40.269Z',
    clockOffsetMs: 9,
    timeZone: DISPLAY_TIME_ZONE,
    verification: {
      status: 'manual_override',
      score: 96.2,
      method: '1:1',
      note: 'Approved by OP-2015 after sensor smudge retry.',
    },
    photoRef: 'punch_photos/2026/12/07/FP-01/d02b9e51.jpg',
    auditRef: 'AUD-2026-1207-0207',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0011',
    deviceEventId: 'FP05-1207-000118',
    employeeId: 'emp-1120',
    employeeCode: 'EMP-1120',
    employeeName: 'Ananya Deshmukh',
    department: 'Quality Assurance',
    mode: 'fingerprint',
    terminalId: 'FP-05',
    terminalName: 'QA Lab Fingerprint',
    terminalLocation: 'Block D · QA Lab',
    punchType: 'IN',
    shift: 'A',
    occurredAtUtc: '2026-12-07T03:47:05.238Z',
    ntpTimeUtc: '2026-12-07T03:47:05.240Z',
    receivedAtUtc: '2026-12-07T03:47:05.771Z',
    clockOffsetMs: 2,
    timeZone: DISPLAY_TIME_ZONE,
    verification: { status: 'verified', score: 97.8, method: '1:1' },
    photoRef: 'punch_photos/2026/12/07/FP-05/6f31aa08.jpg',
    auditRef: 'AUD-2026-1207-0118',
    receivedVia: 'edge_sync',
  },
  {
    id: 'p-0012',
    deviceEventId: 'FG01-1207-000094',
    employeeId: 'emp-1042',
    employeeCode: 'EMP-1042',
    employeeName: 'Priya Nair',
    department: 'Production',
    mode: 'face',
    terminalId: 'FG-01',
    terminalName: 'Main Gate Face',
    terminalLocation: 'Gate 1 · HQ Campus',
    punchType: 'IN',
    shift: 'A',
    occurredAtUtc: '2026-12-07T03:28:12.905Z',
    ntpTimeUtc: '2026-12-07T03:28:12.911Z',
    receivedAtUtc: '2026-12-07T03:28:13.478Z',
    clockOffsetMs: 6,
    timeZone: DISPLAY_TIME_ZONE,
    verification: { status: 'verified', score: 99.1, method: '1:1' },
    photoRef: 'punch_photos/2026/12/07/FG-01/5b0ce7a4.jpg',
    auditRef: 'AUD-2026-1207-0094',
    receivedVia: 'edge_sync',
  },
]

const INCOMING_POOL: ReadonlyArray<{
  employeeId: string
  employeeCode: string
  employeeName: string
  department: string
  terminalId: string
  punchType: PunchDirection
  score: number
}> = [
  { employeeId: 'emp-1401', employeeCode: 'EMP-1401', employeeName: 'Deepak Chawla', department: 'Production', terminalId: 'FG-04', punchType: 'IN', score: 98.4 },
  { employeeId: 'emp-1407', employeeCode: 'EMP-1407', employeeName: 'Sneha Kulkarni', department: 'Quality Assurance', terminalId: 'FP-05', punchType: 'IN', score: 97.9 },
  { employeeId: 'emp-1412', employeeCode: 'EMP-1412', employeeName: 'Harish Patel', department: 'Stores', terminalId: 'FP-03', punchType: 'OUT', score: 98.7 },
  { employeeId: 'emp-1420', employeeCode: 'EMP-1420', employeeName: 'Aisha Khan', department: 'Human Resources', terminalId: 'FG-02', punchType: 'IN', score: 99.2 },
  { employeeId: 'emp-1425', employeeCode: 'EMP-1425', employeeName: 'Nikhil Jain', department: 'Maintenance', terminalId: 'FP-01', punchType: 'OUT', score: 96.8 },
  { employeeId: 'emp-1433', employeeCode: 'EMP-1433', employeeName: 'Divya Iyer', department: 'Production', terminalId: 'FG-01', punchType: 'IN', score: 99.0 },
  { employeeId: 'emp-1440', employeeCode: 'EMP-1440', employeeName: 'Rahul Bose', department: 'Security', terminalId: 'FP-06', punchType: 'OUT', score: 97.4 },
  { employeeId: 'emp-1448', employeeCode: 'EMP-1448', employeeName: 'Tanvi Shah', department: 'Production', terminalId: 'FP-02', punchType: 'IN', score: 96.5 },
]

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const delay = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshot> {
  await delay(260)
  return {
    kpi: { ...DASHBOARD_KPI },
    alerts: [...ACTIVE_ALERTS],
    punches: [...INITIAL_PUNCHES],
    terminals: [...TERMINALS],
    asOfUtc: DASHBOARD_KPI.asOfUtc,
  }
}

function shiftForIst(now: Date): ShiftCode {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: DISPLAY_TIME_ZONE,
      hour: '2-digit',
      hour12: false,
    }).format(now),
  )
  if (hour >= 6 && hour < 14) return 'A'
  if (hour >= 14 && hour < 22) return 'B'
  return 'C'
}

/** Simulates one new punch arriving over the edge websocket. */
export async function fetchIncomingPunch(sequence: number): Promise<Punch> {
  await delay(140)

  const template = INCOMING_POOL[(sequence - 1) % INCOMING_POOL.length]
  const terminal = TERMINALS.find((item) => item.id === template.terminalId) ?? TERMINALS[0]
  const now = new Date()
  const iso = now.toISOString()
  const offset = Math.max(-40, Math.min(40, terminal.ntpOffsetMs))
  const score = Math.min(99.7, template.score + ((sequence * 7) % 10) / 10)

  return {
    id: `p-live-${sequence}`,
    deviceEventId: `${terminal.id.replace('-', '')}-1207-${String(600 + sequence).padStart(6, '0')}`,
    employeeId: template.employeeId,
    employeeCode: template.employeeCode,
    employeeName: template.employeeName,
    department: template.department,
    mode: terminal.mode,
    terminalId: terminal.id,
    terminalName: terminal.name,
    terminalLocation: terminal.location,
    punchType: template.punchType,
    shift: shiftForIst(now),
    occurredAtUtc: iso,
    ntpTimeUtc: new Date(now.getTime() + offset).toISOString(),
    receivedAtUtc: new Date(now.getTime() + 420).toISOString(),
    clockOffsetMs: offset,
    timeZone: DISPLAY_TIME_ZONE,
    verification: { status: 'verified', score, method: '1:1' },
    photoRef: `punch_photos/2026/12/07/${terminal.id}/live-${String(sequence).padStart(4, '0')}.jpg`,
    auditRef: `AUD-2026-1207-L${String(sequence).padStart(3, '0')}`,
    receivedVia: 'live_stream',
  }
}

export interface PunchFeedFilters {
  terminalId: string
  shift: ShiftCode | 'all'
  status: VerificationStatus | 'all'
  query: string
}

export const DEFAULT_PUNCH_FILTERS: PunchFeedFilters = {
  terminalId: 'all',
  shift: 'all',
  status: 'all',
  query: '',
}

export function filterPunches(
  punches: readonly Punch[],
  filters: PunchFeedFilters,
): Punch[] {
  const query = filters.query.trim().toLowerCase()

  return punches.filter((punch) => {
    if (filters.terminalId !== 'all' && punch.terminalId !== filters.terminalId) {
      return false
    }
    if (filters.shift !== 'all' && punch.shift !== filters.shift) {
      return false
    }
    if (filters.status !== 'all' && punch.verification.status !== filters.status) {
      return false
    }
    if (!query) return true

    return [
      punch.employeeName,
      punch.employeeCode,
      punch.terminalName,
      punch.terminalId,
      punch.deviceEventId,
    ]
      .join(' ')
      .toLowerCase()
      .includes(query)
  })
}

export function findPunchById(
  punches: readonly Punch[],
  punchId: string,
): Punch | undefined {
  return punches.find((punch) => punch.id === punchId)
}

/* ------------------------------------------------------------------ */
/* Display formatters (IST, no external date library)                  */
/* ------------------------------------------------------------------ */

const clockFormatters = new Map<string, Intl.DateTimeFormat>()
const dateFormatters = new Map<string, Intl.DateTimeFormat>()
const offsetFormatters = new Map<string, Intl.DateTimeFormat>()

function getFormatter(
  cache: Map<string, Intl.DateTimeFormat>,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${timeZone}:${JSON.stringify(options)}`
  const cached = cache.get(key)
  if (cached) return cached
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone, ...options })
  cache.set(key, formatter)
  return formatter
}

export function formatClock(
  iso: string,
  timeZone: string = DISPLAY_TIME_ZONE,
): string {
  return getFormatter(clockFormatters, timeZone, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

export function formatDateLabel(
  iso: string,
  timeZone: string = DISPLAY_TIME_ZONE,
): string {
  return getFormatter(dateFormatters, timeZone, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso))
}

export function formatUtcOffset(
  iso: string,
  timeZone: string = DISPLAY_TIME_ZONE,
): string {
  const parts = getFormatter(offsetFormatters, timeZone, {
    timeZoneName: 'longOffset',
  }).formatToParts(new Date(iso))
  const name = parts.find((part) => part.type === 'timeZoneName')?.value ?? 'GMT'
  return name.replace('GMT', 'UTC')
}

export function formatDashboardDate(
  now: Date = new Date(),
  timeZone: string = DISPLAY_TIME_ZONE,
): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(now)
}
