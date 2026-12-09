import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Loader2, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { AuthShell } from './AuthShell'
import {
  authInputClass,
  authLabelClass,
  authLinkClass,
  authPrimaryButtonClass,
} from './authStyles'

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))

export function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting || !identifier.trim()) return

    setSubmitting(true)
    await wait(650)
    setSubmitted(true)
    setSubmitting(false)
  }

  return (
    <AuthShell
      footer={
        <p>
          GEM/2026/B/7906140 · Password recovery requests are recorded in the LAN audit trail.
        </p>
      }
    >
      {submitted ? (
        <div>
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 ring-1 ring-inset ring-emerald-200">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>

          <h1 className="mt-4 text-[18px] font-semibold tracking-tight text-slate-900">
            Recovery request received
          </h1>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            If the details you entered match an account, recovery instructions have been queued
            on this LAN. For security, this message is identical whether or not an account
            exists.
          </p>

          <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <div className="text-[12px]">
                <p className="font-medium text-slate-700">Self-service (when configured)</p>
                <p className="mt-0.5 leading-relaxed text-slate-500">
                  A single-use reset token or OTP is sent to your registered admin email or
                  mobile number through the LAN mail relay.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <div className="text-[12px]">
                <p className="font-medium text-slate-700">Admin-assisted reset (air-gapped LAN)</p>
                <p className="mt-0.5 leading-relaxed text-slate-500">
                  If no mail or SMS relay is configured, your request is held for a Super Admin
                  to verify your identity and issue a reset token on-site.
                </p>
              </div>
            </div>
          </div>

          <p className="mt-3 text-[10.5px] leading-relaxed text-slate-400">
            Tokens expire after 15 minutes. All recovery attempts are logged with operator ID,
            station and timestamp.
          </p>

          <Link
            to="/reset-password?token=demo-reset-token"
            className="mt-5 flex items-center justify-between gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5 text-[12px] font-medium text-brand-800 transition hover:bg-brand-100"
          >
            Test the reset flow with a demo token
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          <div className="mt-4 text-center">
            <Link to="/login" className={`${authLinkClass} inline-flex items-center gap-1.5 text-[12px]`}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to sign in
            </Link>
          </div>
        </div>
      ) : (
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-slate-900">
            Recover access
          </h1>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            Enter your username, admin ID or email address. We will route your request through
            the recovery channel configured for this console.
          </p>

          <form className="mt-5 space-y-4" onSubmit={handleSubmit} noValidate>
            <div>
              <label htmlFor="recovery-identifier" className={authLabelClass}>
                Username / Admin ID / Email
              </label>
              <div className="relative mt-1.5">
                <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="recovery-identifier"
                  type="text"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  className={`${authInputClass} pl-9`}
                  placeholder="e.g. admin or OP-1001"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  disabled={submitting}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !identifier.trim()}
              className={authPrimaryButtonClass}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting…
                </>
              ) : (
                'Request recovery'
              )}
            </button>
          </form>

          <p className="mt-3 text-[10.5px] leading-relaxed text-slate-400">
            For security, we never reveal whether an account exists. Requests are logged in the
            audit trail.
          </p>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center">
            <Link to="/login" className={`${authLinkClass} inline-flex items-center gap-1.5 text-[12px]`}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to sign in
            </Link>
          </div>
        </div>
      )}
    </AuthShell>
  )
}
