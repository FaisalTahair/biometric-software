import {
  ClipboardList,
  FileDown,
  HardDrive,
  LayoutDashboard,
  ShieldCheck,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import type { Permission } from '@/store'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  permission: Permission
  end?: boolean
  description: string
}

export interface NavGroup {
  label: string
  items: readonly NavItem[]
}

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: 'Monitoring',
    items: [
      {
        to: '/',
        label: 'Dashboard',
        icon: LayoutDashboard,
        permission: 'dashboard:view',
        end: true,
        description: 'Live attendance overview',
      },
      {
        to: '/attendance',
        label: 'Attendance Logs',
        icon: ClipboardList,
        permission: 'attendance:view',
        description: 'Punch records & corrections',
      },
    ],
  },
  {
    label: 'Management',
    items: [
      {
        to: '/employees',
        label: 'Employees & Biometrics',
        icon: Users,
        permission: 'employees:view',
        description: 'Enrollment and templates',
      },
      {
        to: '/devices',
        label: 'Devices',
        icon: HardDrive,
        permission: 'devices:view',
        description: 'Fleet health and sync',
      },
      {
        to: '/exports',
        label: 'Exports & API',
        icon: FileDown,
        permission: 'exports:view',
        description: 'Files, ERP and API keys',
      },
    ],
  },
  {
    label: 'System',
    items: [
      {
        to: '/admin',
        label: 'Admin & Updates',
        icon: ShieldCheck,
        permission: 'admin:view',
        description: 'Users, audit and packages',
      },
    ],
  },
]

export const ALL_NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap(
  (group) => group.items,
)

export function findNavItem(permission: Permission): NavItem | undefined {
  return ALL_NAV_ITEMS.find((item) => item.permission === permission)
}
