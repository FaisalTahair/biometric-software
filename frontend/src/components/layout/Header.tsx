import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Clock, Download, Menu, Server } from 'lucide-react'

import { LAN_CONTEXT } from '@/store'

import { UserMenu } from './UserMenu'

const clockFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

export function Header({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const navigate = useNavigate()
  const [now, setNow] = useState<Date>(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <header className="sticky top-0 z-30 flex h-[60px] shrink-0 items-center gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur sm:gap-3 sm:px-4">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="h-4 w-4" />
      </button>

      <div className="min-w-0 leading-tight">
        <p className="truncate text-[13px] font-semibold text-slate-900">
          Biometric Attendance System
        </p>
        <p className="hidden truncate text-[11px] text-slate-500 sm:block">
          Off-Device LAN Web Console
        </p>
      </div>

      <span className="ml-1 hidden items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 lg:inline-flex">
        <Server className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-medium">{LAN_CONTEXT.site}</span>
        <span className="text-slate-300">·</span>
        <span className="font-mono text-[10.5px]">{LAN_CONTEXT.host}</span>
      </span>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <div className="hidden items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 xl:flex">
          <Clock className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-mono text-[11.5px] tabular-nums text-slate-600">
            {clockFormatter.format(now)}
          </span>
        </div>

        <span
          title="NTP synchronized · last offset +6 ms · source: 10.20.4.1"
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700"
        >
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </span>
          <span className="hidden sm:inline">NTP Synced</span>
          <span className="sm:hidden">NTP</span>
        </span>

        <button
          type="button"
          onClick={() => navigate('/admin?tab=updates')}
          title="2 update packages available"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 transition hover:bg-amber-100"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Updates</span>
          <span className="rounded-full bg-amber-200/80 px-1.5 py-px text-[10px] font-semibold text-amber-900">
            2
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin?tab=alarms')}
          title="3 active alarms"
          aria-label="Alarms, 3 active"
          className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white">
            3
          </span>
        </button>

        <div className="mx-0.5 hidden h-6 w-px bg-slate-200 sm:block" />

        <UserMenu />
      </div>
    </header>
  )
}
