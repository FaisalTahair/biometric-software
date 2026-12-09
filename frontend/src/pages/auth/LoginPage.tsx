import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Server,
  ShieldCheck,
  TimerReset,
  UserRound,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { DEMO_ACCOUNTS, LAN_CONTEXT, ROLE_LABELS, useAuth } from '@/store'
import type { DemoAccount } from '@/store'

import { AuthShell } from './AuthShell'
import {
  authInputClass,
  authLabelClass,
  authLinkClass,
  authPrimaryButtonClass,
} from './authStyles'

interface LoginLocationState {
  from?: { pathname?: string }
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()

  const reason = searchParams.get('reason')
  const resetFlag = searchParams.get('reset')
  const sessionExpired = reason === 'session_expired'
  const passwordReset = reason === 'password_reset' || resetFlag === 'success'

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const identifierRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    identifierRef.current?.focus()
  }, [])

  const handleCapsLock = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(event.getModifierState('CapsLock'))
  }

  const fillDemoAccount = (account: DemoAccount) => {
    setIdentifier(account.username)
    setPassword(account.password)
    setError(null)
    setShowPassword(false)
    identifierRef.current?.focus()
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (loading) return

    setError(null)
    setLoading(true)

    const outcome = await login({ identifier, password })
    if (outcome.ok) {
      const from = (location.state as LoginLocationState | null)?.from?.pathname ?? '/'
      navigate(from, { replace: true })
      return
    }

    setError(outcome.error)
    setLoading(false)
  }

  return (
    <AuthShell
      footer={
        <>
          <p>
            GEM/2026/B/7906140 · Off-Device LAN Console ·{' '}
            <span className="font-mono">{LAN_CONTEXT.host}</span>
          </p>
          <p className="mt-1">
            Need access? Contact your <span className="font-medium text-slate-700">Super Admin</span>.
          </p>
        </>
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-slate-900">Sign in</h1>
          <p className="mt-0.5 text-[12px] text-slate-500">Authorized personnel only</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          LAN Online
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 ring-1 ring-inset ring-slate-200">
          <Server className="h-3 w-3 text-slate-400" />
          {LAN_CONTEXT.site}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 font-mono ring-1 ring-inset ring-slate-200">
          {LAN_CONTEXT.host}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 ring-1 ring-inset ring-slate-200">
          <ShieldCheck className="h-3 w-3 text-slate-400" />
          {LAN_CONTEXT.environment}
        </span>
      </div>

      {sessionExpired && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-800">
          <TimerReset className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Session expired</p>
            <p className="mt-0.5 text-amber-700">
              You were signed out after a period of inactivity. Sign in again to continue.
            </p>
          </div>
        </div>
      )}

      {passwordReset && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[12px] text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Password updated</p>
            <p className="mt-0.5 text-emerald-700">
              Sign in with your new password to continue.
            </p>
          </div>
        </div>
      )}

      <form className="mt-5 space-y-3.5" onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor="identifier" className={authLabelClass}>
            Username / Operator ID / Email
          </label>
          <div className="relative mt-1.5">
            <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="identifier"
              ref={identifierRef}
              type="text"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              className={`${authInputClass} pl-9`}
              placeholder="e.g. admin or OP-1001"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              disabled={loading}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="password" className={authLabelClass}>
              Password
            </label>
            <Link to="/forgot-password" className={`${authLinkClass} text-[11px]`}>
              Forgot Password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              onKeyDown={handleCapsLock}
              onKeyUp={handleCapsLock}
              onBlur={() => setCapsLock(false)}
              className={`${authInputClass} pl-9 pr-10`}
              placeholder="Enter your password"
              autoComplete="current-password"
              disabled={loading}
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {capsLock && (
            <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-amber-600">
              <AlertTriangle className="h-3 w-3" />
              Caps Lock is on
            </p>
          )}
        </div>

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
          disabled={loading || !identifier.trim() || !password}
          className={authPrimaryButtonClass}
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying…
            </>
          ) : (
            <>
              Sign In
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="mt-6 rounded-lg border border-dashed border-slate-300 bg-slate-50/80 p-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Demo access
          </span>
          <span className="text-[10px] text-slate-400">click to fill</span>
        </div>
        <ul className="mt-1.5 space-y-0.5">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.id}>
              <button
                type="button"
                onClick={() => fillDemoAccount(account)}
                className="group flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left transition hover:bg-white"
              >
                <span className="w-[44%] truncate text-[10.5px] text-slate-600">
                  {ROLE_LABELS[account.role]}
                </span>
                <span className="truncate font-mono text-[10.5px] text-slate-500 group-hover:text-brand-700">
                  {account.username} / {account.password}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </AuthShell>
  )
}

