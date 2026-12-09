import { Clock, UserCheck, UserX, Wifi } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import type { DashboardKpi } from '@/api'

interface KpiCardProps {
  label: string
  value: string
  suffix: string
  icon: LucideIcon
  iconClass: string
  footer: string
  chip: string
  chipClass: string
  progress?: number
  progressClass?: string
}

function KpiCard({
  label,
  value,
  suffix,
  icon: Icon,
  iconClass,
  footer,
  chip,
  chipClass,
  progress,
  progressClass = 'bg-emerald-500',
}: KpiCardProps) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-slate-500">
          {label}
        </p>
        <span
          className={`-mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${iconClass}`}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>

      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className="text-[26px] font-semibold leading-none tracking-tight text-slate-900 tabular-nums">
          {value}
        </span>
        <span className="truncate text-[11px] text-slate-500">{suffix}</span>
      </div>

      {progress !== undefined && (
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full ${progressClass}`}
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[10.5px]">
        <span className="truncate text-slate-500">{footer}</span>
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 font-medium ring-1 ring-inset ${chipClass}`}
        >
          {chip}
        </span>
      </div>
    </div>
  )
}

export function KpiStrip({ kpi }: { kpi: DashboardKpi | null }) {
  if (!kpi) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="h-[102px] animate-pulse rounded-xl border border-slate-200 bg-white p-3.5"
          >
            <div className="h-2.5 w-24 rounded bg-slate-100" />
            <div className="mt-3 h-6 w-20 rounded bg-slate-100" />
            <div className="mt-3 h-2 w-full rounded bg-slate-100" />
          </div>
        ))}
      </div>
    )
  }

  const offline = kpi.totalTerminals - kpi.onlineTerminals
  const absentPct = Number((100 - kpi.attendancePct).toFixed(1))
  const format = (value: number) => value.toLocaleString('en-IN')

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        label="Present / Headcount"
        value={format(kpi.present)}
        suffix={`/ ${format(kpi.headcount)}`}
        icon={UserCheck}
        iconClass="bg-emerald-50 text-emerald-600 ring-emerald-100"
        footer={`Enrolled ${format(kpi.headcount)} · cap ${format(kpi.enrolledCapacity)}`}
        chip={`${kpi.attendancePct}%`}
        chipClass="bg-emerald-50 text-emerald-700 ring-emerald-200"
        progress={kpi.attendancePct}
        progressClass="bg-emerald-500"
      />

      <KpiCard
        label="Late Arrivals"
        value={format(kpi.lateArrivals)}
        suffix="punches"
        icon={Clock}
        iconClass="bg-amber-50 text-amber-600 ring-amber-100"
        footer="After 09:15 grace window"
        chip={`+${kpi.lateDelta} vs yesterday`}
        chipClass="bg-amber-50 text-amber-800 ring-amber-200"
      />

      <KpiCard
        label="Absentees"
        value={format(kpi.absentees)}
        suffix={`/ ${format(kpi.headcount)}`}
        icon={UserX}
        iconClass="bg-rose-50 text-rose-600 ring-rose-100"
        footer={`${format(kpi.onLeave)} on approved leave`}
        chip={`${absentPct}%`}
        chipClass="bg-rose-50 text-rose-700 ring-rose-200"
      />

      <KpiCard
        label="Online Terminals"
        value={`${kpi.onlineTerminals}/${kpi.totalTerminals}`}
        suffix="terminals"
        icon={Wifi}
        iconClass="bg-brand-50 text-brand-700 ring-brand-100"
        footer={`Fleet health ${kpi.fleetHealthPct}%`}
        chip={`${offline} offline`}
        chipClass="bg-amber-50 text-amber-800 ring-amber-200"
        progress={kpi.fleetHealthPct}
        progressClass="bg-brand-500"
      />
    </div>
  )
}
