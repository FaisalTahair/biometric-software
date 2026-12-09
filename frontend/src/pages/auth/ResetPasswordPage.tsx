import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { AuthShell } from './AuthShell'
import { PasswordPolicy, passwordMeetsPolicy } from './PasswordPolicy'
import {
  authInputClass,
  authLabelClass,
  authLinkClass,
  authPrimaryButtonClass,
  authSecondaryButtonClass,
} from './authStyles'

const DEMO_RESET_TOKEN = 'demo-reset-token'

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token')

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tokenValid = token === DEMO_RESET_TOKEN
  const meetsPolicy = passwordMeetsPolicy(password)
  const matches = password.length > 0 && password === confirm

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    if (!meetsPolicy) {
      setError('Your new password does not meet the policy checklist.')
      return
    }
    if (!matches) {
      setError('The passwords do not match.')
      return
    }

    setError(null)
    setSubmitting(true)
    await wait(700)
    navigate('/login?reason=password_reset', { replace: true })
  }

  if (!tokenValid) {
    return (
      <AuthShell
        footer={<p>GEM/2026/B/7906140 · Reset tokens are single-use and expire after 15 minutes.</p>}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 ring-1 ring-inset ring-red-200">
          <ShieldAlert className="h-5 w-5 text-red-600" />
        </div>
        <h1 className="mt-4 text-[18px] font-semibold tracking-tight text-slate-900">
          Reset link invalid or expired
        </h1>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          This password reset link is missing a valid token, or the token has already been used.
          Request a new recovery link to continue.
        </p>

        <div className="mt-5 space-y-2">
          <Link to="/forgot-password" className={`${authPrimaryButtonClass}`}>
            Request a new link
          </Link>
          <Link to="/login" className={`${authSecondaryButtonClass} w-full`}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      footer={<p>GEM/2026/B/7906140 · Passwords are verified by the on-premise LAN server.</p>}
    >
      <h1 className="text-[18px] font-semibold tracking-tight text-slate-900">
        Set a new password
      </h1>
      <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
        Choose a strong password for your LAN console account. You will be returned to the sign-in
        screen.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10.5px]">
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
          <CheckCircle2 className="h-3 w-3" />
          Token verified
        </span>
        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-slate-500 ring-1 ring-inset ring-slate-200">
          {token}
        </span>
      </div>

      <form className="mt-5 space-y-3.5" onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor="new-password" className={authLabelClass}>
            New Password
          </label>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="new-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${authInputClass} pl-9`}
              placeholder="At least 12 characters"
              autoComplete="new-password"
              autoFocus
              disabled={submitting}
            />
          </div>
        </div>

        <div>
          <label htmlFor="confirm-new-password" className={authLabelClass}>
            Confirm Password
          </label>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="confirm-new-password"
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className={`${authInputClass} pl-9`}
              placeholder="Re-enter the new password"
              autoComplete="new-password"
              disabled={submitting}
            />
          </div>
          {confirm.length > 0 && (
            <p
              className={`mt-1.5 flex items-center gap-1 text-[11px] font-medium ${
                matches ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              {matches ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
              {matches ? 'Passwords match' : 'Passwords do not match'}
            </p>
          )}
        </div>

        <PasswordPolicy
          password={password}
          className="rounded-lg border border-slate-200 bg-slate-50/80 p-3"
        />

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !meetsPolicy || !matches}
          className={authPrimaryButtonClass}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Updating password…
            </>
          ) : (
            'Update password'
          )}
        </button>
      </form>

      <p className="mt-3 text-[10.5px] leading-relaxed text-slate-400">
        Demo build: no credentials are stored. Use this flow to verify validation and redirects.
      </p>

      <div className="mt-4 border-t border-slate-100 pt-4 text-center">
        <Link to="/login" className={`${authLinkClass} inline-flex items-center gap-1.5 text-[12px]`}>
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>
      </div>
    </AuthShell>
  )
}
