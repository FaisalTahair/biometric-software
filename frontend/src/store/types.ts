/**
 * Auth & RBAC domain types for the LAN console.
 * Roles map 1:1 to the four bid-defined operator profiles.
 */

export type Role =
  | 'super_admin'
  | 'hr_attendance_manager'
  | 'device_operator'
  | 'auditor'

export const ROLES: readonly Role[] = [
  'super_admin',
  'hr_attendance_manager',
  'device_operator',
  'auditor',
]

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  hr_attendance_manager: 'HR / Attendance Manager',
  device_operator: 'Device Operator',
  auditor: 'Auditor',
}

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  super_admin: 'Full console control, user management, updates and audit.',
  hr_attendance_manager: 'Attendance records, corrections and employee master.',
  device_operator: 'Device fleet health, sync and on-site operations.',
  auditor: 'Read-only visibility of records, exports and audit trail.',
}

export type Permission =
  | 'dashboard:view'
  | 'attendance:view'
  | 'attendance:manage'
  | 'employees:view'
  | 'employees:manage'
  | 'devices:view'
  | 'devices:manage'
  | 'exports:view'
  | 'exports:create'
  | 'admin:view'
  | 'admin:manage'
  /** Generate sealed compliance exports without any other admin mutation. */
  | 'admin:export'

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  super_admin: [
    'dashboard:view',
    'attendance:view',
    'attendance:manage',
    'employees:view',
    'employees:manage',
    'devices:view',
    'devices:manage',
    'exports:view',
    'exports:create',
    'admin:view',
    'admin:manage',
    'admin:export',
  ],
  hr_attendance_manager: [
    'dashboard:view',
    'attendance:view',
    'attendance:manage',
    'employees:view',
    'employees:manage',
    'devices:view',
    'exports:view',
    'exports:create',
    'admin:view',
  ],
  device_operator: [
    'dashboard:view',
    'attendance:view',
    'employees:view',
    'devices:view',
    'devices:manage',
    'exports:view',
    'admin:view',
  ],
  auditor: [
    'dashboard:view',
    'attendance:view',
    'employees:view',
    'devices:view',
    'exports:view',
    'admin:view',
    'admin:export',
  ],
}

export interface AuthUser {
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

export interface Session {
  token: string
  issuedAt: number
  expiresAt: number
  user: AuthUser
}

export interface LoginCredentials {
  identifier: string
  password: string
}

/** Deliberately generic: never reveals whether the account exists. */
export const GENERIC_LOGIN_ERROR =
  'Invalid credentials. Please check your username and password and try again.'

export type LoginOutcome = { ok: true } | { ok: false; error: string }

export type PasswordChangeOutcome = { ok: true } | { ok: false; error: string }
