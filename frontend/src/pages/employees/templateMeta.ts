import type {
  EmployeeStatus,
  EmployeeSyncFilter,
  TemplateKind,
  TemplateStatus,
} from '@/api'

export interface StatusBadgeMeta {
  label: string
  chip: string
  dot: string
}

/** Biometric template sync state → badge styling. */
export const TEMPLATE_STATUS_META: Record<TemplateStatus, StatusBadgeMeta> = {
  synced: {
    label: 'Synced',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  pending_push: {
    label: 'Pending push',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
  },
  failed: {
    label: 'Failed',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
  },
  not_enrolled: {
    label: 'Not enrolled',
    chip: 'bg-slate-100 text-slate-600 ring-slate-200',
    dot: 'bg-slate-400',
  },
}

export const EMPLOYEE_STATUS_META: Record<EmployeeStatus, StatusBadgeMeta> = {
  active: {
    label: 'Active',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  inactive: {
    label: 'Inactive',
    chip: 'bg-slate-100 text-slate-600 ring-slate-200',
    dot: 'bg-slate-400',
  },
}

export const SYNC_FILTER_OPTIONS: ReadonlyArray<{
  value: EmployeeSyncFilter | 'all'
  label: string
}> = [
  { value: 'all', label: 'All sync states' },
  { value: 'synced', label: 'Synced' },
  { value: 'pending_push', label: 'Pending push' },
  { value: 'failed', label: 'Failed' },
  { value: 'not_enrolled', label: 'Not enrolled' },
]

export const KIND_LABEL: Record<TemplateKind, string> = {
  face: 'Face',
  fingerprint: 'Fingerprint',
}
