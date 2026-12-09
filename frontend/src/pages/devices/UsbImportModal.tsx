import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FileUp,
  RefreshCw,
  Usb,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import {
  buildUsbBundle,
  formatClock,
  formatDateLabel,
  formatFileSize,
} from '@/api'
import type { DeviceRecord, UsbBundle } from '@/api'

import {
  primaryButtonClass,
  secondaryButtonClass,
} from './deviceStyles'
import { USB_FLAG_META } from './deviceMeta'

const MIN_REASON = 10
const PREVIEW_ROWS = 6

interface UsbImportModalProps {
  device: DeviceRecord
  onClose: () => void
  onConfirm: (bundle: UsbBundle, reason: string) => void
}

export function UsbImportModal({
  device,
  onClose,
  onConfirm,
}: UsbImportModalProps) {
  const [bundle, setBundle] = useState<UsbBundle | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const selectRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (bundle) reasonRef.current?.focus()
      else selectRef.current?.focus()
    }, 40)
    return () => window.clearTimeout(timer)
  }, [bundle])

  const selectFile = () => {
    setBundle(buildUsbBundle(device))
    setError(null)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!bundle) {
      setError('Select an export bundle before ingesting.')
      return
    }
    if (reason.trim().length < MIN_REASON) {
      setError(`Add an audit reason of at least ${MIN_REASON} characters.`)
      return
    }
    onConfirm(bundle, reason.trim())
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[6vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="usb-import-title"
        className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <Usb className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="usb-import-title"
                className="text-[15px] font-semibold text-slate-900"
              >
                Offline USB fallback import
              </h2>
              <p className="font-mono text-[10px] text-slate-500">
                {device.id} · {device.name} · {device.zone}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close USB import dialog"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form className="px-5 py-3.5" onSubmit={handleSubmit} noValidate>
          {!bundle ? (
            <>
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-[10.5px] leading-relaxed text-slate-500">
                Use this when a terminal is offline or its LAN link is down.
                Export the attendance ledger from the terminal service menu to a
                signed USB bundle, then ingest it here. Records pass the same
                drift correction and deduplication as edge sync.
              </div>

              <button
                ref={selectRef}
                type="button"
                onClick={selectFile}
                className="mt-3 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center transition hover:border-brand-400 hover:bg-brand-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-brand-700 ring-1 ring-inset ring-brand-100">
                  <FileUp className="h-5 w-5" />
                </span>
                <span className="text-[12.5px] font-semibold text-slate-700">
                  Select export bundle
                </span>
                <span className="text-[10px] text-slate-400">
                  Simulated upload · CSV · signed · up to 20 MB
                </span>
                <span className="mt-1 font-mono text-[9px] text-slate-400">
                  {device.id}_OFFLINE_YYYYMMDD.csv
                </span>
              </button>

              <p className="mt-2 text-center text-[9px] text-slate-400">
                No file leaves this console — the bundle is generated from the
                terminal's buffered ledger for demonstration.
              </p>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-slate-500 ring-1 ring-inset ring-slate-200">
                  <FileText className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[11px] text-slate-800">
                    {bundle.fileName}
                  </p>
                  <p className="truncate text-[9px] text-slate-400">
                    {formatFileSize(bundle.sizeBytes)} · SHA-256{' '}
                    <span title={bundle.checksum}>
                      {bundle.checksum.slice(0, 16)}…
                    </span>{' '}
                    · exported {formatClock(bundle.exportedAtUtc)} IST ·{' '}
                    {formatDateLabel(bundle.exportedAtUtc)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBundle(null)
                    setError(null)
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[9.5px] font-medium text-slate-600 transition hover:bg-slate-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  Replace
                </button>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-emerald-600">
                    Accepted
                  </p>
                  <p className="font-mono text-[15px] font-semibold tabular-nums text-emerald-800">
                    {bundle.accepted}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Duplicates
                  </p>
                  <p className="font-mono text-[15px] font-semibold tabular-nums text-slate-700">
                    {bundle.duplicates}
                  </p>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
                  <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-rose-500">
                    Rejected
                  </p>
                  <p className="font-mono text-[15px] font-semibold tabular-nums text-rose-700">
                    {bundle.rejected}
                  </p>
                </div>
              </div>

              <div className="mt-3 overflow-hidden rounded-lg border border-slate-200">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3 py-1.5">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Preview · first {Math.min(PREVIEW_ROWS, bundle.rows.length)}{' '}
                    of {bundle.rows.length} records
                  </p>
                  <p className="text-[9px] text-slate-400">
                    RTC timestamps corrected by{' '}
                    <span className="font-mono text-slate-600">
                      {device.ntpOffsetMs > 0 ? '-' : '+'}
                      {Math.abs(device.ntpOffsetMs)} ms
                    </span>
                  </p>
                </div>
                <table className="w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-[8.5px] uppercase tracking-[0.08em] text-slate-400">
                      <th scope="col" className="px-2.5 py-1 text-left">
                        Employee
                      </th>
                      <th scope="col" className="px-2 py-1 text-left">
                        Type
                      </th>
                      <th scope="col" className="px-2 py-1 text-left">
                        Terminal RTC
                      </th>
                      <th scope="col" className="px-2 py-1 text-left">
                        Corrected (IST)
                      </th>
                      <th scope="col" className="px-2.5 py-1 text-right">
                        Flag
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.rows.slice(0, PREVIEW_ROWS).map((row) => {
                      const flag = USB_FLAG_META[row.flag]
                      return (
                        <tr
                          key={row.id}
                          className="border-b border-slate-100 last:border-0"
                          title={row.note ?? undefined}
                        >
                          <td className="px-2.5 py-1">
                            <span className="block text-slate-700">
                              {row.employeeName}
                            </span>
                            <span className="block font-mono text-[8.5px] text-slate-400">
                              {row.employeeCode}
                            </span>
                          </td>
                          <td className="px-2 py-1">
                            <span
                              className={`rounded px-1 py-0.5 text-[8.5px] font-semibold ${
                                row.punchType === 'IN'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {row.punchType}
                            </span>
                          </td>
                          <td className="px-2 py-1">
                            <span className="block font-mono text-[9.5px] tabular-nums text-slate-600">
                              {formatClock(row.rawAtUtc)}
                            </span>
                            <span className="block text-[8px] text-slate-400">
                              {formatDateLabel(row.rawAtUtc)}
                            </span>
                          </td>
                          <td className="px-2 py-1">
                            <span className="block font-mono text-[9.5px] tabular-nums text-slate-700">
                              {formatClock(row.correctedAtUtc)}
                            </span>
                            <span className="block text-[8px] text-slate-400">
                              {formatDateLabel(row.correctedAtUtc)}
                            </span>
                          </td>
                          <td className="px-2.5 py-1 text-right">
                            <span
                              className={`inline-flex rounded-full px-1.5 py-0.5 text-[8.5px] font-medium ring-1 ring-inset ${flag.chip}`}
                            >
                              {flag.label}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {bundle.rejected > 0 && (
                <p className="mt-1.5 flex items-start gap-1.5 text-[9px] leading-relaxed text-amber-700">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  Rejected rows fall outside the shift window after drift
                  correction and stay out of the attendance ledger. Export them
                  separately for HR review.
                </p>
              )}

              <div className="mt-3">
                <label
                  htmlFor="usb-import-reason"
                  className="flex items-center justify-between text-[11px] font-medium text-slate-700"
                >
                  <span>Audit reason</span>
                  <span className="text-[9.5px] font-normal text-slate-400">
                    {reason.trim().length}/{MIN_REASON} min
                  </span>
                </label>
                <textarea
                  id="usb-import-reason"
                  ref={reasonRef}
                  value={reason}
                  onChange={(event) => {
                    setReason(event.target.value)
                    setError(null)
                  }}
                  rows={2}
                  placeholder="e.g. LAN link down at HR Block; engineer collected the signed bundle from the terminal and re-imported 42 punches."
                  className="mt-1 w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
                <p className="mt-1 flex items-center gap-1 text-[9px] text-slate-400">
                  <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                  Ingested records are deduplicated against the edge-synced
                  ledger before they reach the ERP queue.
                </p>
              </div>
            </>
          )}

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
              {bundle
                ? 'Ingestion summary is written to the terminal audit trail.'
                : 'Step 1 of 2 · select the signed bundle'}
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
                disabled={
                  !bundle || reason.trim().length < MIN_REASON
                }
                className={primaryButtonClass}
              >
                <FileUp className="h-3 w-3" />
                {bundle
                  ? `Ingest ${bundle.accepted} record${bundle.accepted === 1 ? '' : 's'}`
                  : 'Select bundle first'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
