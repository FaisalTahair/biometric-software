import type {
  CheckStatus,
  ExportFormat,
  ExportStatus,
  ExportTimeMode,
  SyncJobState,
  SyncTarget,
} from '@/api'

interface ChipMeta {
  label: string
  chip: string
  dot?: string
}

export const FORMAT_META: Record<ExportFormat, ChipMeta> = {
  csv: {
    label: 'CSV',
    chip: 'bg-slate-100 text-slate-700 ring-slate-200',
  },
  xlsx: {
    label: 'XLSX',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  json: {
    label: 'JSON',
    chip: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  xml: {
    label: 'XML',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
}

export const EXPORT_STATUS_META: Record<ExportStatus, ChipMeta> = {
  ready: {
    label: 'Ready',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  failed: {
    label: 'Failed',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
  },
}

export const SYNC_STATE_META: Record<SyncJobState, ChipMeta> = {
  pending: {
    label: 'Pending',
    chip: 'bg-sky-50 text-sky-700 ring-sky-200',
    dot: 'bg-sky-500',
  },
  sent: {
    label: 'Sent',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  failed: {
    label: 'Failed',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
  },
  dead_letter: {
    label: 'Dead letter',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
  },
}

export const SYNC_TARGET_META: Record<SyncTarget, ChipMeta> = {
  erp: {
    label: 'ERP',
    chip: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  hrms: {
    label: 'HRMS',
    chip: 'bg-violet-50 text-violet-700 ring-violet-200',
  },
  payroll: {
    label: 'Payroll',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
}

export const CHECK_META: Record<CheckStatus, ChipMeta> = {
  pass: {
    label: 'Pass',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  warn: {
    label: 'Warn',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
  },
  fail: {
    label: 'Fail',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
  },
}

export const DIAGNOSTIC_STATUS_META: Record<
  'healthy' | 'degraded' | 'failed',
  { label: string; chip: string; banner: string; text: string }
> = {
  healthy: {
    label: 'Healthy',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    banner: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    text: 'text-emerald-600',
  },
  degraded: {
    label: 'Degraded',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    banner: 'border-amber-200 bg-amber-50 text-amber-800',
    text: 'text-amber-600',
  },
  failed: {
    label: 'Failed',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    banner: 'border-rose-200 bg-rose-50 text-rose-700',
    text: 'text-rose-600',
  },
}

export const TIME_MODE_LABEL: Record<ExportTimeMode, string> = {
  ntp: 'NTP normalised',
  raw: 'Raw terminal',
}

export const TOKEN_STATUS_META: Record<'active' | 'revoked', ChipMeta> = {
  active: {
    label: 'Active',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  revoked: {
    label: 'Revoked',
    chip: 'bg-slate-100 text-slate-600 ring-slate-200',
    dot: 'bg-slate-400',
  },
}

export const WEBHOOK_STATUS_META: Record<'active' | 'disabled', ChipMeta> = {
  active: {
    label: 'Active',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  disabled: {
    label: 'Disabled',
    chip: 'bg-slate-100 text-slate-600 ring-slate-200',
    dot: 'bg-slate-400',
  },
}
