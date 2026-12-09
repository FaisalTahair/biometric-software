import type { Role } from './types'

/** Static LAN context shown in the header and on the auth screens. */
export const LAN_CONTEXT = {
  site: 'HQ Campus',
  host: '10.20.4.12',
  environment: 'Production LAN',
  consoleVersion: '0.2.0',
} as const

export interface DemoAccount {
  id: string
  username: string
  password: string
  displayName: string
  email: string
  operatorId: string
  role: Role
}

/**
 * Mock identities for this frontend build only.
 * Real deployments authenticate against the on-premise API (argon2 + JWT).
 */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    id: 'usr-super-admin',
    username: 'admin',
    password: 'Admin@12345',
    displayName: 'A. Sharma',
    email: 'admin@biometric.lan',
    operatorId: 'OP-1001',
    role: 'super_admin',
  },
  {
    id: 'usr-hr-manager',
    username: 'hr.manager',
    password: 'Hr@123456',
    displayName: 'P. Nair',
    email: 'hr@biometric.lan',
    operatorId: 'OP-1042',
    role: 'hr_attendance_manager',
  },
  {
    id: 'usr-device-operator',
    username: 'operator',
    password: 'Oper@1234',
    displayName: 'R. Kumar',
    email: 'ops@biometric.lan',
    operatorId: 'OP-2015',
    role: 'device_operator',
  },
  {
    id: 'usr-auditor',
    username: 'auditor',
    password: 'Audit@1234',
    displayName: 'M. Iyer',
    email: 'audit@biometric.lan',
    operatorId: 'OP-3007',
    role: 'auditor',
  },
]

/** Username, email or operator ID all resolve to the same demo identity. */
export function findDemoAccount(identifier: string): DemoAccount | undefined {
  const value = identifier.trim().toLowerCase()
  if (!value) return undefined
  return DEMO_ACCOUNTS.find(
    (account) =>
      account.username.toLowerCase() === value ||
      account.email.toLowerCase() === value ||
      account.operatorId.toLowerCase() === value,
  )
}
