import { createContext } from 'react'

import type {
  AuthUser,
  LoginCredentials,
  LoginOutcome,
  PasswordChangeOutcome,
  Permission,
  Role,
  Session,
} from './types'

export type AuthStatus = 'authenticated' | 'anonymous'

export interface AuthContextValue {
  status: AuthStatus
  session: Session | null
  user: AuthUser | null
  role: Role | null
  isAuthenticated: boolean
  /** Timestamp of the last simulated session expiry (drives /login?reason=session_expired). */
  expiredAt: number | null
  login: (credentials: LoginCredentials) => Promise<LoginOutcome>
  logout: () => void
  simulateExpiry: () => void
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<PasswordChangeOutcome>
  can: (permission: Permission) => boolean
}

export const AuthContext = createContext<AuthContextValue | null>(null)
