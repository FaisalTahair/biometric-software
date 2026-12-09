import {
  AlertTriangle,
  Check,
  Fingerprint,
  ScanFace,
  Send,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import {
  TEMPLATE_CAPACITY_LABEL,
  TEMPLATE_CAPACITY_NOTE,
} from '@/api'
import type { EmployeeRecord, TemplateKind } from '@/api'

import {
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './employeeStyles'
import {
  KIND_LABEL,
  TEMPLATE_STATUS_META,
} from './templateMeta'

const MIN_REASON = 10

interface TemplateSyncModalProps {
  employee: EmployeeRecord
  onClose: () => void
  onConfirm: (modalities: TemplateKind[], reason: string) => void
}

export function TemplateSyncModal({
  employee,
  onClose,
  onConfirm,
}: TemplateSyncModalProps) {
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const enrolledKinds: TemplateKind[] = []
  if (employee.face.enrolled) enrolledKinds.push('face')
  if (employee.fingerprint.enrolled) enrolledKinds.push('fingerprint')

  const [selected, setSelected] = useState<TemplateKind[]>(enrolledKinds)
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

  const toggle = (kind: TemplateKind) => {
    if (!employee[kind].enrolled) return
    setError(null)
    setSelected((current) =>
      current.includes(kind)
        ? current.filter((item) => item !== kind)
        : [...current, kind],
    )
  }

  const affectedTerminals = employee.terminalSync.filter((row) =>
    selected.includes(row.kind),
  ).length
  const canSubmit =
    selected.length > 0 && reason.trim().length >= MIN_REASON

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (selected.length === 0) {
      setError('Select at least one enrolled template to push.')
      return
    }
    if (reason.trim().length < MIN_REASON) {
      setError(`Add an audit reason of at least ${MIN_REASON} characters.`)
      return
    }
    onConfirm(selected, reason.trim())
  }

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
        aria-labelledby="template-push-title"
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <Send className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="template-push-title"
                className="text-[15px] font-semibold text-slate-900"
              >
                Queue template push
              </h2>
              <p className="font-mono text-[10px] text-slate-500">
                {employee.name} · {employee.code} · {employee.department}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close template push dialog"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form className="px-5 py-3.5" onSubmit={handleSubmit} noValidate>
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-[10.5px]">
            <div>
              <p className={fieldLabelClass}>Designation</p>
              <p className="mt-0.5 truncate text-slate-700">
                {employee.designation}
              </p>
            </div>
            <div>
              <p className={fieldLabelClass}>Shift</p>
              <p className="mt-0.5 text-slate-700">
                Shift {employee.shift}
              </p>
            </div>
            <div>
              <p className={fieldLabelClass}>Status</p>
              <p className="mt-0.5 text-slate-700">
                {employee.status === 'active' ? 'Active' : 'Inactive'}
              </p>
            </div>
          </div>

          <fieldset className="mt-3">
            <legend className="text-[11px] font-medium text-slate-700">
              Templates to push
            </legend>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {(['face', 'fingerprint'] as const).map((kind) => {
                const template = employee[kind]
                const enrolled = template.enrolled
                const meta = TEMPLATE_STATUS_META[template.status]
                const Icon = kind === 'face' ? ScanFace : Fingerprint
                const isSelected = selected.includes(kind)
                const terminalCount = employee.terminalSync.filter(
                  (row) => row.kind === kind,
                ).length

                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={!enrolled}
                    onClick={() => toggle(kind)}
                    className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                      isSelected
                        ? 'border-brand-300 bg-brand-50/60 ring-1 ring-brand-200'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    } disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-70`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        isSelected
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-800">
                          <Icon className="h-3.5 w-3.5 text-slate-400" />
                          {KIND_LABEL[kind]}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8.5px] font-medium ring-1 ring-inset ${meta.chip}`}
                        >
                          {meta.label}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[9.5px] leading-relaxed text-slate-500">
                        {enrolled
                          ? `${template.templateCount} ${kind === 'face' ? 'samples' : 'templates'} · ${terminalCount} terminals`
                          : 'Not enrolled — enroll at a terminal before pushing.'}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="mt-3">
            <label
              htmlFor="template-push-reason"
              className="flex items-center justify-between text-[11px] font-medium text-slate-700"
            >
              <span>Audit reason</span>
              <span className="text-[9.5px] font-normal text-slate-400">
                {reason.trim().length}/{MIN_REASON} min
              </span>
            </label>
            <textarea
              id="template-push-reason"
              ref={reasonRef}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value)
                setError(null)
              }}
              rows={2}
              placeholder="e.g. Re-enrolled fingerprint after sensor replacement; push to all gate terminals."
              className="mt-1 w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            <p className="mt-1 text-[9.5px] text-slate-400">
              Queues {affectedTerminals} terminal
              {affectedTerminals === 1 ? '' : 's'} on the LAN edge channel.
              Terminals publish on the next heartbeat.
            </p>
          </div>

          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-[9.5px] leading-relaxed text-slate-500">
            <span className="font-medium text-slate-600">
              {TEMPLATE_CAPACITY_LABEL} template capacity
            </span>{' '}
            — {TEMPLATE_CAPACITY_NOTE}. Large batches are sharded automatically
            by the edge sync service.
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
              Maker-checker action · mock state only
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
                className={primaryButtonClass}
              >
                <Send className="h-3 w-3" />
                Queue push
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
