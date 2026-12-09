import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { apiLogin, apiLogout } from '@/api/auth'
import { toApiError } from '@/api/client'

import { AuthContext } from './authContext'
import type { AuthContextValue } from './authContext'
import { DEMO_ACCOUNTS } from './demoAccounts'
import {
  GENERIC_LOGIN_ERROR,
  ROLE_PERMISSIONS,
} from './types'
import type {
  LoginCredentials,
  LoginOutcome,
  PasswordChangeOutcome,
  Permission,
  Session,
} from './types'

const STORAGE_KEY = 'biometric.lan.session.v1'

/** Demo sessions expire after 30 minutes of wall-clock time. */
export const SESSION_TTL_MS = 30 * 60 * 1000

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))

function persistSession(session: Session | null): void {
  try {
    if (session) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // Storage can be unavailable in hardened kiosk browsers; the in-memory session still works.
  }
}

function readStoredSession(): Session | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Session
    const valid =
      parsed &&
      typeof parsed.expiresAt === 'number' &&
      typeof parsed.token === 'string' &&
      parsed.user &&
      typeof parsed.user.username === 'string'
    if (!valid || parsed.expiresAt <= Date.now()) return null
    return parsed
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => readStoredSession())
  const [expiredAt, setExpiredAt] = useState<number | null>(null)

  // If a persisted session is already past its expiry, surface the expiry reason once.
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY)
      if (!raw) return
      if (!readStoredSession()) {
        window.sessionStorage.removeItem(STORAGE_KEY)
        setExpiredAt(Date.now())
      }
    } catch {
      // Ignore storage errors.
    }
  }, [])

  // Single authoritative timer: when it fires the session is dropped and the login page
  // is redirected to with ?reason=session_expired.
  useEffect(() => {
    if (!session) return

    const expire = () => {
      persistSession(null)
      setSession(null)
      setExpiredAt(Date.now())
    }

    const remaining = session.expiresAt - Date.now()
    if (remaining <= 0) {
      expire()
      return
    }

    const timer = window.setTimeout(expire, remaining)
    return () => window.clearTimeout(timer)
  }, [session])

  const login = useCallback(
    async ({ identifier, password }: LoginCredentials): Promise<LoginOutcome> => {
      try {
        const response = await apiLogin(identifier, password)
        const now = Date.now()
        const expiresAt =
          typeof response.expiresAt === 'number' ? response.expiresAt : null
        if (expiresAt !== null && expiresAt <= now) {
          return { ok: false, error: GENERIC_LOGIN_ERROR }
        }

        const next: Session = {
          token: response.token,
          issuedAt:
            typeof response.issuedAt === 'number' ? response.issuedAt : now,
          expiresAt: expiresAt ?? now + SESSION_TTL_MS,
          user: {
            id: response.user.id,
            username: response.user.username,
            displayName: response.user.displayName,
            email: response.user.email,
            operatorId: response.user.operatorId,
            role: response.user.role,
            site: response.user.site,
            host: response.user.host,
            lastLoginAt: response.user.lastLoginAt,
          },
        }

        persistSession(next)
        setSession(next)
        setExpiredAt(null)
        return { ok: true }
      } catch (error) {
        const apiError = toApiError(error)
        return {
          ok: false,
          error:
            apiError.status === 401 || apiError.status === 403
              ? GENERIC_LOGIN_ERROR
              : apiError.message,
        }
      }
    },
    [],
  )

  const logout = useCallback(() => {
    void apiLogout()
    persistSession(null)
    setSession(null)
    setExpiredAt(null)
  }, [])

  const simulateExpiry = useCallback(() => {
    persistSession(null)
    setSession(null)
    setExpiredAt(Date.now())
  }, [])

  const changePassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string,
    ): Promise<PasswordChangeOutcome> => {
      await wait(600)

      if (!session) {
        return { ok: false, error: 'Your session has ended. Please sign in again.' }
      }

      const account = DEMO_ACCOUNTS.find(
        (candidate) => candidate.username === session.user.username,
      )
      if (!account) {
        return { ok: false, error: 'Account could not be verified on this station.' }
      }
      if (account.password !== currentPassword) {
        return { ok: false, error: 'Current password is incorrect.' }
      }
      if (currentPassword === newPassword) {
        return { ok: false, error: 'New password must differ from the current password.' }
      }
      // Demo build: nothing is persisted server-side.
      return { ok: true }
    },
    [session],
  )

  const role = session?.user.role ?? null

  const can = useCallback(
    (permission: Permission) => {
      if (!role) return false
      return ROLE_PERMISSIONS[role].includes(permission)
    },
    [role],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      status: session ? 'authenticated' : 'anonymous',
      session,
      user: session?.user ?? null,
      role,
      isAuthenticated: Boolean(session),
      expiredAt,
      login,
      logout,
      simulateExpiry,
      changePassword,
      can,
    }),
    [session, role, expiredAt, login, logout, simulateExpiry, changePassword, can],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
