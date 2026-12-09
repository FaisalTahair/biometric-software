import { Clock3, Database, HardDrive, Wifi } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { formatOffsetMs } from '@/api'
import type { DeviceSummary } from '@/api'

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

interface DeviceStatsProps {
  summary: DeviceSummary
  loading: boolean
}

export function DeviceStats({ summary, loading }: DeviceStatsProps) {
  const format = (value: number) => value.toLocaleString('en-IN')
  const dash = '—'

  const driftHint =
    summary.maxDriftDeviceId === null
      ? 'All clocks inside tolerance'
      : `Max ${formatOffsetMs(summary.maxDriftMs)} · ${summary.maxDriftDeviceId}`

  return (
    <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Fleet reachable"
        value={loading ? dash : `${summary.reachable}/${summary.total}`}
        hint={`${summary.degraded} degraded · ${summary.offline} offline`}
        icon={Wifi}
        tone="bg-emerald-50 text-emerald-600 ring-emerald-100"
      />
      <StatCard
        label="NTP clock synced"
        value={loading ? dash : `${summary.clockSynced}/${summary.reachable}`}
        hint={loading ? 'Awaiting fleet telemetry' : driftHint}
        icon={Clock3}
        tone="bg-amber-50 text-amber-600 ring-amber-100"
      />
      <StatCard
        label="On-device templates"
        value={
          loading
            ? dash
            : format(summary.faceTemplates + summary.fingerprintTemplates)
        }
        suffix={loading ? undefined : `/ ${format(summary.templateCapacity)}`}
        hint="5,000+ face · 5,000+ fingerprint per terminal"
        icon={Database}
        tone="bg-sky-50 text-sky-600 ring-sky-100"
      />
      <StatCard
        label="Attendance log buffer"
        value={loading ? dash : format(summary.attendanceLogs)}
        suffix={
          loading ? undefined : `/ ${format(summary.attendanceCapacity)}`
        }
        hint={`${format(summary.queuedPunches)} punches queued offline`}
        icon={HardDrive}
        tone="bg-violet-50 text-violet-600 ring-violet-100"
      />
    </div>
  )
}
