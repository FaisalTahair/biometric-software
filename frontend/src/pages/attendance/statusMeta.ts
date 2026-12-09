import type { AttendanceStatus, ErpSyncStatus } from '@/api'

export interface StatusBadgeMeta {
  label: string
  chip: string
  dot: string
}

/** Attendance record status → badge styling. */
export const ATTENDANCE_STATUS_META: Record<AttendanceStatus, StatusBadgeMeta> = {
  verified: {
    label: 'Verified',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  pending: {
    label: 'Pending',
    chip: 'bg-sky-50 text-sky-700 ring-sky-200',
    dot: 'bg-sky-500',
  },
  flagged: {
    label: 'Flagged',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
  },
  unmapped: {
    label: 'Unmapped',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
  },
}

export const ERP_SYNC_META: Record<
  ErpSyncStatus,
  { label: string; chip: string }
> = {
  synced: { label: 'Synced', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  queued: { label: 'Queued', chip: 'bg-amber-50 text-amber-800 ring-amber-200' },
  failed: { label: 'Failed', chip: 'bg-red-50 text-red-700 ring-red-200' },
  skipped: { label: 'Skipped', chip: 'bg-slate-100 text-slate-600 ring-slate-200' },
}

export const ERP_TONE: Record<ErpSyncStatus, 'ok' | 'queued' | 'error' | 'muted'> = {
  synced: 'ok',
  queued: 'queued',
  failed: 'error',
  skipped: 'muted',
}
