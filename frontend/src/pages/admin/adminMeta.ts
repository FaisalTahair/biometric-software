import type {
  AuditOutcome,
  ReleaseComponent,
  RestoreStatus,
  RolloutState,
  UserStatus,
} from '@/api'

interface ChipMeta {
  label: string
  chip: string
  dot?: string
}

export const USER_STATUS_META: Record<UserStatus, ChipMeta> = {
  active: {
    label: 'Active',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  disabled: {
    label: 'Disabled',
    chip: 'bg-slate-100 text-slate-500 ring-slate-200',
    dot: 'bg-slate-400',
  },
}

export const AUDIT_OUTCOME_META: Record<AuditOutcome, ChipMeta> = {
  success: {
    label: 'Success',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  denied: {
    label: 'Denied',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
  },
  failed: {
    label: 'Failed',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
  },
}

export const ROLLOUT_META: Record<RolloutState, ChipMeta> = {
  available: {
    label: 'Available',
    chip: 'bg-sky-50 text-sky-700 ring-sky-200',
    dot: 'bg-sky-500',
  },
  queued: {
    label: 'Queued',
    chip: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    dot: 'bg-indigo-500',
  },
  downloading: {
    label: 'Downloading',
    chip: 'bg-violet-50 text-violet-700 ring-violet-200',
    dot: 'bg-violet-500',
  },
  verifying: {
    label: 'Verifying',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
  },
  installed: {
    label: 'Installed',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  failed_rolled_back: {
    label: 'Failed / rolled back',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
  },
}

export const RESTORE_META: Record<RestoreStatus, ChipMeta> = {
  verified: {
    label: 'Restore verified',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  pending: {
    label: 'Check pending',
    chip: 'bg-sky-50 text-sky-700 ring-sky-200',
    dot: 'bg-sky-500',
  },
  failed: {
    label: 'Check failed',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
  },
}

export const COMPONENT_META: Record<ReleaseComponent, ChipMeta> = {
  console: {
    label: 'Console',
    chip: 'bg-brand-50 text-brand-700 ring-brand-200',
  },
  edge_agent: {
    label: 'Edge agent',
    chip: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  face_firmware: {
    label: 'Face FW',
    chip: 'bg-violet-50 text-violet-700 ring-violet-200',
  },
  fingerprint_firmware: {
    label: 'Fingerprint FW',
    chip: 'bg-teal-50 text-teal-700 ring-teal-200',
  },
}
