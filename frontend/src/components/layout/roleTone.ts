import type { Role } from '@/store'

/** Ring/badge tones per role, kept in one place so header and menus agree. */
export const ROLE_BADGE_TONE: Record<Role, string> = {
  super_admin: 'bg-brand-50 text-brand-700 ring-brand-200',
  hr_attendance_manager: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  device_operator: 'bg-amber-50 text-amber-800 ring-amber-200',
  auditor: 'bg-slate-100 text-slate-600 ring-slate-200',
}
