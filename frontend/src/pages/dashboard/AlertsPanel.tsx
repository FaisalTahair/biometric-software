import {
  ArrowRight,
  ChevronRight,
  Package,
  TimerReset,
  UserX,
  WifiOff,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

import { formatClock } from '@/api'
import type { AlertKind, AlertSeverity, DashboardAlert } from '@/api'

const ALERT_ICON: Record<AlertKind, LucideIcon> = {
  device_offline: WifiOff,
  ntp_drift: TimerReset,
  unmapped_punch: UserX,
  update: Package,
}

const SEVERITY_TONE: Record<
  AlertSeverity,
  { tile: string; code: string; bar: string }
> = {
  critical: {
    tile: 'bg-red-50 text-red-600 ring-red-100',
    code: 'text-red-500',
    bar: 'bg-red-500',
  },
  warning: {
    tile: 'bg-amber-50 text-amber-600 ring-amber-100',
    code: 'text-amber-600',
    bar: 'bg-amber-500',
  },
  info: {
    tile: 'bg-brand-50 text-brand-700 ring-brand-100',
    code: 'text-brand-600',
    bar: 'bg-brand-400',
  },
}

interface AlertsPanelProps {
  alerts: readonly DashboardAlert[]
  loading: boolean
  onOpenPunch: (punchId: string) => void
}

export function AlertsPanel({ alerts, loading, onOpenPunch }: AlertsPanelProps) {
  const navigate = useNavigate()
  const criticalCount = alerts.filter((alert) => alert.severity === 'critical').length

  const handleAlert = (alert: DashboardAlert) => {
    if (alert.action.kind === 'punch') {
      onOpenPunch(alert.action.punchId)
      return
    }
    navigate(alert.action.to)
  }

  return (
    <aside className="flex h-full min-h-[320px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm xl:h-[460px]">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-[13px] font-semibold text-slate-900">Active Alerts</h2>
          {criticalCount > 0 && (
            <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-red-700 ring-1 ring-inset ring-red-200">
              {criticalCount} critical
            </span>
          )}
        </div>
        <span className="text-[10.5px] text-slate-400">{alerts.length} open</span>
      </div>

      <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
        {loading
          ? [0, 1, 2, 3].map((index) => (
              <div key={index} className="animate-pulse px-4 py-3">
                <div className="flex gap-2.5">
                  <div className="h-7 w-7 shrink-0 rounded-lg bg-slate-100" />
                  <div className="flex-1">
                    <div className="h-2.5 w-32 rounded bg-slate-100" />
                    <div className="mt-2 h-2 w-full rounded bg-slate-100" />
                    <div className="mt-1.5 h-2 w-2/3 rounded bg-slate-100" />
                  </div>
                </div>
              </div>
            ))
          : alerts.map((alert) => {
              const Icon = ALERT_ICON[alert.kind]
              const tone = SEVERITY_TONE[alert.severity]
              return (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => handleAlert(alert)}
                  className="group relative block w-full px-3.5 py-2.5 text-left transition hover:bg-slate-50 focus-visible:bg-brand-50/40"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-2 left-0 w-0.5 rounded-full ${tone.bar}`}
                  />
                  <div className="flex items-start gap-2.5">
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${tone.tile}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-semibold text-slate-800">
                        {alert.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-relaxed text-slate-500">
                        {alert.description}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className={`truncate font-mono text-[9.5px] ${tone.code}`}>
                          {alert.code} · {formatClock(alert.raisedAtUtc)} IST
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-medium text-brand-700">
                          {alert.action.label}
                          <ChevronRight className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              )
            })}
      </div>

      <div className="shrink-0 border-t border-slate-200 px-4 py-2">
        <Link
          to="/admin?tab=alarms"
          className="inline-flex items-center gap-1 text-[10.5px] font-medium text-brand-700 hover:underline"
        >
          Open system alarms
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </aside>
  )
}
