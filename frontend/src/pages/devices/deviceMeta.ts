import type {
  DeviceAuditAction,
  DeviceClockState,
  DeviceCommandKind,
  DeviceStatus,
  UsbRowFlag,
} from '@/api'

interface BadgeMeta {
  label: string
  chip: string
  dot: string
}

export const DEVICE_STATUS_META: Record<DeviceStatus, BadgeMeta> = {
  online: {
    label: 'Online',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  degraded: {
    label: 'Degraded',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
  },
  offline: {
    label: 'Offline',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
  },
}

export const CLOCK_STATE_META: Record<
  DeviceClockState,
  { label: string; text: string; chip: string }
> = {
  synced: {
    label: 'Synced',
    text: 'text-emerald-600',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  drifting: {
    label: 'Drifting',
    text: 'text-amber-600',
    chip: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  stale: {
    label: 'Stale',
    text: 'text-rose-600',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
  },
}

export const AUDIT_LABEL: Record<DeviceAuditAction, string> = {
  ntp_sync: 'NTP clock sync',
  template_push: 'Template push',
  restart: 'Remote restart',
  usb_import: 'USB fallback import',
  heartbeat_lost: 'Heartbeat lost',
  clock_drift: 'Clock drift',
}

export interface CommandMeta {
  title: string
  description: string
  confirmLabel: string
  danger: boolean
}

export const COMMAND_META: Record<DeviceCommandKind, CommandMeta> = {
  ntp_sync: {
    title: 'Sync NTP clock',
    description:
      'Force an immediate NTP resynchronisation. Punches are normalised on ingest until the terminal clock is back inside tolerance.',
    confirmLabel: 'Sync clock',
    danger: false,
  },
  template_push: {
    title: 'Push templates & config',
    description:
      'Push the roster template baseline and the current edge configuration to this terminal.',
    confirmLabel: 'Push templates',
    danger: false,
  },
  restart: {
    title: 'Restart terminal',
    description:
      'Remote restart interrupts attendance capture for roughly 40 seconds. Buffered punches stay on the device.',
    confirmLabel: 'Restart terminal',
    danger: true,
  },
}

export const USB_FLAG_META: Record<
  UsbRowFlag,
  { label: string; chip: string }
> = {
  ok: {
    label: 'Accepted',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  duplicate: {
    label: 'Duplicate',
    chip: 'bg-slate-100 text-slate-600 ring-slate-200',
  },
  outlier: {
    label: 'Rejected',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
  },
}
