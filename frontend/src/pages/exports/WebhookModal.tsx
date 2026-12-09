import { AlertTriangle, Check, Webhook, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import { WEBHOOK_EVENTS } from '@/api'

import {
  fieldClass,
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './exportStyles'

export interface WebhookFormResult {
  label: string
  url: string
  events: string[]
}

interface WebhookModalProps {
  onClose: () => void
  onConfirm: (result: WebhookFormResult) => void
}

export function WebhookModal({ onClose, onConfirm }: WebhookModalProps) {
  const labelRef = useRef<HTMLInputElement>(null)
  const [label, setLabel] = useState('')
  const [url, setUrl] = useState('https://')
  const [events, setEvents] = useState<string[]>(['export.ready'])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => {
      labelRef.current?.focus()
      labelRef.current?.setSelectionRange(labelRef.current.value.length, labelRef.current.value.length)
    }, 40)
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

  const toggleEvent = (id: string) => {
    setEvents((current) =>
      current.includes(id)
        ? current.filter((event) => event !== id)
        : [...current, id],
    )
    setError(null)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (label.trim().length < 3) {
      setError('Give the endpoint a recognisable label (at least 3 characters).')
      return
    }
    if (!/^https?:\/\/[^\s]+$/i.test(url.trim())) {
      setError('Enter a valid http:// or https:// LAN endpoint URL.')
      return
    }
    if (events.length === 0) {
      setError('Select at least one event subscription.')
      return
    }
    onConfirm({ label: label.trim(), url: url.trim(), events })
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
        aria-labelledby="webhook-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <Webhook className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="webhook-modal-title"
                className="text-[14px] font-semibold text-slate-900"
              >
                Register webhook endpoint
              </h2>
              <p className="mt-0.5 text-[10.5px] text-slate-500">
                Deliveries are signed with HMAC-SHA256 and retried with
                exponential backoff.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close webhook dialog"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form className="px-4 py-3" onSubmit={handleSubmit} noValidate>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className={fieldLabelClass}>Endpoint label</span>
              <input
                ref={labelRef}
                value={label}
                onChange={(event) => {
                  setLabel(event.target.value)
                  setError(null)
                }}
                placeholder="e.g. Plant ERP receiver"
                className={`${fieldClass} mt-1`}
              />
            </label>
            <label className="block">
              <span className={fieldLabelClass}>Endpoint URL</span>
              <input
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value)
                  setError(null)
                }}
                placeholder="https://erp.hq.lan/hooks/attendance"
                className={`${fieldClass} mt-1 font-mono text-[11px]`}
              />
            </label>
          </div>

          <fieldset className="mt-3">
            <legend className={fieldLabelClass}>Event subscriptions</legend>
            <div className="mt-1 grid gap-1 sm:grid-cols-2">
              {WEBHOOK_EVENTS.map((event) => {
                const checked = events.includes(event.id)
                return (
                  <button
                    key={event.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleEvent(event.id)}
                    className={`flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-left transition ${
                      checked
                        ? 'border-brand-300 bg-brand-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {checked && <Check className="h-2.5 w-2.5" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10.5px] font-medium text-slate-700">
                        {event.label}
                      </span>
                      <span className="block font-mono text-[8.5px] text-slate-400">
                        {event.id}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-[9px] leading-relaxed text-slate-500">
            Only private LAN addresses are permitted in this deployment. A signing
            secret is generated on registration and shown once.
          </p>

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
              Registration is written to the audit trail
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={secondaryButtonClass}
              >
                Cancel
              </button>
              <button type="submit" className={primaryButtonClass}>
                <Webhook className="h-3 w-3" />
                Register endpoint
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
