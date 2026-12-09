import { Check } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useLocation } from 'react-router-dom'

import { LAN_CONTEXT, ROLE_LABELS, useAuth } from '@/store'

interface PageStubProps {
  icon: LucideIcon
  eyebrow: string
  title: string
  description: string
  bullets: readonly string[]
}

/**
 * Step-2 placeholder page: communicates intent without shipping feature tables.
 */
export function PageStub({ icon: Icon, eyebrow, title, description, bullets }: PageStubProps) {
  const { role } = useAuth()
  const { pathname } = useLocation()

  return (
    <section className="space-y-5">
      <header className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-inset ring-slate-200">
          <Icon className="h-5 w-5 text-brand-600" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {eyebrow}
            </p>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 ring-1 ring-inset ring-slate-200">
              Scaffold
            </span>
          </div>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-slate-500">{description}</p>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:col-span-2">
          <h2 className="text-[13px] font-semibold text-slate-800">Planned for this module</h2>
          <ul className="mt-3 space-y-2">
            {bullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2 text-[13px] text-slate-600">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                  <Check className="h-2.5 w-2.5" />
                </span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
          <h2 className="text-[13px] font-semibold text-slate-800">Build status</h2>
          <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
            Frontend foundation only. Tables, filters and actions arrive in the next build steps.
          </p>
          <dl className="mt-3 space-y-1.5 text-[11px] text-slate-500">
            <div className="flex items-center justify-between gap-2">
              <dt>Route</dt>
              <dd className="truncate font-mono text-slate-600">{pathname}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>Access</dt>
              <dd className="truncate text-slate-600">{role ? ROLE_LABELS[role] : '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>Source</dt>
              <dd className="truncate text-slate-600">LAN edge sync</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>Host</dt>
              <dd className="truncate font-mono text-slate-600">{LAN_CONTEXT.host}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}
