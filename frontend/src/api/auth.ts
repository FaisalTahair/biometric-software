/** Authentication endpoints for the on-premise LAN API. */

import type { Role } from '../store/types'

import { apiFetch } from './client'

export interface ApiSessionUser {
  id: string
  username: string
  displayName: string
  email: string
  operatorId: string
  role: Role
  site: string
  host: string
  lastLoginAt: string
}

export interface ApiSession {
  issuedAt: number
  expiresAt: number
  issuedAtUtc: string
  expiresAtUtc: string
}

export interface LoginResponse {
  token: string
  user: ApiSessionUser
  session: ApiSession
  issuedAt: number
  expiresAt: number
  issuedAtUtc: string
  expiresAtUtc: string
  permissions: string[]
  rolePermissions: string[]
  role: {
    slug: Role
    label: string
    description: string
    permissions: string[]
    grants: string[]
  }
}

export async function apiLogin(
  identifier: string,
  password: string,
): Promise<LoginResponse> {
  return apiFetch<LoginResponse>('/api/v1/auth/login', {
    method: 'POST',
    auth: false,
    body: { identifier, password },
  })
}

export async function apiLogout(): Promise<void> {
  try {
    await apiFetch<{ message?: string }>('/api/v1/auth/logout', { method: 'POST' })
  } catch {
    // Best-effort: the local session is always cleared by the auth provider.
  }
}

export async function apiMe(): Promise<LoginResponse> {
  return apiFetch<LoginResponse>('/api/v1/auth/me')
}

export async function apiForgotPassword(identifier: string): Promise<{
  message: string
  resetToken?: string
}> {
  return apiFetch('/api/v1/auth/forgot-password', {
    method: 'POST',
    auth: false,
    body: { identifier },
  })
}

export async function apiResetPassword(
  token: string,
  newPassword: string,
): Promise<{ message: string }> {
  return apiFetch('/api/v1/auth/reset-password', {
    method: 'POST',
    auth: false,
    body: { token, newPassword },
  })
}
