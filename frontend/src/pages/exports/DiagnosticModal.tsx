import { FlaskConical, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import { formatClock, formatDateLabel } from '@/api'
import type { DiagnosticResult } from '@/api'

import { secondaryButtonClass } from './exportStyles'
import {
  CHECK_META,
  DIAGNOSTIC_STATUS_META,
} from './exportMeta'

interface DiagnosticModalProps {
  result: DiagnosticResult
  onClose: () => void
}

export function DiagnosticModal({ result, onClose }: DiagnosticModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const status = DIAGNOSTIC_STATUS_META[result.status]

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40)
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

  const isErp = result.kind === 'erp'

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[7vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="diagnostic-modal-title"
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <FlaskConical className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="diagnostic-modal-title"
                className="text-[14px] font-semibold text-slate-900"
              >
                {isErp ? 'ERP dry run result' : 'Test connection result'}
              </h2>
              <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                {result.targetLabel} · {result.latencyMs} ms
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${status.chip}`}
            >
              {status.label}
            </span>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close diagnostic dialog"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="px-4 py-3">
          <p
            className={`rounded-lg border px-2.5 py-2 text-[10.5px] leading-relaxed ${status.banner}`}
          >
            {result.summary}
          </p>

          <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
              <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Latency
              </dt>
              <dd className="font-mono text-[13px] tabular-nums text-slate-800">
                {result.latencyMs} ms
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
              <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Checked
              </dt>
              <dd className="text-[11px] text-slate-700">
                {formatClock(result.checkedAtUtc)} IST
              </dd>
              <dd className="text-[8.5px] text-slate-400">
                {formatDateLabel(result.checkedAtUtc)}
              </dd>
            </div>
            {isErp ? (
              <>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                  <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Batches / records
                  </dt>
                  <dd className="font-mono text-[13px] tabular-nums text-slate-800">
                    {result.batches} /{' '}
                    {result.records.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                  <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Accepted / warnings
                  </dt>
                  <dd className="font-mono text-[13px] tabular-nums text-slate-800">
                    {result.accepted.toLocaleString('en-IN')} / {result.warnings}
                  </dd>
                </div>
              </>
            ) : (
              <div className="col-span-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                <dt className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  Scope
                </dt>
                <dd className="text-[10.5px] text-slate-700">
                  Read-only diagnostic · no records are delivered
                </dd>
              </div>
            )}
          </dl>

          <ul className="mt-2.5 space-y-1">
            {result.checks.map((check) => {
              const meta = CHECK_META[check.status]
              return (
                <li
                  key={check.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-slate-700">
                      {check.label}
                    </p>
                    <p className="text-[9.5px] leading-relaxed text-slate-500">
                      {check.detail}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8.5px] font-medium ring-1 ring-inset ${meta.chip}`}
                  >
                    {meta.label}
                  </span>
                </li>
              )
            })}
          </ul>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="text-[9px] text-slate-400">
              {isErp
                ? 'Dry run validates payloads without writing to the ERP.'
                : 'Diagnostics are read-only and do not consume the credential.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className={secondaryButtonClass}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
