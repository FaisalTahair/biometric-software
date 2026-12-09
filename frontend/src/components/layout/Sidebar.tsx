import { Fingerprint, Lock, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { LAN_CONTEXT, useAuth } from '@/store'

import { NAV_GROUPS } from './navigation'

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean
  onClose: () => void
}) {
  const { can } = useAuth()

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden ${
          mobileOpen ? 'block' : 'hidden'
        }`}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] shrink-0 flex-col border-r border-slate-800 bg-slate-900 transition-transform duration-200 ease-out lg:static lg:z-auto lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-[60px] shrink-0 items-center gap-2.5 border-b border-white/10 px-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/15 ring-1 ring-inset ring-brand-400/30">
            <Fingerprint className="h-4 w-4 text-brand-300" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold leading-tight text-white">
              Biometric Attendance
            </p>
            <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
              LAN Console
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const allowed = can(item.permission)
                  const Icon = item.icon

                  if (!allowed) {
                    return (
                      <li key={item.to}>
                        <div
                          aria-disabled="true"
                          title={`${item.label} is not available for your role`}
                          className="flex cursor-not-allowed items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-slate-500"
                        >
                          <Icon className="h-[18px] w-[18px] shrink-0 opacity-50" />
                          <span className="flex-1 truncate">{item.label}</span>
                          <Lock className="h-3.5 w-3.5 shrink-0 opacity-60" />
                        </div>
                      </li>
                    )
                  }

                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        onClick={onClose}
                        title={item.description}
                        className={({ isActive }) =>
                          `group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition ${
                            isActive
                              ? 'bg-brand-500/15 font-medium text-white ring-1 ring-inset ring-brand-400/25'
                              : 'text-slate-300 hover:bg-white/5 hover:text-white'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <Icon
                              className={`h-[18px] w-[18px] shrink-0 ${
                                isActive ? 'text-brand-300' : 'text-slate-400'
                              }`}
                            />
                            <span className="flex-1 truncate">{item.label}</span>
                            {isActive && (
                              <span className="h-1.5 w-1.5 rounded-full bg-brand-400" />
                            )}
                          </>
                        )}
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="mt-auto border-t border-white/10 p-3">
          <div className="rounded-lg bg-white/[0.04] p-2.5 ring-1 ring-inset ring-white/5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Edge sync</span>
              <span className="flex items-center gap-1 text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Online
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Build</span>
              <span className="font-mono text-slate-300">v{LAN_CONTEXT.consoleVersion}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>Mode</span>
              <span className="text-slate-300">Air-gapped LAN</span>
            </div>
          </div>
          <p className="mt-2 px-1 text-[10px] text-slate-500">GEM/2026/B/7906140</p>
        </div>
      </aside>
    </>
  )
}
