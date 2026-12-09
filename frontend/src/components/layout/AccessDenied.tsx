import { ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'

import { ROLE_LABELS, useAuth } from '@/store'
import type { Permission } from '@/store'

import { findNavItem } from './navigation'

export function AccessDenied({ permission }: { permission: Permission }) {
  const { role } = useAuth()
  const moduleLabel = findNavItem(permission)?.label ?? 'requested'
  const roleLabel = role ? ROLE_LABELS[role] : 'current'

  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 ring-1 ring-inset ring-amber-200">
        <ShieldAlert className="h-6 w-6 text-amber-600" />
      </div>
      <h1 className="mt-4 text-lg font-semibold text-slate-900">Access restricted</h1>
      <p className="mt-1 text-sm text-slate-500">
        The <span className="font-medium text-slate-700">{moduleLabel}</span> module is not
        available for the <span className="font-medium text-slate-700">{roleLabel}</span> role.
      </p>
      <p className="mt-1 text-[12px] text-slate-400">
        If you need access, request a role change from a Super Admin.
      </p>
      <Link
        to="/"
        className="mt-5 inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-[13px] font-medium text-white transition hover:bg-slate-800"
      >
        Back to dashboard
      </Link>
    </div>
  )
}
