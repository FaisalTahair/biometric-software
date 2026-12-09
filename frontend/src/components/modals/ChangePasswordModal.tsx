import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertTriangle, CheckCircle2, KeyRound, Loader2, X } from 'lucide-react'

import { useAuth } from '@/store'

import {
  PasswordPolicy,
  passwordMeetsPolicy,
} from '@/pages/auth/PasswordPolicy'
import { authInputClass, authLabelClass } from '@/pages/auth/authStyles'

export function ChangePasswordModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { changePassword } = useAuth()
  const firstFieldRef = useRef<HTMLInputElement>(null)

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!open) return
    setCurrent('')
    setNext('')
    setConfirm('')
    setError(null)
    setSubmitting(false)
    setDone(false)
    const timer = window.setTimeout(() => firstFieldRef.current?.focus(), 40)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    if (!passwordMeetsPolicy(next)) {
      setError('The new password does not meet the policy checklist.')
      return
    }
    if (next !== confirm) {
      setError('The new password and confirmation do not match.')
      return
    }

    setError(null)
    setSubmitting(true)
    const outcome = await changePassword(current, next)
    setSubmitting(false)
    if (outcome.ok) {
      setDone(true)
    } else {
      setError(outcome.error)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[8vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl shadow-slate-900/20"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h2 id="change-password-title" className="text-[15px] font-semibold text-slate-900">
                Change password
              </h2>
              <p className="text-[11px] text-slate-500">Applies to your LAN console account</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {done ? (
          <div className="mt-5">
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div className="text-[12px] text-emerald-800">
                <p className="font-semibold">Password updated</p>
                <p className="mt-0.5 text-emerald-700">
                  Your session remains active. Demo build — the change is not persisted to the
                  server.
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-3.5 py-2 text-[13px] font-medium text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form className="mt-4 space-y-3.5" onSubmit={handleSubmit} noValidate>
            <div>
              <label htmlFor="current-password" className={authLabelClass}>
                Current password
              </label>
              <input
                id="current-password"
                ref={firstFieldRef}
                type="password"
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
                className={`${authInputClass} mt-1.5 pl-3`}
                autoComplete="current-password"
                disabled={submitting}
              />
            </div>

            <div>
              <label htmlFor="new-password" className={authLabelClass}>
                New password
              </label>
              <input
                id="new-password"
                type="password"
                value={next}
                onChange={(event) => setNext(event.target.value)}
                className={`${authInputClass} mt-1.5 pl-3`}
                autoComplete="new-password"
                disabled={submitting}
              />
            </div>

            <div>
              <label htmlFor="confirm-password" className={authLabelClass}>
                Confirm new password
              </label>
              <input
                id="confirm-password"
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                className={`${authInputClass} mt-1.5 pl-3`}
                autoComplete="new-password"
                disabled={submitting}
              />
            </div>

            <PasswordPolicy password={next} className="rounded-lg bg-slate-50 p-3 ring-1 ring-inset ring-slate-200" />

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <p className="text-[10.5px] leading-relaxed text-slate-400">
              Demo build: credentials are validated locally and never stored.
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !current || !next || !confirm}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submitting ? 'Updating…' : 'Update password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}
