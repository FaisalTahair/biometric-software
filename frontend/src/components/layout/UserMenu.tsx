import { ChevronDown, KeyRound, LogOut, TimerReset } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { ROLE_LABELS, useAuth } from '@/store'

import { ChangePasswordModal } from '@/components/modals/ChangePasswordModal'

import { ROLE_BADGE_TONE } from './roleTone'

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .slice(0, 2)
    .join('')
}

export function UserMenu() {
  const { user, logout, simulateExpiry } = useAuth()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [showChangePassword, setShowChangePassword] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!user) return null

  const handleSignOut = () => {
    setOpen(false)
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2 text-left transition hover:bg-slate-50"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[11px] font-semibold text-white">
          {initialsOf(user.displayName)}
        </span>
        <span className="hidden min-w-0 leading-tight sm:block">
          <span className="block max-w-[120px] truncate text-[12px] font-semibold text-slate-800">
            {user.displayName}
          </span>
          <span className="block max-w-[120px] truncate text-[10px] text-slate-500">
            {ROLE_LABELS[user.role]}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="User menu"
          className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
        >
          <div className="border-b border-slate-100 px-3 py-2.5">
            <p className="truncate text-[13px] font-semibold text-slate-900">{user.displayName}</p>
            <p className="truncate text-[11px] text-slate-500">{user.email}</p>
            <div className="mt-2 flex items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                  ROLE_BADGE_TONE[user.role]
                }`}
              >
                {ROLE_LABELS[user.role]}
              </span>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                {user.operatorId}
              </span>
            </div>
          </div>

          <div className="p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                setShowChangePassword(true)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] text-slate-700 transition hover:bg-slate-50"
            >
              <KeyRound className="h-3.5 w-3.5 text-slate-400" />
              Change Password
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                simulateExpiry()
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] text-slate-700 transition hover:bg-slate-50"
            >
              <TimerReset className="h-3.5 w-3.5 text-slate-400" />
              Simulate expiry
              <span className="ml-auto rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                Demo
              </span>
            </button>
          </div>

          <div className="border-t border-slate-100 p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-red-600 transition hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      <ChangePasswordModal
        open={showChangePassword}
        onClose={() => setShowChangePassword(false)}
      />
    </div>
  )
}
