/**
 * Shared form styling for the auth screens.
 * Kept as constants so the login, forgot and reset flows stay visually identical.
 */

export const authLabelClass = 'block text-[12px] font-medium text-slate-700'

export const authInputClass =
  'w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 text-[13px] text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400'

export const authPrimaryButtonClass =
  'inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none'

export const authSecondaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-[12.5px] font-medium text-slate-700 transition hover:bg-slate-50'

export const authLinkClass =
  'font-medium text-brand-700 transition hover:text-brand-800 hover:underline'
