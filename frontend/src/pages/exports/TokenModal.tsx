import { AlertTriangle, Check, KeyRound, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import { TOKEN_SCOPES } from '@/api'

import {
  fieldClass,
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './exportStyles'

const EXPIRY_OPTIONS: readonly { id: string; label: string; days: number | null }[] = [
  { id: '30', label: '30 days', days: 30 },
  { id: '90', label: '90 days (recommended)', days: 90 },
  { id: '180', label: '180 days', days: 180 },
  { id: '365', label: 'One year', days: 365 },
  { id: 'never', label: 'No expiry (not recommended)', days: null },
]

export interface TokenFormResult {
  label: string
  scopes: string[]
  expiresAtUtc: string | null
}

interface TokenModalProps {
  onClose: () => void
  onConfirm: (result: TokenFormResult) => void
}

export function TokenModal({ onClose, onConfirm }: TokenModalProps) {
  const labelRef = useRef<HTMLInputElement>(null)
  const [label, setLabel] = useState('')
  const [scopes, setScopes] = useState<string[]>([
    'attendance:read',
    'exports:read',
  ])
  const [expiry, setExpiry] = useState('90')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => labelRef.current?.focus(), 40)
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

  const toggleScope = (id: string) => {
    setScopes((current) =>
      current.includes(id)
        ? current.filter((scope) => scope !== id)
        : [...current, id],
    )
    setError(null)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (label.trim().length < 3) {
      setError('Give the token a recognisable label (at least 3 characters).')
      return
    }
    if (scopes.length === 0) {
      setError('Select at least one scope; unscoped tokens are rejected.')
      return
    }

    const option = EXPIRY_OPTIONS.find((item) => item.id === expiry)
    const expiresAtUtc =
      option && option.days !== null
        ? new Date(Date.now() + option.days * 86_400_000).toISOString()
        : null

    onConfirm({ label: label.trim(), scopes, expiresAtUtc })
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
        aria-labelledby="token-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="token-modal-title"
                className="text-[14px] font-semibold text-slate-900"
              >
                Generate scoped API token
              </h2>
              <p className="mt-0.5 text-[10.5px] text-slate-500">
                Token secrets are shown once and stored only as a hash on the LAN
                node.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close token dialog"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form className="px-4 py-3" onSubmit={handleSubmit} noValidate>
          <label htmlFor="token-label" className={fieldLabelClass}>
            Token label
          </label>
          <input
            id="token-label"
            ref={labelRef}
            value={label}
            onChange={(event) => {
              setLabel(event.target.value)
              setError(null)
            }}
            placeholder="e.g. Finance payroll bridge"
            className={`${fieldClass} mt-1`}
          />

          <fieldset className="mt-3">
            <legend className={fieldLabelClass}>Scopes</legend>
            <div className="mt-1 grid gap-1 sm:grid-cols-2">
              {TOKEN_SCOPES.map((scope) => {
                const checked = scopes.includes(scope.id)
                return (
                  <button
                    key={scope.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleScope(scope.id)}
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
                        {scope.label}
                      </span>
                      <span className="block font-mono text-[8.5px] text-slate-400">
                        {scope.id}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="mt-3 flex items-end gap-2">
            <label className="flex-1">
              <span className={fieldLabelClass}>Expiry</span>
              <select
                value={expiry}
                onChange={(event) => setExpiry(event.target.value)}
                className={`${fieldClass} mt-1`}
              >
                {EXPIRY_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="flex-1 pb-1 text-[9px] leading-relaxed text-slate-400">
              Rotate at least every 90 days. Revocation takes effect on the next
              call without a restart.
            </p>
          </div>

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
              Actor and scopes are recorded in the audit trail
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
                <KeyRound className="h-3 w-3" />
                Generate token
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
