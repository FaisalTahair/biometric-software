import { FileLock2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import type { AuditFilters, ComplianceExportFormat } from '@/api'

import {
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './adminStyles'

const MIN_REASON = 10

const FORMATS: readonly {
  id: ComplianceExportFormat
  label: string
  hint: string
}[] = [
  { id: 'csv', label: 'CSV', hint: 'Spreadsheet review · 188 B/entry' },
  { id: 'json', label: 'JSON', hint: 'Machine-readable · 524 B/entry' },
  { id: 'pdf', label: 'PDF', hint: 'Statutory evidence pack · 342 B/entry' },
]

interface ComplianceExportModalProps {
  filters: AuditFilters
  entryCount: number
  onClose: () => void
  onConfirm: (payload: {
    format: ComplianceExportFormat
    reason: string
  }) => void
}

export function ComplianceExportModal({
  filters,
  entryCount,
  onClose,
  onConfirm,
}: ComplianceExportModalProps) {
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const [format, setFormat] = useState<ComplianceExportFormat>('json')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => reasonRef.current?.focus(), 40)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (reason.trim().length < MIN_REASON) {
      setError(`Add an audit reason of at least ${MIN_REASON} characters.`)
      return
    }
    onConfirm({ format, reason: reason.trim() })
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[9vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compliance-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <FileLock2 className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="compliance-modal-title"
                className="text-[14px] font-semibold text-slate-900"
              >
                Generate compliance export
              </h2>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
                A sealed copy of the filtered audit range is written with a
                SHA-256 manifest and recorded in the trail.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form className="px-4 py-3" onSubmit={handleSubmit} noValidate>
          <dl className="mb-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2">
            <div>
              <dt className={fieldLabelClass}>From</dt>
              <dd className="mt-0.5 font-mono text-[10.5px] tabular-nums text-slate-700">
                {filters.fromDate}
              </dd>
            </div>
            <div>
              <dt className={fieldLabelClass}>To</dt>
              <dd className="mt-0.5 font-mono text-[10.5px] tabular-nums text-slate-700">
                {filters.toDate}
              </dd>
            </div>
            <div>
              <dt className={fieldLabelClass}>Entries</dt>
              <dd className="mt-0.5 font-mono text-[10.5px] tabular-nums text-slate-700">
                {entryCount.toLocaleString('en-IN')}
              </dd>
            </div>
          </dl>

          <fieldset className="mb-3">
            <legend className={fieldLabelClass}>Export format</legend>
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              {FORMATS.map((option) => {
                const active = format === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFormat(option.id)}
                    className={`rounded-lg border px-2 py-1.5 text-left transition ${
                      active
                        ? 'border-brand-400 bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span className="block text-[11px] font-semibold">
                      {option.label}
                    </span>
                    <span className="block text-[8.5px] leading-snug text-slate-500">
                      {option.hint}
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <label className="block">
            <span className={fieldLabelClass}>
              Audit reason <span className="text-rose-500">*</span>
            </span>
            <textarea
              ref={reasonRef}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              placeholder="State the compliance purpose for this export (min 10 characters)."
              className="mt-0.5 w-full resize-none rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11.5px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            <span className="mt-0.5 flex items-center justify-between text-[9.5px]">
              {error ? (
                <span className="font-medium text-rose-600">{error}</span>
              ) : (
                <span className="text-slate-400">
                  Exports are retained for 3 years and never editable.
                </span>
              )}
              <span
                className={
                  reason.trim().length >= MIN_REASON
                    ? 'tabular-nums text-emerald-600'
                    : 'tabular-nums text-slate-400'
                }
              >
                {reason.trim().length}/10 min
              </span>
            </span>
          </label>

          <footer className="mt-3 flex items-center justify-end gap-2 border-t border-slate-200 pt-2.5">
            <button
              type="button"
              onClick={onClose}
              className={secondaryButtonClass}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reason.trim().length < MIN_REASON || entryCount === 0}
              className={primaryButtonClass}
            >
              Generate &amp; seal
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body,
  )
}
