import { AlertTriangle, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import { ADMIN_ROLE_LABELS, ADMIN_ROLE_DEFINITIONS } from '@/api'
import type { ConsoleUser } from '@/api'
import type { Role } from '@/store'

import {
  dangerSolidButtonClass,
  fieldClass,
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './adminStyles'

const MIN_REASON = 10

interface UserActionModalProps {
  mode: 'role' | 'status'
  user: ConsoleUser
  onClose: () => void
  onConfirm: (payload: { role?: Role; reason: string }) => void
}

export function UserActionModal({
  mode,
  user,
  onClose,
  onConfirm,
}: UserActionModalProps) {
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const [role, setRole] = useState<Role>(user.role)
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

  const disabling = mode === 'status' && user.status === 'active'
  const roleChanged = mode === 'role' && role !== user.role

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (reason.trim().length < MIN_REASON) {
      setError(`Add an audit reason of at least ${MIN_REASON} characters.`)
      return
    }
    if (mode === 'role' && !roleChanged) {
      setError('Choose a different role to continue.')
      return
    }
    onConfirm({
      role: mode === 'role' ? role : undefined,
      reason: reason.trim(),
    })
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
        aria-labelledby="user-action-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${
                disabling
                  ? 'bg-rose-50 text-rose-600 ring-rose-100'
                  : 'bg-brand-50 text-brand-700 ring-brand-100'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="user-action-title"
                className="text-[14px] font-semibold text-slate-900"
              >
                {mode === 'role'
                  ? 'Change role assignment'
                  : disabling
                    ? 'Disable console account'
                    : 'Enable console account'}
              </h2>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
                {user.displayName} · {user.operatorId} · {user.username}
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
              <dt className={fieldLabelClass}>Current role</dt>
              <dd className="mt-0.5 text-[10.5px] font-medium text-slate-700">
                {ADMIN_ROLE_LABELS[user.role]}
              </dd>
            </div>
            <div>
              <dt className={fieldLabelClass}>Status</dt>
              <dd className="mt-0.5 text-[10.5px] font-medium capitalize text-slate-700">
                {user.status}
              </dd>
            </div>
            <div>
              <dt className={fieldLabelClass}>MFA</dt>
              <dd className="mt-0.5 text-[10.5px] font-medium text-slate-700">
                {user.mfaEnabled ? 'Enrolled' : 'Not enrolled'}
              </dd>
            </div>
          </dl>

          {mode === 'role' && (
            <div className="mb-3 space-y-1.5">
              <label className="block">
                <span className={fieldLabelClass}>New role</span>
                <select
                  value={role}
                  onChange={(event) => setRole(event.target.value as Role)}
                  className={`${fieldClass} mt-0.5`}
                >
                  {ADMIN_ROLE_DEFINITIONS.map((definition) => (
                    <option key={definition.id} value={definition.id}>
                      {definition.label} — {definition.scope}
                    </option>
                  ))}
                </select>
              </label>
              {role !== user.role && (
                <p className="text-[10px] text-slate-500">
                  {user.displayName} will move from{' '}
                  <strong>{ADMIN_ROLE_LABELS[user.role]}</strong> to{' '}
                  <strong>{ADMIN_ROLE_LABELS[role]}</strong>. Permissions apply at
                  the next request.
                </p>
              )}
            </div>
          )}

          {mode === 'status' && (
            <p className="mb-3 rounded-md bg-slate-50 px-2 py-1.5 text-[10.5px] leading-relaxed text-slate-600 ring-1 ring-inset ring-slate-200">
              {disabling
                ? 'Disabling the account revokes active sessions immediately. The user cannot sign in until re-enabled by a Super Admin.'
                : 'Enabling the account restores console access at the next sign-in. MFA enrolment remains unchanged.'}
            </p>
          )}

          <label className="block">
            <span className={fieldLabelClass}>
              Audit reason <span className="text-rose-500">*</span>
            </span>
            <textarea
              ref={reasonRef}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              placeholder="Explain why this access change is required (min 10 characters). This is written to the immutable audit log."
              className="mt-0.5 w-full resize-none rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11.5px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            <span className="mt-0.5 flex items-center justify-between text-[9.5px]">
              {error ? (
                <span className="font-medium text-rose-600">{error}</span>
              ) : (
                <span className="text-slate-400">
                  Recorded against your operator ID.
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
              disabled={
                reason.trim().length < MIN_REASON ||
                (mode === 'role' && !roleChanged)
              }
              className={disabling ? dangerSolidButtonClass : primaryButtonClass}
            >
              {mode === 'role'
                ? 'Update role'
                : disabling
                  ? 'Disable account'
                  : 'Enable account'}
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body,
  )
}
