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

import { toApiError } from '@/api/client'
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

const MAX_IDENTIFIER_LENGTH = 120
const MIN_IDENTIFIER_LENGTH = 2
const MAX_PASSWORD_LENGTH = 128
const MIN_PASSWORD_LENGTH = 8
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UPPERCASE_PATTERN = /[A-Z]/
const LOWERCASE_PATTERN = /[a-z]/
const NUMBER_PATTERN = /[0-9]/
const SYMBOL_PATTERN = /[!@#$%^&*()_+\-=[\]{}|;':",.<>/?\\`~]/
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/

// Usernames and operator IDs are not emails; only shape-check values that contain '@'.
function identifierIssue(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return 'Enter your username, operator ID, or email.'
  if (trimmed.length < MIN_IDENTIFIER_LENGTH) {
    return `Use at least ${MIN_IDENTIFIER_LENGTH} characters.`
  }
  if (trimmed.length > MAX_IDENTIFIER_LENGTH) {
    return `Username must be ${MAX_IDENTIFIER_LENGTH} characters or fewer.`
  }
  if (trimmed.includes('@') && !EMAIL_PATTERN.test(trimmed)) {
    return 'That email address looks incomplete.'
  }
  return null
}

function passwordChecks(password: string) {
  return [
    { label: `At least ${MIN_PASSWORD_LENGTH} characters`, met: password.length >= MIN_PASSWORD_LENGTH },
    { label: 'At least 1 uppercase letter (A-Z)', met: UPPERCASE_PATTERN.test(password) },
    { label: 'At least 1 lowercase letter (a-z)', met: LOWERCASE_PATTERN.test(password) },
    { label: 'At least 1 number (0-9)', met: NUMBER_PATTERN.test(password) },
    { label: 'At least 1 special symbol', met: SYMBOL_PATTERN.test(password) },
    { label: 'No control characters', met: !CONTROL_CHAR_PATTERN.test(password) },
  ]
}

function validateCredentials(identifier: string, password: string): string | null {
  const issue = identifierIssue(identifier)
  if (issue) return issue
  if (!password) return 'Enter your password.'
  const failed = passwordChecks(password).find((check) => !check.met)
  if (failed) return 'Password does not meet all the requirements below.'
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`
  }
  return null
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
  const [identifierTouched, setIdentifierTouched] = useState(false)

  const identifierRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const submittingRef = useRef(false)

  const trimmedIdentifier = identifier.trim()
  const showIdentifierError =
    identifierTouched ||
    trimmedIdentifier.includes('@') ||
    trimmedIdentifier.length > MAX_IDENTIFIER_LENGTH
  const identifierError = showIdentifierError ? identifierIssue(identifier) : null
  const checks = passwordChecks(password)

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
    if (loading || submittingRef.current) return

    // Trim the identifier only; password whitespace is meaningful.
    if (trimmedIdentifier !== identifier) setIdentifier(trimmedIdentifier)
    setIdentifierTouched(true)

    const validationError = validateCredentials(trimmedIdentifier, password)
    if (validationError) {
      setError(validationError)
      if (identifierIssue(trimmedIdentifier)) identifierRef.current?.focus()
      else passwordRef.current?.focus()
      return
    }

    setError(null)
    submittingRef.current = true
    setLoading(true)

    try {
      const outcome = await login({ identifier: trimmedIdentifier, password })
      if (outcome.ok) {
        const from = (location.state as LoginLocationState | null)?.from?.pathname ?? '/'
        navigate(from, { replace: true })
        return
      }
      setError('Invalid username or password. Please try again.')
      // shortcut: generic message hides lockout guidance too; upgrade when login() exposes error codes.
    } catch (cause) {
      setError(toApiError(cause).message)
    } finally {
      submittingRef.current = false
      setLoading(false)
    }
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
              onBlur={() => {
                setIdentifierTouched(true)
                setIdentifier((current) => current.trim())
              }}
              className={`${authInputClass} pl-9`}
              placeholder="e.g. admin or OP-1001"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(identifierError)}
              disabled={loading}
            />
          </div>
          {identifierError && (
            <p className="mt-1.5 text-[11px] font-medium text-amber-600">{identifierError}</p>
          )}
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
              ref={passwordRef}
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

          {password.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-[11px]">
              {checks.map((check) => (
                <li key={check.label} className={check.met ? 'text-emerald-600' : 'text-red-600'}>
                  {check.label}
                </li>
              ))}
              {password.length > MAX_PASSWORD_LENGTH && (
                <li className="text-red-600">
                  At most {MAX_PASSWORD_LENGTH} characters
                </li>
              )}
            </ul>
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
          disabled={loading}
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

