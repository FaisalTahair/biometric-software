import { Lock } from 'lucide-react'

interface AdminPermissionHintProps {
  /** Role requirement shown next to restricted controls. */
  text?: string
  className?: string
}

/**
 * Visible marker for actions that are disabled for the signed-in role. Kept
 * deliberately small so it fits inside dense 1366x768 table headers.
 */
export function AdminPermissionHint({
  text = 'Super Admin required',
  className = '',
}: AdminPermissionHintProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[8.5px] font-medium text-slate-500 ${className}`}
      title={text}
    >
      <Lock className="h-2.5 w-2.5 text-slate-400" />
      {text}
    </span>
  )
}
