import {
  AlertTriangle,
  Clock3,
  Power,
  Send,
  Upload,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import {
  NTP_TOLERANCE_MS,
  deviceTemplateCount,
  formatClock,
  formatOffsetMs,
  formatUptime,
  pendingTemplateDelta,
} from '@/api'
import type { DeviceCommandKind, DeviceRecord } from '@/api'

import {
  dangerSolidButtonClass,
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './deviceStyles'
import { COMMAND_META } from './deviceMeta'

const MIN_REASON = 10

const COMMAND_ICON = {
  ntp_sync: Clock3,
  template_push: Upload,
  restart: Power,
} satisfies Record<DeviceCommandKind, typeof Clock3>

interface DeviceCommandModalProps {
  device: DeviceRecord
  kind: DeviceCommandKind
  onClose: () => void
  onConfirm: (reason: string) => void
}

export function DeviceCommandModal({
  device,
  kind,
  onClose,
  onConfirm,
}: DeviceCommandModalProps) {
  const meta = COMMAND_META[kind]
  const Icon = COMMAND_ICON[kind]
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => reasonRef.current?.focus(), 40)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(timer)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  const reachable = device.status !== 'offline'
  const delta = pendingTemplateDelta(device)
  const canSubmit = reason.trim().length >= MIN_REASON

  const details: Array<{ label: string; value: string }> =
    kind === 'ntp_sync'
      ? [
          { label: 'Current offset', value: formatOffsetMs(device.ntpOffsetMs) },
          { label: 'Tolerance', value: `±${NTP_TOLERANCE_MS} ms` },
          {
            label: 'Last NTP sync',
            value: `${formatClock(device.lastNtpSyncAtUtc)} IST`,
          },
        ]
      : kind === 'template_push'
        ? [
            {
              label: 'On-device now',
              value: deviceTemplateCount(device).toLocaleString('en-IN'),
            },
            {
              label: 'Roster baseline',
              value: device.templateTargets[device.mode].toLocaleString('en-IN'),
            },
            {
              label: 'Pending',
              value:
                delta > 0 ? `${delta.toLocaleString('en-IN')} templates` : 'None',
            },
          ]
        : [
            { label: 'Uptime', value: formatUptime(device.uptimeSeconds) },
            {
              label: 'Offline queue',
              value: `${device.queuedPunches.toLocaleString('en-IN')} punches`,
            },
            {
              label: 'Last restart',
              value: device.lastRestartAtUtc
                ? `${formatClock(device.lastRestartAtUtc)} IST`
                : 'Never',
            },
          ]

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (reason.trim().length < MIN_REASON) {
      setError(`Add an audit reason of at least ${MIN_REASON} characters.`)
      return
    }
    onConfirm(reason.trim())
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[8vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="device-command-title"
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ring-inset ${
                meta.danger
                  ? 'bg-rose-50 text-rose-600 ring-rose-100'
                  : 'bg-brand-50 text-brand-700 ring-brand-100'
              }`}
            >
              <Icon className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="device-command-title"
                className="text-[15px] font-semibold text-slate-900"
              >
                {meta.title}
              </h2>
              <p className="font-mono text-[10px] text-slate-500">
                {device.id} · {device.name} · {device.zone}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${meta.title} dialog`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form className="px-5 py-3.5" onSubmit={handleSubmit} noValidate>
          <p className="text-[11.5px] leading-relaxed text-slate-600">
            {meta.description}
          </p>

          <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2">
            {details.map((row) => (
              <div key={row.label} className="min-w-0">
                <p className={fieldLabelClass}>{row.label}</p>
                <p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-slate-700">
                  {row.value}
                </p>
              </div>
            ))}
          </div>

          {!reachable && (
            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Terminal is offline. The command is queued and runs on the next
                heartbeat; the audit trail records who queued it and why.
              </span>
            </div>
          )}

          {kind === 'restart' && reachable && (
            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[10.5px] leading-relaxed text-rose-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Attendance capture pauses for about 40 seconds. Punches already
                buffered on the terminal are preserved.
              </span>
            </div>
          )}

          <div className="mt-3">
            <label
              htmlFor="device-command-reason"
              className="flex items-center justify-between text-[11px] font-medium text-slate-700"
            >
              <span>Audit reason</span>
              <span className="text-[9.5px] font-normal text-slate-400">
                {reason.trim().length}/{MIN_REASON} min
              </span>
            </label>
            <textarea
              id="device-command-reason"
              ref={reasonRef}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value)
                setError(null)
              }}
              rows={2}
              placeholder={
                kind === 'restart'
                  ? 'e.g. Terminal unresponsive after power fluctuation; on-site operator confirmed reboot window.'
                  : kind === 'template_push'
                    ? 'e.g. Nightly roster sync missed; push baseline before shift A starts.'
                    : 'e.g. Clock drifted after RTC battery service; resync before shift B.'
              }
              className="mt-1 w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="mt-2.5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-700"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="text-[9.5px] text-slate-400">
              Maker-checker action · mock fleet command
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={secondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className={
                  meta.danger ? dangerSolidButtonClass : primaryButtonClass
                }
              >
                <Send className="h-3 w-3" />
                {meta.confirmLabel}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
