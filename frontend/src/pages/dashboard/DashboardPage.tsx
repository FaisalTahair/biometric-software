import { useEffect, useRef, useState } from 'react'

import {
  fetchDashboardSnapshot,
  fetchIncomingPunch,
  findPunchById,
  formatClock,
  formatDashboardDate,
  toApiError,
} from '@/api'
import type { DashboardSnapshot, Punch } from '@/api'

import { AlertsPanel } from './AlertsPanel'
import { KpiStrip } from './KpiStrip'
import { LivePunchFeed } from './LivePunchFeed'
import { PunchDetailDrawer } from '@/components/drawers/PunchDetailDrawer'

export function DashboardPage() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null)
  const [punches, setPunches] = useState<Punch[]>([])
  const [loading, setLoading] = useState(true)
  const [paused, setPaused] = useState(false)
  const [selectedPunch, setSelectedPunch] = useState<Punch | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)
  const sequenceRef = useRef(0)

  useEffect(() => {
    let cancelled = false
    fetchDashboardSnapshot()
      .then((result) => {
        if (cancelled) return
        setSnapshot(result)
        setPunches(result.punches)
        setLastUpdated(new Date())
        setLoading(false)
      })
      .catch((cause) => {
        if (cancelled) return
        setError(
          toApiError(cause).message.trim() ||
            'The dashboard snapshot could not be loaded. Reload to retry.',
        )
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Simulated edge stream: one new punch every 7 s while the feed is live.
  useEffect(() => {
    if (paused || loading) return

    const timer = window.setInterval(() => {
      sequenceRef.current += 1
      const sequence = sequenceRef.current
      void fetchIncomingPunch(sequence).then((punch) => {
        setPunches((current) => [punch, ...current].slice(0, 80))
        setLastUpdated(new Date())
      })
    }, 7000)

    return () => window.clearInterval(timer)
  }, [paused, loading])

  const handleOpenPunchById = (punchId: string) => {
    const punch = findPunchById(punches, punchId)
    if (punch) setSelectedPunch(punch)
  }

  const updatedLabel = lastUpdated
    ? formatClock(lastUpdated.toISOString())
    : snapshot
      ? formatClock(snapshot.asOfUtc)
      : '—'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Operational Dashboard
          </h1>
          <p className="mt-0.5 text-[12px] text-slate-500">
            {error ??
              `${formatDashboardDate()} · Shift B active · Times in Asia/Kolkata (IST)`}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Edge sync healthy
          </span>
          <span className="h-3 w-px bg-slate-300" />
          <span className="tabular-nums">Updated {updatedLabel} IST</span>
        </div>
      </div>

      <KpiStrip kpi={snapshot?.kpi ?? null} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <LivePunchFeed
          punches={punches}
          loading={loading}
          paused={paused}
          onTogglePause={() => setPaused((value) => !value)}
          onSelectPunch={setSelectedPunch}
        />
        <AlertsPanel
          alerts={snapshot?.alerts ?? []}
          loading={loading}
          onOpenPunch={handleOpenPunchById}
        />
      </div>

      <PunchDetailDrawer
        punch={selectedPunch}
        onClose={() => setSelectedPunch(null)}
      />
    </div>
  )
}
