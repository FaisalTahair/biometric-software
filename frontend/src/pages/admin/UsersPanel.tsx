import { KeyRound, Search, ShieldCheck, UserCog } from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  ADMIN_ROLE_DEFINITIONS,
  ADMIN_ROLE_LABELS,
  formatStorageBytes,
} from '@/api'
import type { ConsoleUser } from '@/api'
import { formatClock, formatDateLabel } from '@/api'
import type { Role } from '@/store'

import { USER_STATUS_META } from './adminMeta'
import { AdminPermissionHint } from './AdminPermissionHint'
import {
  chipClass,
  controlClass,
  secondaryButtonClass,
} from './adminStyles'

interface UsersPanelProps {
  users: readonly ConsoleUser[]
  canManage: boolean
  busyUserId: string | null
  onChangeRole: (user: ConsoleUser) => void
  onToggleStatus: (user: ConsoleUser) => void
}

const ROLE_FILTERS: readonly (Role | 'all')[] = [
  'all',
  'super_admin',
  'hr_attendance_manager',
  'device_operator',
  'auditor',
]

export function UsersPanel({
  users,
  canManage,
  busyUserId,
  onChangeRole,
  onToggleStatus,
}: UsersPanelProps) {
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<Role | 'all'>('all')

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return users.filter((user) => {
      if (roleFilter !== 'all' && user.role !== roleFilter) return false
      if (!needle) return true
      return [user.displayName, user.username, user.email, user.operatorId]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [users, query, roleFilter])

  const activeCount = users.filter((user) => user.status === 'active').length
  const mfaCount = users.filter((user) => user.mfaEnabled).length

  return (
    <div className="space-y-2.5">
      <section
        aria-label="Role definitions"
        className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
            <div>
              <h2 className="text-[12px] font-semibold text-slate-800">
                RBAC role model
              </h2>
              <p className="text-[9.5px] text-slate-500">
                Four bid-defined profiles · least privilege enforced server-side
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[9.5px] text-slate-500">
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
              {activeCount} active
            </span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
              {mfaCount} MFA
            </span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
              {users.length} accounts
            </span>
          </div>
        </div>

        <div className="mt-2 grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
          {ADMIN_ROLE_DEFINITIONS.map((role) => (
            <div
              key={role.id}
              className="rounded-lg border border-slate-200 bg-slate-50/60 px-2 py-1.5"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-[10.5px] font-semibold text-slate-800">
                  {role.label}
                </p>
                <span className="rounded bg-white px-1 py-0.5 text-[8px] font-medium uppercase tracking-wide text-slate-500 ring-1 ring-inset ring-slate-200">
                  {users.filter((user) => user.role === role.id).length}
                </span>
              </div>
              <p className="mt-0.5 text-[9px] leading-snug text-slate-500">
                {role.scope}
              </p>
              <p className="mt-0.5 truncate text-[8.5px] text-slate-400">
                {role.permissions[0]}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-label="Console users"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <UserCog className="h-3.5 w-3.5 text-slate-400" />
            <h2 className="text-[12px] font-semibold text-slate-800">
              Console user accounts
            </h2>
            <span className="text-[9.5px] text-slate-400">
              {filtered.length} shown
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <label className="relative">
              <span className="sr-only">Search users</span>
              <Search className="pointer-events-none absolute left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, ID, email"
                className="h-7 w-44 rounded-md border border-slate-300 bg-white pl-6 pr-2 text-[11px] text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </label>
            <label className="flex items-center gap-1">
              <span className="sr-only">Filter by role</span>
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(event) =>
                  setRoleFilter(event.target.value as Role | 'all')
                }
                className={`${controlClass} w-36`}
              >
                {ROLE_FILTERS.map((role) => (
                  <option key={role} value={role}>
                    {role === 'all' ? 'All roles' : ADMIN_ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </label>
            {!canManage && <AdminPermissionHint />}
          </div>
        </header>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 text-[9px] uppercase tracking-[0.08em] text-slate-400">
                <th className="px-3 py-1.5 font-semibold">User</th>
                <th className="px-2 py-1.5 font-semibold">Role</th>
                <th className="px-2 py-1.5 font-semibold">MFA</th>
                <th className="px-2 py-1.5 font-semibold">Last sign-in</th>
                <th className="px-2 py-1.5 font-semibold">Status</th>
                <th className="px-3 py-1.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((user) => {
                const status = USER_STATUS_META[user.status]
                const busy = busyUserId === user.id
                const isSuper = user.role === 'super_admin'
                return (
                  <tr key={user.id} className="align-top hover:bg-slate-50/60">
                    <td className="px-3 py-1.5">
                      <p className="text-[11.5px] font-semibold text-slate-800">
                        {user.displayName}
                        {isSuper && (
                          <span className="ml-1 inline-flex items-center rounded bg-brand-50 px-1 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-brand-700 ring-1 ring-inset ring-brand-100">
                            Admin
                          </span>
                        )}
                      </p>
                      <p className="text-[9.5px] text-slate-500">
                        <span className="font-mono">{user.username}</span> ·{' '}
                        {user.operatorId}
                      </p>
                      <p className="text-[9px] text-slate-400">{user.site}</p>
                    </td>
                    <td className="px-2 py-1.5">
                      <span className="text-[10.5px] font-medium text-slate-700">
                        {ADMIN_ROLE_LABELS[user.role]}
                      </span>
                      <p className="text-[8.5px] text-slate-400">
                        since {formatDateLabel(user.roleAssignedAtUtc)}
                      </p>
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={`${chipClass} ${
                          user.mfaEnabled
                            ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                            : 'bg-amber-50 text-amber-800 ring-amber-200'
                        }`}
                      >
                        <KeyRound className="h-2.5 w-2.5" />
                        {user.mfaEnabled ? 'On' : 'Off'}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-[9.5px] text-slate-500">
                      {user.lastLoginAtUtc ? (
                        <>
                          <span className="block text-slate-700">
                            {formatDateLabel(user.lastLoginAtUtc)}
                          </span>
                          <span className="font-mono tabular-nums text-slate-400">
                            {formatClock(user.lastLoginAtUtc)} IST
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-400">Never</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <span className={`${chipClass} ${status.chip}`}>
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${status.dot}`}
                        />
                        {status.label}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!canManage || busy}
                          onClick={() => onChangeRole(user)}
                          className={secondaryButtonClass}
                          title={
                            canManage
                              ? 'Change role assignment'
                              : 'Super Admin access is required'
                          }
                        >
                          Change role
                        </button>
                        <button
                          type="button"
                          disabled={!canManage || busy}
                          onClick={() => onToggleStatus(user)}
                          className={
                            user.status === 'active'
                              ? 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50'
                              : secondaryButtonClass
                          }
                          title={
                            canManage
                              ? user.status === 'active'
                                ? 'Disable account'
                                : 'Enable account'
                              : 'Super Admin access is required'
                          }
                        >
                          {busy
                            ? 'Working…'
                            : user.status === 'active'
                              ? 'Disable'
                              : 'Enable'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-6 text-center text-[11px] text-slate-500"
                  >
                    No accounts match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-1 border-t border-slate-200 bg-slate-50/60 px-3 py-1.5 text-[9.5px] text-slate-500">
          <span>
            Passwords are argon2id-hashed; MFA enrolment is enforced for
            administrators and auditors.
          </span>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3 w-3 text-emerald-500" />
            Every change is written to the immutable audit log
          </span>
        </footer>
      </section>

      <p className="text-[9px] text-slate-400">
        Template store footprint shown for context:{' '}
        {formatStorageBytes(310 * 1024 * 1024)} across 5,000+ biometric
        templates. Role changes take effect on the user&apos;s next request.
      </p>
    </div>
  )
}
