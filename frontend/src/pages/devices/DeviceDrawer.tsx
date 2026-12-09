import {
  AlertTriangle,
  Clock3,
  Fingerprint,
  History,
  Power,
  ScanFace,
  ShieldCheck,
  Upload,
  Usb,
  X,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

import {
  DEVICE_ATTENDANCE_CAPACITY,
  DEVICE_ATTENDANCE_CAPACITY_LABEL,
  DEVICE_AUDIT_CAPACITY,
  DEVICE_AUDIT_CAPACITY_LABEL,
  DEVICE_TEMPLATE_CAPACITY,
  DEVICE_TEMPLATE_CAPACITY_LABEL,
  NTP_TOLERANCE_MS,
  deviceClockState,
  formatAge,
  formatClock,
  formatDateLabel,
  formatOffsetMs,
  formatUptime,
  heartbeatAgeMinutes,
  isFirmwareCurrent,
  rawClockUtc,
} from '@/api'
import type { DeviceCommandKind, DeviceRecord } from '@/api'

import {
  dangerButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './deviceStyles'
import {
  AUDIT_LABEL,
  CLOCK_STATE_META,
  DEVICE_STATUS_META,
} from './deviceMeta'

function DetailRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <dt className="shrink-0 text-[10px] text-slate-400">{label}</dt>
      <dd className="min-w-0 text-right text-[10.5px] text-slate-700">
        {children}
      </dd>
    </div>
  )
}

interface CapacityBarProps {
  label: string
  used: number
  capacity: number
  capacityLabel: string
  hint: string
  muted?: boolean
}

function CapacityBar({
  label,
  used,
  capacity,
  capacityLabel,
  hint,
  muted = false,
}: CapacityBarProps) {
  const percent =
    capacity === 0 ? 0 : Math.min(100, Math.round((used / capacity) * 100))
  const tone =
    percent >= 85 ? 'bg-rose-400' : percent >= 60 ? 'bg-amber-400' : 'bg-sky-500'

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10.5px] font-medium text-slate-600">{label}</span>
        <span className="font-mono text-[9.5px] tabular-nums text-slate-500">
          {muted ? '—' : used.toLocaleString('en-IN')}{' '}
          <span className="font-sans text-[8.5px] text-slate-400">
            / {capacityLabel}
          </span>
        </span>
      </div>
      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-100">
        {!muted && (
          <div
            className={`h-full rounded-full ${tone}`}
            style={{ width: `${Math.max(percent, 1)}%` }}
          />
        )}
      </div>
      <p className="mt-1 text-[8.5px] text-slate-400">{hint}</p>
    </div>
  )
}

interface DeviceDrawerProps {
  device: DeviceRecord | null
  canManage: boolean
  onClose: () => void
  onCommand: (kind: DeviceCommandKind) => void
  onUsbImport: (device: DeviceRecord) => void
}

export function DeviceDrawer({
  device,
  canManage,
  onClose,
  onCommand,
  onUsbImport,
}: DeviceDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!device) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(timer)
    }
  }, [device, onClose])

  if (!device) return null

  const status = DEVICE_STATUS_META[device.status]
  const clockState = deviceClockState(device)
  const clockMeta = CLOCK_STATE_META[clockState]
  const ModeIcon = device.mode === 'face' ? ScanFace : Fingerprint
  const age = heartbeatAgeMinutes(device)
  const firmwareCurrent = isFirmwareCurrent(device)
  const rawClock = rawClockUtc(device)

  const faceProvisioned = device.mode === 'face'
  const fingerprintProvisioned = device.mode === 'fingerprint'

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="device-detail-title"
        className="drawer-panel absolute inset-y-0 right-0 flex w-full max-w-[560px] flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ring-inset ${
                device.status === 'offline'
                  ? 'bg-slate-100 text-slate-500 ring-slate-200'
                  : device.status === 'degraded'
                    ? 'bg-amber-50 text-amber-600 ring-amber-100'
                    : 'bg-brand-50 text-brand-700 ring-brand-100'
              }`}
            >
              <ModeIcon className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="device-detail-title"
                className="text-[15px] font-semibold text-slate-900"
              >
                {device.name}
              </h2>
              <p className="font-mono text-[10px] text-slate-500">
                {device.id} · {device.location}
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close terminal detail"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${status.chip}`}
            >
              <span className={`h-1 w-1 rounded-full ${status.dot}`} />
              {status.label}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
              {device.mode === 'face' ? 'Face terminal' : 'Fingerprint terminal'}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] text-slate-600 ring-1 ring-inset ring-slate-200">
              {device.model}
            </span>
            {!firmwareCurrent && (
              <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                Firmware update pending
              </span>
            )}
            <span className="ml-auto text-[9px] text-slate-400">
              Heartbeat {formatAge(age)}
            </span>
          </div>

          <section className="mt-3">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              Connectivity &amp; hardware
            </h3>
            <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5">
              <dl className="grid gap-x-5 sm:grid-cols-2">
                <DetailRow label="IP address">
                  <span className="font-mono">{device.ipAddress}</span>
                </DetailRow>
                <DetailRow label="MAC">
                  <span className="font-mono text-[9.5px]">
                    {device.macAddress}
                  </span>
                </DetailRow>
                <DetailRow label="Model">{device.model}</DetailRow>
                <DetailRow label="Serial">
                  <span className="font-mono text-[9.5px]">{device.serial}</span>
                </DetailRow>
                <DetailRow label="Firmware">
                  <span className="font-mono">{device.firmwareVersion}</span>
                </DetailRow>
                <DetailRow label="Edge agent">
                  <span className="font-mono">{device.appVersion}</span>
                </DetailRow>
                <DetailRow label="Uptime">
                  {formatUptime(device.uptimeSeconds)}
                </DetailRow>
                <DetailRow label="Last heartbeat">
                  {formatClock(device.lastHeartbeatAtUtc)} IST ·{' '}
                  {formatDateLabel(device.lastHeartbeatAtUtc)}
                </DetailRow>
              </dl>
            </div>
          </section>

          <section className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                Clock synchronisation
              </h3>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium ring-1 ring-inset ${clockMeta.chip}`}
              >
                {clockMeta.label}
              </span>
            </div>

            {clockState === 'drifting' && (
              <p className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] leading-relaxed text-amber-800">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>
                  Terminal clock is {formatOffsetMs(device.ntpOffsetMs)} off the
                  NTP reference (tolerance ±{NTP_TOLERANCE_MS} ms). Punches are
                  normalised on ingest; run an NTP sync to correct the RTC.
                </span>
              </p>
            )}

            {clockState === 'stale' && (
              <p className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[10px] leading-relaxed text-rose-700">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>
                  Terminal is offline — the clock reading is from the last
                  heartbeat {formatAge(age)}. Sync and restart commands will
                  queue until reconnection.
                </span>
              </p>
            )}

            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  Terminal RTC (raw)
                </p>
                <p className="mt-0.5 font-mono text-[15px] tabular-nums text-slate-800">
                  {formatClock(rawClock)}
                </p>
                <p className="text-[8.5px] text-slate-400">
                  {formatDateLabel(rawClock)} · before normalisation
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  NTP reference
                </p>
                <p className="mt-0.5 font-mono text-[15px] tabular-nums text-slate-800">
                  {formatClock(device.lastHeartbeatAtUtc)}
                </p>
                <p className="text-[8.5px] text-slate-400">
                  {formatDateLabel(device.lastHeartbeatAtUtc)} · server time
                </p>
              </div>
            </div>

            <div className="mt-2 rounded-lg border border-slate-200 px-3 py-1.5">
              <dl className="grid gap-x-5 sm:grid-cols-2">
                <DetailRow label="Offset">
                  <span className="font-mono">
                    {formatOffsetMs(device.ntpOffsetMs)}
                  </span>
                </DetailRow>
                <DetailRow label="Tolerance">
                  ±{NTP_TOLERANCE_MS} ms
                </DetailRow>
                <DetailRow label="RTC drift">
                  <span className="font-mono">{device.rtcDriftPpm} ppm</span>
                </DetailRow>
                <DetailRow label="NTP server">
                  <span className="font-mono">{device.ntpServer}</span>
                </DetailRow>
                <DetailRow label="Last NTP sync">
                  {formatClock(device.lastNtpSyncAtUtc)} ·{' '}
                  {formatDateLabel(device.lastNtpSyncAtUtc)}
                </DetailRow>
                <DetailRow label="Last template push">
                  {formatClock(device.lastTemplatePushAtUtc)} ·{' '}
                  {formatDateLabel(device.lastTemplatePushAtUtc)}
                </DetailRow>
              </dl>
            </div>
          </section>

          <section className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                Capacity &amp; storage
              </h3>
              <span className="text-[9px] text-slate-400">
                {DEVICE_TEMPLATE_CAPACITY_LABEL} templates ·{' '}
                {DEVICE_ATTENDANCE_CAPACITY_LABEL} logs
              </span>
            </div>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              <CapacityBar
                label="Face templates"
                used={device.templates.face}
                capacity={DEVICE_TEMPLATE_CAPACITY}
                capacityLabel={DEVICE_TEMPLATE_CAPACITY_LABEL}
                hint="Bid capacity per terminal"
                muted={!faceProvisioned}
              />
              <CapacityBar
                label="Fingerprint templates"
                used={device.templates.fingerprint}
                capacity={DEVICE_TEMPLATE_CAPACITY}
                capacityLabel={DEVICE_TEMPLATE_CAPACITY_LABEL}
                hint="Bid capacity per terminal"
                muted={!fingerprintProvisioned}
              />
              <CapacityBar
                label="Attendance log buffer"
                used={device.storage.attendanceLogs}
                capacity={DEVICE_ATTENDANCE_CAPACITY}
                capacityLabel={DEVICE_ATTENDANCE_CAPACITY_LABEL}
                hint="On-device attendance records"
              />
              <CapacityBar
                label="Audit log buffer"
                used={device.storage.auditLogs}
                capacity={DEVICE_AUDIT_CAPACITY}
                capacityLabel={DEVICE_AUDIT_CAPACITY_LABEL}
                hint="Local command audit records"
              />
            </div>
            {(!faceProvisioned || !fingerprintProvisioned) && (
              <p className="mt-1 text-[9px] text-slate-400">
                This terminal is single-modality; the unused template store is
                not provisioned.
              </p>
            )}
          </section>

          {(device.queuedPunches > 0 || device.pendingCommands > 0) && (
            <section className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
              <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-rose-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                Offline buffer
              </p>
              <dl className="mt-1 grid grid-cols-2 gap-2 text-[10px] text-rose-700">
                <div>
                  <dt className="text-[8.5px] uppercase tracking-wide text-rose-500">
                    Punches queued
                  </dt>
                  <dd className="font-mono text-[12px] font-semibold tabular-nums">
                    {device.queuedPunches.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div>
                  <dt className="text-[8.5px] uppercase tracking-wide text-rose-500">
                    Commands queued
                  </dt>
                  <dd className="font-mono text-[12px] font-semibold tabular-nums">
                    {device.pendingCommands.toLocaleString('en-IN')}
                  </dd>
                </div>
              </dl>
              <p className="mt-1 text-[9px] leading-relaxed text-rose-600">
                Export the on-device ledger from the terminal service menu and
                ingest it here via USB fallback.
              </p>
            </section>
          )}

          <section className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                Audit trail
              </h3>
              <span className="font-mono text-[9px] text-slate-400">
                {device.auditRef}
              </span>
            </div>
            <div className="mt-1.5 space-y-1">
              {device.auditTrail.slice(0, 4).map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg border border-slate-200 px-3 py-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-700">
                      <History className="h-3 w-3 text-slate-400" />
                      {AUDIT_LABEL[entry.action]}
                    </span>
                    <span className="shrink-0 text-[8.5px] text-slate-400">
                      {formatClock(entry.atUtc)} IST ·{' '}
                      {formatDateLabel(entry.atUtc)}
                    </span>
                  </div>
                  <p
                    className="mt-0.5 line-clamp-2 text-[9.5px] leading-relaxed text-slate-500"
                    title={entry.detail}
                  >
                    {entry.detail}
                  </p>
                  <p className="text-[8.5px] text-slate-400">{entry.actor}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <footer className="shrink-0 border-t border-slate-200 px-5 py-3">
          {canManage ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onCommand('ntp_sync')}
                  className={primaryButtonClass}
                >
                  <Clock3 className="h-3.5 w-3.5" />
                  Sync NTP clock
                </button>
                <button
                  type="button"
                  onClick={() => onCommand('template_push')}
                  className={secondaryButtonClass}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Push templates
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onCommand('restart')}
                  className={dangerButtonClass}
                >
                  <Power className="h-3.5 w-3.5" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => onUsbImport(device)}
                  className={secondaryButtonClass}
                >
                  <Usb className="h-3.5 w-3.5" />
                  USB fallback
                </button>
              </div>
              <p className="mt-2 text-[8.5px] leading-relaxed text-slate-400">
                Fleet actions are written to the terminal audit trail. Offline
                terminals queue commands until the next heartbeat.
              </p>
            </>
          ) : (
            <div className="flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[10.5px] leading-relaxed text-slate-500">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>
                Read-only · Super Admin or Device Operator access is required
                for clock sync, template push, restart and USB fallback import.
              </span>
            </div>
          )}
        </footer>
      </aside>
    </div>,
    document.body,
  )
}
