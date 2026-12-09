import { Fingerprint } from 'lucide-react'
import type { ReactNode } from 'react'

import { LAN_CONTEXT } from '@/store'

/**
 * Shared frame for /login, /forgot-password and /reset-password.
 * No marketing content — the console is an internal, air-gapped tool.
 */
export function AuthShell({
  children,
  footer,
}: {
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-slate-100 px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-brand-100/70 to-transparent"
      />

      <div className="relative w-full max-w-[424px]">
        <div className="mb-4 flex items-center justify-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm shadow-brand-900/20">
            <Fingerprint className="h-5 w-5" />
          </span>
          <span className="text-left">
            <span className="block text-[13px] font-semibold leading-tight text-slate-900">
              Biometric Attendance
            </span>
            <span className="block text-[11px] leading-tight text-slate-500">
              Off-Device LAN Web Console
            </span>
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/[0.06]">
          {children}
        </div>

        <div className="mt-4 text-center text-[11px] leading-relaxed text-slate-500">
          {footer ?? (
            <>
              <p>GEM/2026/B/7906140 · Off-Device LAN Console</p>
              <p className="mt-0.5">
                v{LAN_CONTEXT.consoleVersion} · Air-gapped deployment ·{' '}
                <span className="font-mono">{LAN_CONTEXT.host}</span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
