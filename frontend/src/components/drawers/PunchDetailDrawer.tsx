import {
  ArrowRight,
  Fingerprint,
  ScanFace,
  ShieldAlert,
  X,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'

import {
  SHIFT_WINDOWS,
  formatClock,
  formatDateLabel,
  formatUtcOffset,
} from '@/api'
import type { Punch } from '@/api'
import { useAuth } from '@/store'

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .slice(0, 2)
    .join('')
}

const STATUS_LABEL: Record<Punch['verification']['status'], string> = {
  verified: 'Verified',
  manual_override: 'Manual override',
  failed: 'Failed',
  pending: 'Pending verification',
}

const STATUS_TONE: Record<Punch['verification']['status'], string> = {
  verified: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  manual_override: 'bg-amber-50 text-amber-800 ring-amber-200',
  failed: 'bg-red-50 text-red-700 ring-red-200',
  pending: 'bg-slate-100 text-slate-600 ring-slate-200',
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <dt className="shrink-0 text-[11px] text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right text-[11.5px] text-slate-700">{children}</dd>
    </div>
  )
}

export function PunchDetailDrawer({
  punch,
  onClose,
}: {
  punch: Punch | null
  onClose: () => void
}) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!punch) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(timer)
    }
  }, [punch, onClose])

  if (!punch) return null

  const drift = Math.abs(punch.clockOffsetMs) > 500
  const isMapped = punch.employeeId !== null
  const ModeIcon = punch.mode === 'face' ? ScanFace : Fingerprint

  const goTo = (to: string) => {
    onClose()
    navigate(to)
  }

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="punch-detail-title"
        className="drawer-panel absolute inset-y-0 right-0 flex w-full max-w-[440px] flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <ModeIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 id="punch-detail-title" className="text-[15px] font-semibold text-slate-900">
                Punch detail
              </h2>
              <p className="font-mono text-[10px] text-slate-500">{punch.deviceEventId}</p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close punch detail"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[12px] font-semibold text-slate-600">
              {isMapped ? initialsOf(punch.employeeName) : '??'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-slate-900">
                {punch.employeeName}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {punch.employeeCode} · {punch.department}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                punch.punchType === 'IN'
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                  : 'bg-sky-50 text-sky-700 ring-sky-200'
              }`}
            >
              {punch.punchType}
            </span>
          </div>

          {!isMapped && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                Template not mapped to an active employee. Review the biometric enrollment
                before accepting this punch.
              </p>
            </div>
          )}

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              Punch time · {punch.timeZone}
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <p className="font-mono text-[22px] font-semibold leading-none tabular-nums text-slate-900">
                {formatClock(punch.occurredAtUtc, punch.timeZone)}
              </p>
              <p className="text-[11px] text-slate-500">
                {formatDateLabel(punch.occurredAtUtc, punch.timeZone)}
              </p>
            </div>

            <dl className="mt-2.5 divide-y divide-slate-200/80 border-t border-slate-200/80">
              <DetailRow label="Raw NTP stamp (UTC)">
                <span className="break-all font-mono text-[10.5px]">{punch.ntpTimeUtc}</span>
              </DetailRow>
              <DetailRow label="Timezone">
                <span className="font-mono text-[10.5px]">
                  {punch.timeZone} · {formatUtcOffset(punch.occurredAtUtc, punch.timeZone)}
                </span>
              </DetailRow>
              <DetailRow label="Terminal clock offset">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`font-mono text-[10.5px] ${
                      drift ? 'text-amber-700' : 'text-slate-700'
                    }`}
                  >
                    {punch.clockOffsetMs > 0 ? '+' : ''}
                    {punch.clockOffsetMs} ms
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ring-1 ring-inset ${
                      drift
                        ? 'bg-amber-50 text-amber-800 ring-amber-200'
                        : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    }`}
                  >
                    {drift ? 'Drift' : 'NTP synced'}
                  </span>
                </span>
              </DetailRow>
              <DetailRow label="Ingested">
                <span className="font-mono text-[10.5px]">
                  {formatClock(punch.receivedAtUtc, punch.timeZone)} IST ·{' '}
                  {punch.receivedVia === 'live_stream' ? 'live stream' : 'edge sync'}
                </span>
              </DetailRow>
            </dl>
          </div>

          <div className="mt-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              Verification
            </h3>
            <div className="mt-1.5 rounded-lg border border-slate-200 px-3.5 py-2">
              <dl className="divide-y divide-slate-100">
                <DetailRow label="Modality">
                  <span className="inline-flex items-center gap-1.5">
                    <ModeIcon className="h-3.5 w-3.5 text-slate-400" />
                    {punch.mode === 'face' ? 'Face recognition' : 'Fingerprint'}
                  </span>
                </DetailRow>
                <DetailRow label="Result">
                  <span
                    className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${
                      STATUS_TONE[punch.verification.status]
                    }`}
                  >
                    {STATUS_LABEL[punch.verification.status]}
                  </span>
                </DetailRow>
                <DetailRow label="Match score">
                  <span className="font-mono text-[10.5px]">
                    {punch.verification.score === null
                      ? '—'
                      : `${punch.verification.score.toFixed(1)}%`}{' '}
                    · {punch.verification.method}
                  </span>
                </DetailRow>
                <DetailRow label="Shift">
                  Shift {punch.shift} · {SHIFT_WINDOWS[punch.shift]}
                </DetailRow>
              </dl>
              {punch.verification.note && (
                <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-[10.5px] leading-relaxed text-slate-500">
                  {punch.verification.note}
                </p>
              )}
            </div>
          </div>

          <div className="mt-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              Terminal
            </h3>
            <div className="mt-1.5 rounded-lg border border-slate-200 px-3.5 py-2">
              <dl className="divide-y divide-slate-100">
                <DetailRow label="Device">
                  <span className="block truncate">{punch.terminalName}</span>
                </DetailRow>
                <DetailRow label="Terminal ID">
                  <span className="font-mono text-[10.5px]">{punch.terminalId}</span>
                </DetailRow>
                <DetailRow label="Location">{punch.terminalLocation}</DetailRow>
              </dl>
            </div>
          </div>

          <div className="mt-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              References
            </h3>
            <div className="mt-1.5 space-y-1.5">
              <div className="rounded-lg border border-slate-200 px-3 py-2">
                <p className="text-[9.5px] uppercase tracking-wide text-slate-400">
                  Photo reference
                </p>
                <p className="mt-0.5 break-all font-mono text-[10px] text-slate-600">
                  {punch.photoRef ?? 'No capture stored (pending verification)'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 px-3 py-2">
                <p className="text-[9.5px] uppercase tracking-wide text-slate-400">
                  Audit reference
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-slate-600">
                  {punch.auditRef}
                </p>
              </div>
            </div>
          </div>
        </div>

        <footer className="shrink-0 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={() => goTo(`/attendance?employee=${encodeURIComponent(punch.employeeCode)}`)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-[12.5px] font-semibold text-white transition hover:bg-brand-800"
          >
            View attendance log
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {can('admin:view') && (
              <button
                type="button"
                onClick={() => goTo(`/admin?tab=audit&ref=${encodeURIComponent(punch.auditRef)}`)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11.5px] font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Audit context
              </button>
            )}
            {can('devices:view') && (
              <button
                type="button"
                onClick={() => goTo(`/devices?terminal=${encodeURIComponent(punch.terminalId)}`)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11.5px] font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Inspect terminal
              </button>
            )}
          </div>
        </footer>
      </aside>
    </div>,
    document.body,
  )
}
