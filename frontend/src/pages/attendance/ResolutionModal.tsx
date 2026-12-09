import {
  AlertTriangle,
  Ban,
  Flag,
  ShieldAlert,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import { formatClock, formatDateLabel } from '@/api'
import type { AttendancePunch } from '@/api'

import { secondaryButtonClass } from './attendanceStyles'

const MIN_REASON = 10

type ResolutionAction = 'flagged' | 'ignored'

const OPTIONS: ReadonlyArray<{
  action: ResolutionAction
  title: string
  description: string
  icon: typeof Flag
  selectedClass: string
  iconClass: string
}> = [
  {
    action: 'flagged',
    title: 'Flag for review',
    description:
      'Keep the punch in the exception report and exclude it from ERP until reviewed.',
    icon: Flag,
    selectedClass: 'border-rose-300 bg-rose-50/70 ring-1 ring-rose-200',
    iconClass: 'bg-rose-50 text-rose-600 ring-rose-100',
  },
  {
    action: 'ignored',
    title: 'Ignore punch',
    description:
      'Dismiss the punch. It stays in the audit trail but is not sent to ERP.',
    icon: Ban,
    selectedClass: 'border-slate-400 bg-slate-100/80 ring-1 ring-slate-200',
    iconClass: 'bg-slate-100 text-slate-600 ring-slate-200',
  },
]

interface ResolutionModalProps {
  punch: AttendancePunch
  onClose: () => void
  onConfirm: (action: ResolutionAction, reason: string) => void
}

export function ResolutionModal({
  punch,
  onClose,
  onConfirm,
}: ResolutionModalProps) {
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const [action, setAction] = useState<ResolutionAction>('flagged')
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

  const templateId = punch.unmapped?.templateId ?? punch.employeeCode
  const canSubmit = reason.trim().length >= MIN_REASON

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (reason.trim().length < MIN_REASON) {
      setError(`Add an audit reason of at least ${MIN_REASON} characters.`)
      return
    }
    onConfirm(action, reason.trim())
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[10vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="resolve-unmapped-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100">
              <ShieldAlert className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="resolve-unmapped-title"
                className="text-[15px] font-semibold text-slate-900"
              >
                Resolve unmapped punch
              </h2>
              <p className="font-mono text-[10px] text-slate-500">
                {templateId} · {punch.punchId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resolution dialog"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form className="px-5 py-3.5" onSubmit={handleSubmit} noValidate>
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-[10.5px] text-slate-600">
            <span className="font-mono text-[10px] text-slate-700">
              {punch.terminalName} · {punch.terminalId}
            </span>
            <span className="mx-1.5 text-slate-300">·</span>
            {formatDateLabel(punch.occurredAtUtc)}{' '}
            {formatClock(punch.occurredAtUtc, punch.timeZone)} IST
            <span className="mx-1.5 text-slate-300">·</span>
            {punch.unmapped?.occurrences ?? 1} sightings
          </div>

          <fieldset className="mt-3">
            <legend className="text-[11px] font-medium text-slate-700">
              Resolution
            </legend>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {OPTIONS.map((option) => {
                const Icon = option.icon
                const selected = action === option.action
                return (
                  <button
                    key={option.action}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setAction(option.action)
                      setError(null)
                    }}
                    className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                      selected
                        ? option.selectedClass
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${option.iconClass}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11.5px] font-semibold text-slate-800">
                        {option.title}
                      </span>
                      <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-500">
                        {option.description}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="mt-3">
            <label
              htmlFor="resolve-reason"
              className="flex items-center justify-between text-[11px] font-medium text-slate-700"
            >
              <span>Audit reason</span>
              <span className="text-[9.5px] font-normal text-slate-400">
                {reason.trim().length}/{MIN_REASON} min
              </span>
            </label>
            <textarea
              id="resolve-reason"
              ref={reasonRef}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value)
                setError(null)
              }}
              rows={2}
              placeholder={
                action === 'flagged'
                  ? 'e.g. Repeated unknown fingerprint at Stores gate; request re-enrolment.'
                  : 'e.g. Visitor tested the terminal; no employee record required.'
              }
              className="mt-1 w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            <p className="mt-1 text-[9.5px] text-slate-400">
              The punch remains in the audit trail with this reason and your
              operator ID.
            </p>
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
            <p className="text-[9.5px] text-slate-400">Mock state only</p>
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
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none ${
                  action === 'flagged'
                    ? 'bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500'
                    : 'bg-slate-700 hover:bg-slate-800 focus-visible:ring-slate-500'
                }`}
              >
                {action === 'flagged' ? (
                  <Flag className="h-3 w-3" />
                ) : (
                  <Ban className="h-3 w-3" />
                )}
                {action === 'flagged' ? 'Flag punch' : 'Ignore punch'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
