import { AlertTriangle, Send, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import {
  dangerSolidButtonClass,
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './exportStyles'

const MIN_REASON = 10

export interface ReasonContextRow {
  label: string
  value: string
}

interface ReasonModalProps {
  title: string
  description: string
  confirmLabel: string
  placeholder: string
  danger?: boolean
  context?: ReasonContextRow[]
  onClose: () => void
  onConfirm: (reason: string) => void
}

export function ReasonModal({
  title,
  description,
  confirmLabel,
  placeholder,
  danger = false,
  context = [],
  onClose,
  onConfirm,
}: ReasonModalProps) {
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
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[9vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reason-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${
                danger
                  ? 'bg-rose-50 text-rose-600 ring-rose-100'
                  : 'bg-brand-50 text-brand-700 ring-brand-100'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="reason-modal-title"
                className="text-[14px] font-semibold text-slate-900"
              >
                {title}
              </h2>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
                {description}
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
          {context.length > 0 && (
            <dl className="mb-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2">
              {context.map((row) => (
                <div key={row.label} className="min-w-0">
                  <dt className={fieldLabelClass}>{row.label}</dt>
                  <dd className="mt-0.5 truncate font-mono text-[10.5px] tabular-nums text-slate-700">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          <label
            htmlFor="reason-modal-reason"
            className="flex items-center justify-between text-[11px] font-medium text-slate-700"
          >
            <span>Audit reason</span>
            <span className="text-[9.5px] font-normal text-slate-400">
              {reason.trim().length}/{MIN_REASON} min
            </span>
          </label>
          <textarea
            id="reason-modal-reason"
            ref={reasonRef}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value)
              setError(null)
            }}
            rows={2}
            placeholder={placeholder}
            className="mt-1 w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
          />

          {error && (
            <div
              role="alert"
              className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-700"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="text-[9px] text-slate-400">
              Written to the immutable audit trail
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
                disabled={reason.trim().length < MIN_REASON}
                className={
                  danger ? dangerSolidButtonClass : primaryButtonClass
                }
              >
                <Send className="h-3 w-3" />
                {confirmLabel}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
