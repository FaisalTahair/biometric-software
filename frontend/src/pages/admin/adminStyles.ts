/** Shared class tokens for the admin module (tuned for 1366x768). */

export const filterLabelClass =
  'text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-400'

export const fieldLabelClass =
  'text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400'

export const controlClass =
  'h-7 w-full rounded-md border border-slate-300 bg-white px-1.5 text-[11px] text-slate-700 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20'

export const fieldClass =
  'h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20'

export const primaryButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-sm transition hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none'

export const secondaryButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50'

export const dangerButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-rose-700 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50'

export const dangerSolidButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-sm transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none'

export const sectionClass =
  'rounded-xl border border-slate-200 bg-white shadow-sm'

export const chipClass =
  'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ring-1 ring-inset'

export function tabClass(active: boolean): string {
  return `inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
    active
      ? 'bg-brand-700 text-white shadow-sm'
      : 'text-slate-600 hover:bg-slate-100'
  }`
}

export function pagerButtonClass(disabled: boolean): string {
  return `inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[10px] font-medium transition ${
    disabled
      ? 'cursor-not-allowed border-slate-200 text-slate-300'
      : 'border-slate-300 text-slate-600 hover:bg-slate-50'
  }`
}
