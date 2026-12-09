import { Fingerprint, RefreshCw, ScanFace, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { TEMPLATE_CAPACITY_LABEL } from '@/api'
import type { EmployeeSummary } from '@/api'

interface StatCardProps {
  label: string
  value: string
  suffix?: string
  hint: string
  icon: LucideIcon
  tone: string
}

function StatCard({
  label,
  value,
  suffix,
  hint,
  icon: Icon,
  tone,
}: StatCardProps) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-sm">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${tone}`}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0">
        <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
          {label}
        </p>
        <p className="flex items-baseline gap-1 text-[15px] font-semibold leading-tight text-slate-900 tabular-nums">
          {value}
          {suffix && (
            <span className="text-[10px] font-normal text-slate-400">
              {suffix}
            </span>
          )}
        </p>
        <p className="truncate text-[9px] text-slate-400">{hint}</p>
      </div>
    </div>
  )
}

interface EmployeeStatsProps {
  summary: EmployeeSummary
  loading: boolean
}

export function EmployeeStats({ summary, loading }: EmployeeStatsProps) {
  const format = (value: number) => value.toLocaleString('en-IN')
  const dash = '—'

  return (
    <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Employee roster"
        value={loading ? dash : format(summary.total)}
        hint={`${format(summary.active)} active · ${format(summary.inactive)} inactive`}
        icon={Users}
        tone="bg-brand-50 text-brand-700 ring-brand-100"
      />
      <StatCard
        label="Face enrolled"
        value={loading ? dash : format(summary.faceEnrolled)}
        suffix={loading ? undefined : `/ ${format(summary.total)}`}
        hint={`${TEMPLATE_CAPACITY_LABEL} capacity / terminal`}
        icon={ScanFace}
        tone="bg-sky-50 text-sky-600 ring-sky-100"
      />
      <StatCard
        label="Fingerprint enrolled"
        value={loading ? dash : format(summary.fingerprintEnrolled)}
        suffix={loading ? undefined : `/ ${format(summary.total)}`}
        hint={`${TEMPLATE_CAPACITY_LABEL} capacity / terminal`}
        icon={Fingerprint}
        tone="bg-violet-50 text-violet-600 ring-violet-100"
      />
      <StatCard
        label="Terminal template sync"
        value={loading ? dash : `${summary.syncPct}%`}
        hint={`${format(summary.terminalRowsPending)} pending · ${format(summary.terminalRowsFailed)} failed`}
        icon={RefreshCw}
        tone="bg-emerald-50 text-emerald-600 ring-emerald-100"
      />
    </div>
  )
}
