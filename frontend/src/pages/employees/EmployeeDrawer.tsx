import {
  AlertTriangle,
  ArrowRight,
  Check,
  Fingerprint,
  History,
  Pencil,
  ScanFace,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'

import {
  DEPARTMENTS,
  SHIFT_WINDOWS,
  TEMPLATE_CAPACITY_LABEL,
  TERMINALS,
  countTerminalSync,
  formatBusinessDate,
  formatClock,
  formatDateLabel,
  toApiError,
} from '@/api'
import type {
  EmployeeAuditAction,
  EmployeeProfilePatch,
  EmployeeRecord,
  EmployeeStatus,
  ShiftCode,
  TemplateSummary,
  TerminalTemplateSync,
} from '@/api'

import {
  fieldClass,
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './employeeStyles'
import {
  EMPLOYEE_STATUS_META,
  KIND_LABEL,
  TEMPLATE_STATUS_META,
} from './templateMeta'

const TERMINAL_BY_ID = new Map(
  TERMINALS.map((terminal) => [terminal.id, terminal]),
)

const AUDIT_LABEL: Record<EmployeeAuditAction, string> = {
  template_enrolled: 'Template enrolled',
  template_synced: 'Templates synced',
  template_push_queued: 'Template push queued',
  profile_updated: 'Profile updated',
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .slice(0, 2)
    .join('')
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <dt className="shrink-0 text-[10px] text-slate-400">{label}</dt>
      <dd className="min-w-0 text-right text-[10.5px] text-slate-700">
        {children}
      </dd>
    </div>
  )
}

function TemplateCard({ template }: { template: TemplateSummary }) {
  const meta = TEMPLATE_STATUS_META[template.status]
  const Icon = template.kind === 'face' ? ScanFace : Fingerprint

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
      <div className="flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
          <Icon className="h-3.5 w-3.5 text-slate-400" />
          {KIND_LABEL[template.kind]}
        </span>
        <span
          className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium ring-1 ring-inset ${meta.chip}`}
        >
          {meta.label}
        </span>
      </div>

      {template.enrolled ? (
        <dl className="mt-1.5 space-y-0.5">
          <DetailRow label="Template ID">
            <span className="font-mono text-[9.5px]">
              {template.templateId ?? '—'}
            </span>
          </DetailRow>
          <DetailRow label={template.kind === 'face' ? 'Samples' : 'Templates'}>
            <span className="font-mono text-[10px] tabular-nums">
              {template.templateCount}
            </span>
          </DetailRow>
          <DetailRow label="Quality">
            <span className="font-mono text-[10px] tabular-nums">
              {template.quality === null
                ? '—'
                : `${template.quality.toFixed(1)}%`}
            </span>
          </DetailRow>
          <DetailRow label="Enrolled">
            {template.enrolledAtUtc
              ? formatDateLabel(template.enrolledAtUtc)
              : '—'}
          </DetailRow>
          <DetailRow label="Last push">
            {template.lastPushAtUtc
              ? `${formatClock(template.lastPushAtUtc)} IST · ${formatDateLabel(template.lastPushAtUtc)}`
              : '—'}
          </DetailRow>
        </dl>
      ) : (
        <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
          No template on file. Enroll at a terminal before pushing.
        </p>
      )}

      {template.lastError && (
        <p className="mt-1.5 flex items-start gap-1 border-t border-rose-100 pt-1.5 text-[9px] leading-relaxed text-rose-600">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          <span>{template.lastError}</span>
        </p>
      )}

      <p className="mt-1.5 border-t border-slate-100 pt-1 text-[8.5px] uppercase tracking-wide text-slate-400">
        {TEMPLATE_CAPACITY_LABEL} capacity / terminal
      </p>
    </div>
  )
}

function TerminalSyncRow({ row }: { row: TerminalTemplateSync }) {
  const terminal = TERMINAL_BY_ID.get(row.terminalId)
  const meta = TEMPLATE_STATUS_META[row.status]
  const Icon = row.kind === 'face' ? ScanFace : Fingerprint

  const detail =
    row.status === 'synced' && row.syncedAtUtc
      ? `${formatClock(row.syncedAtUtc)} · ${formatDateLabel(row.syncedAtUtc)}`
      : row.status === 'pending_push'
        ? 'queued · next heartbeat'
        : row.status === 'failed'
          ? 'push rejected'
          : 'not enrolled'

  return (
    <div
      className="flex items-center justify-between gap-2 py-1"
      title={row.lastError ?? undefined}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <Icon className="h-3 w-3 shrink-0 text-slate-400" />
        <div className="min-w-0">
          <p className="truncate text-[10.5px] text-slate-700">
            {terminal?.name ?? row.terminalId}
          </p>
          <p className="truncate font-mono text-[8.5px] text-slate-400">
            {row.terminalId}
            {terminal ? ` · ${terminal.location}` : ''}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <span
          className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-medium ring-1 ring-inset ${meta.chip}`}
        >
          {meta.label}
        </span>
        <span
          className={`text-[8.5px] ${
            row.status === 'failed' ? 'text-rose-500' : 'text-slate-400'
          }`}
        >
          {detail}
        </span>
      </div>
    </div>
  )
}

interface ProfileDraft {
  name: string
  designation: string
  department: string
  shift: ShiftCode
  status: EmployeeStatus
  email: string
  phone: string
}

function draftFrom(employee: EmployeeRecord): ProfileDraft {
  return {
    name: employee.name,
    designation: employee.designation,
    department: employee.department,
    shift: employee.shift,
    status: employee.status,
    email: employee.email,
    phone: employee.phone,
  }
}

type FieldErrors = Partial<Record<keyof ProfileDraft, string>>

// Email stays optional so clearing it can be saved as an empty value.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[\d\s().-]+$/

function validateDraft(draft: ProfileDraft): FieldErrors {
  const errors: FieldErrors = {}

  if (!draft.name.trim()) errors.name = 'Full name is required'
  if (!draft.designation.trim()) {
    errors.designation = 'Designation is required'
  }
  if (!draft.department.trim()) errors.department = 'Department is required'
  if (!draft.shift) errors.shift = 'Shift is required'
  if (!draft.status) errors.status = 'Employment status is required'

  const email = draft.email.trim()
  if (email && !EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address'
  }

  const phone = draft.phone.trim()
  if (!phone) {
    errors.phone = 'Phone number is required'
  } else {
    const digits = phone.replace(/\D/g, '')
    if (!PHONE_PATTERN.test(phone)) {
      errors.phone =
        'Use digits only, with an optional leading +, spaces, hyphens or parentheses'
    } else if (digits.length < 10) {
      errors.phone = 'Phone number must have at least 10 digits'
    } else if (digits.length > 15) {
      errors.phone = 'Phone number must have at most 15 digits'
    }
  }

  return errors
}

function patchFromDraft(draft: ProfileDraft): EmployeeProfilePatch {
  return {
    name: draft.name.trim(),
    designation: draft.designation.trim(),
    department: draft.department.trim(),
    shift: draft.shift,
    status: draft.status,
    email: draft.email.trim(),
    phone: draft.phone.trim(),
  }
}

function messageFromError(error: unknown): string {
  try {
    const apiError: unknown = toApiError(error)
    if (typeof apiError === 'string') return apiError
    if (apiError && typeof apiError === 'object') {
      const message = (apiError as { message?: unknown }).message
      if (typeof message === 'string' && message.trim()) return message
    }
  } catch {
    // Fall through to the generic message below.
  }
  return 'Unable to save changes. Please try again.'
}

interface EmployeeDrawerProps {
  employee: EmployeeRecord | null
  canManage: boolean
  onClose: () => void
  onSaveProfile: (patch: EmployeeProfilePatch) => void | Promise<void>
  onPushTemplates: (employee: EmployeeRecord) => void
}

export function EmployeeDrawer({
  employee,
  canManage,
  onClose,
  onSaveProfile,
  onPushTemplates,
}: EmployeeDrawerProps) {
  const navigate = useNavigate()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<ProfileDraft | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [confirming, setConfirming] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  // Local override so a cleared email shows empty before the parent refetches.
  const [savedEmail, setSavedEmail] = useState<string | null>(null)

  const employeeId = employee?.id ?? null

  useEffect(() => {
    setEditing(false)
    setDraft(null)
    setFormError(null)
    setFieldErrors({})
    setConfirming(false)
    setIsSubmitting(false)
    setSavedEmail(null)
  }, [employeeId])

  useEffect(() => {
    if (!employee) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(timer)
    }
  }, [employee, onClose])

  if (!employee) return null

  const status = EMPLOYEE_STATUS_META[employee.status]
  const terminals = countTerminalSync(employee)
  const terminalPct =
    terminals.total === 0
      ? 0
      : Math.round((terminals.synced / terminals.total) * 100)
  const anyEnrolled = employee.face.enrolled || employee.fingerprint.enrolled

  const isDraftValid =
    draft !== null && Object.keys(validateDraft(draft)).length === 0

  const startEditing = () => {
    const nextDraft = draftFrom(employee)
    setDraft(nextDraft)
    setEditing(true)
    setFormError(null)
    setFieldErrors(validateDraft(nextDraft))
    setConfirming(false)
    setIsSubmitting(false)
  }

  const cancelEditing = () => {
    if (isSubmitting) return
    setEditing(false)
    setDraft(null)
    setFormError(null)
    setFieldErrors({})
    setConfirming(false)
  }

  const updateDraft = (patch: Partial<ProfileDraft>) => {
    if (!draft) return
    const nextDraft = { ...draft, ...patch }
    setDraft(nextDraft)
    setFormError(null)
    setConfirming(false)
    setFieldErrors(validateDraft(nextDraft))
  }

  const goToAttendance = () => {
    onClose()
    navigate(`/attendance?employee=${encodeURIComponent(employee.code)}`)
  }

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft || isSubmitting || confirming) return

    const errors = validateDraft(draft)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      setFormError('Please fix the highlighted fields before saving.')
      return
    }

    setFormError(null)
    setConfirming(true)
  }

  const executeSave = async () => {
    if (!draft || isSubmitting) return

    const errors = validateDraft(draft)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      setConfirming(false)
      setFormError('Please fix the highlighted fields before saving.')
      return
    }

    setIsSubmitting(true)
    try {
      const patch = patchFromDraft(draft)
      await Promise.resolve(onSaveProfile(patch))
      // Email is always sent (empty string clears it); mirror it locally.
      setSavedEmail(patch.email ?? null)
      setConfirming(false)
      setEditing(false)
      setDraft(null)
      setFieldErrors({})
      setFormError(null)
    } catch (error) {
      setConfirming(false)
      setFormError(messageFromError(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-detail-title"
        className="drawer-panel absolute inset-y-0 right-0 flex w-full max-w-[520px] flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <ScanFace className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="employee-detail-title"
                className="text-[15px] font-semibold text-slate-900"
              >
                Employee record
              </h2>
              <p className="font-mono text-[10px] text-slate-500">
                {employee.code} · {employee.department}
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close employee record"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {editing && draft ? (
            <form
              id="employee-edit-form"
              onSubmit={handleSave}
              className="space-y-3"
              noValidate
            >
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-[10.5px] leading-relaxed text-slate-500">
                Employee master edits are written to the audit trail. Biometric
                templates and terminal sync state are not changed by this form.
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="col-span-2 flex flex-col gap-1">
                  <span className={fieldLabelClass}>
                    Full name{' '}
                    <span className="text-red-500" aria-hidden="true">
                      *
                    </span>
                  </span>
                  <input
                    value={draft.name}
                    onChange={(event) => updateDraft({ name: event.target.value })}
                    onBlur={() => setFieldErrors(validateDraft(draft))}
                    className={fieldClass}
                    aria-label="Full name"
                    aria-invalid={Boolean(fieldErrors.name)}
                    aria-describedby={
                      fieldErrors.name ? 'employee-name-error' : undefined
                    }
                    autoFocus
                  />
                  {fieldErrors.name && (
                    <p
                      id="employee-name-error"
                      className="text-[10px] text-red-600"
                    >
                      {fieldErrors.name}
                    </p>
                  )}
                </label>

                <label className="flex flex-col gap-1">
                  <span className={fieldLabelClass}>
                    Designation{' '}
                    <span className="text-red-500" aria-hidden="true">
                      *
                    </span>
                  </span>
                  <input
                    value={draft.designation}
                    onChange={(event) =>
                      updateDraft({ designation: event.target.value })
                    }
                    onBlur={() => setFieldErrors(validateDraft(draft))}
                    className={fieldClass}
                    aria-label="Designation"
                    aria-invalid={Boolean(fieldErrors.designation)}
                    aria-describedby={
                      fieldErrors.designation
                        ? 'employee-designation-error'
                        : undefined
                    }
                  />
                  {fieldErrors.designation && (
                    <p
                      id="employee-designation-error"
                      className="text-[10px] text-red-600"
                    >
                      {fieldErrors.designation}
                    </p>
                  )}
                </label>

                <label className="flex flex-col gap-1">
                  <span className={fieldLabelClass}>
                    Department{' '}
                    <span className="text-red-500" aria-hidden="true">
                      *
                    </span>
                  </span>
                  <select
                    value={draft.department}
                    onChange={(event) =>
                      updateDraft({ department: event.target.value })
                    }
                    onBlur={() => setFieldErrors(validateDraft(draft))}
                    className={fieldClass}
                    aria-label="Department"
                    aria-invalid={Boolean(fieldErrors.department)}
                    aria-describedby={
                      fieldErrors.department
                        ? 'employee-department-error'
                        : undefined
                    }
                  >
                    {DEPARTMENTS.map((department) => (
                      <option key={department} value={department}>
                        {department}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.department && (
                    <p
                      id="employee-department-error"
                      className="text-[10px] text-red-600"
                    >
                      {fieldErrors.department}
                    </p>
                  )}
                </label>

                <label className="flex flex-col gap-1">
                  <span className={fieldLabelClass}>
                    Shift{' '}
                    <span className="text-red-500" aria-hidden="true">
                      *
                    </span>
                  </span>
                  <select
                    value={draft.shift}
                    onChange={(event) =>
                      updateDraft({ shift: event.target.value as ShiftCode })
                    }
                    onBlur={() => setFieldErrors(validateDraft(draft))}
                    className={fieldClass}
                    aria-label="Shift"
                    aria-invalid={Boolean(fieldErrors.shift)}
                    aria-describedby={
                      fieldErrors.shift ? 'employee-shift-error' : undefined
                    }
                  >
                    <option value="A">Shift A · {SHIFT_WINDOWS.A}</option>
                    <option value="B">Shift B · {SHIFT_WINDOWS.B}</option>
                    <option value="C">Shift C · {SHIFT_WINDOWS.C}</option>
                  </select>
                  {fieldErrors.shift && (
                    <p
                      id="employee-shift-error"
                      className="text-[10px] text-red-600"
                    >
                      {fieldErrors.shift}
                    </p>
                  )}
                </label>

                <label className="flex flex-col gap-1">
                  <span className={fieldLabelClass}>
                    Employment status{' '}
                    <span className="text-red-500" aria-hidden="true">
                      *
                    </span>
                  </span>
                  <select
                    value={draft.status}
                    onChange={(event) =>
                      updateDraft({
                        status: event.target.value as EmployeeStatus,
                      })
                    }
                    onBlur={() => setFieldErrors(validateDraft(draft))}
                    className={fieldClass}
                    aria-label="Employment status"
                    aria-invalid={Boolean(fieldErrors.status)}
                    aria-describedby={
                      fieldErrors.status ? 'employee-status-error' : undefined
                    }
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                  {fieldErrors.status && (
                    <p
                      id="employee-status-error"
                      className="text-[10px] text-red-600"
                    >
                      {fieldErrors.status}
                    </p>
                  )}
                </label>

                <label className="col-span-2 flex flex-col gap-1">
                  <span className={fieldLabelClass}>Email</span>
                  <input
                    type="email"
                    value={draft.email}
                    onChange={(event) => updateDraft({ email: event.target.value })}
                    onBlur={() => setFieldErrors(validateDraft(draft))}
                    className={fieldClass}
                    aria-label="Email"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={
                      fieldErrors.email ? 'employee-email-error' : undefined
                    }
                  />
                  {fieldErrors.email && (
                    <p
                      id="employee-email-error"
                      className="text-[10px] text-red-600"
                    >
                      {fieldErrors.email}
                    </p>
                  )}
                </label>

                <label className="flex flex-col gap-1">
                  <span className={fieldLabelClass}>
                    Phone{' '}
                    <span className="text-red-500" aria-hidden="true">
                      *
                    </span>
                  </span>
                  <input
                    value={draft.phone}
                    onChange={(event) => updateDraft({ phone: event.target.value })}
                    onBlur={() => setFieldErrors(validateDraft(draft))}
                    className={fieldClass}
                    aria-label="Phone"
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={
                      fieldErrors.phone ? 'employee-phone-error' : undefined
                    }
                  />
                  {fieldErrors.phone && (
                    <p
                      id="employee-phone-error"
                      className="text-[10px] text-red-600"
                    >
                      {fieldErrors.phone}
                    </p>
                  )}
                </label>

                <div className="flex flex-col gap-1">
                  <span className={fieldLabelClass}>Employee code</span>
                  <div className="flex h-8 items-center rounded-lg border border-slate-200 bg-slate-50 px-2 font-mono text-[11px] text-slate-500">
                    {employee.code}
                  </div>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-700"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {confirming && (
                <div
                  role="alertdialog"
                  aria-label="Confirm profile save"
                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800"
                >
                  <p>Save these profile changes to the employee record?</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirming(false)}
                      disabled={isSubmitting}
                      className={secondaryButtonClass}
                    >
                      Review
                    </button>
                    <button
                      type="button"
                      onClick={executeSave}
                      disabled={isSubmitting}
                      className={primaryButtonClass}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {isSubmitting ? 'Saving…' : 'Confirm save'}
                    </button>
                  </div>
                </div>
              )}
            </form>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[13px] font-semibold text-slate-600"
                >
                  {initialsOf(employee.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-[15px] font-semibold text-slate-900">
                      {employee.name}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-medium ring-1 ring-inset ${status.chip}`}
                    >
                      <span className={`h-1 w-1 rounded-full ${status.dot}`} />
                      {status.label}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                      Shift {employee.shift} · {SHIFT_WINDOWS[employee.shift]}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {employee.designation} · {employee.department}
                  </p>
                  <p className="mt-0.5 font-mono text-[9.5px] text-slate-400">
                    {employee.id}
                  </p>
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <dl className="divide-y divide-slate-200/70">
                  <DetailRow label="Joined">
                    {formatBusinessDate(employee.joinedOn)}
                  </DetailRow>
                  <DetailRow label="Email">
                    <span className="break-all">
                      {savedEmail !== null ? savedEmail : employee.email}
                    </span>
                  </DetailRow>
                  <DetailRow label="Phone">{employee.phone}</DetailRow>
                  <DetailRow label="Last updated">
                    {formatClock(employee.lastUpdatedAtUtc)} IST ·{' '}
                    {formatDateLabel(employee.lastUpdatedAtUtc)}
                  </DetailRow>
                </dl>
              </div>

              <section className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                    Biometric templates
                  </h3>
                  <span className="text-[9px] text-slate-400">
                    {TEMPLATE_CAPACITY_LABEL} capacity / terminal
                  </span>
                </div>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  <TemplateCard template={employee.face} />
                  <TemplateCard template={employee.fingerprint} />
                </div>
              </section>

              <section className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                    Terminal template sync
                  </h3>
                  {terminals.total > 0 && (
                    <span className="text-[9.5px] text-slate-500">
                      <span className="font-mono font-medium text-slate-700">
                        {terminals.synced}/{terminals.total}
                      </span>{' '}
                      terminals synced
                    </span>
                  )}
                </div>

                {terminals.total > 0 && (
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        terminals.failed > 0
                          ? 'bg-rose-400'
                          : terminals.pending > 0
                            ? 'bg-amber-400'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${terminalPct}%` }}
                    />
                  </div>
                )}

                <div className="mt-1.5 rounded-lg border border-slate-200 px-3 py-1">
                  {employee.terminalSync.length === 0 ? (
                    <p className="py-4 text-center text-[10.5px] text-slate-400">
                      No biometric templates enrolled — nothing to sync.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {employee.terminalSync.map((row) => (
                        <TerminalSyncRow
                          key={`${row.kind}-${row.terminalId}`}
                          row={row}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </section>

              <section className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                    Audit trail
                  </h3>
                  <span className="font-mono text-[9px] text-slate-400">
                    {employee.auditRef}
                  </span>
                </div>
                <div className="mt-1.5 space-y-1">
                  {employee.auditTrail.slice(0, 3).map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-lg border border-slate-200 px-3 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-700">
                          <History className="h-3 w-3 text-slate-400" />
                          {AUDIT_LABEL[entry.action]}
                        </span>
                        <span className="shrink-0 text-[8.5px] text-slate-400">
                          {formatClock(entry.atUtc)} IST ·{' '}
                          {formatDateLabel(entry.atUtc)}
                        </span>
                      </div>
                      <p
                        className="mt-0.5 line-clamp-2 text-[9.5px] leading-relaxed text-slate-500"
                        title={entry.detail}
                      >
                        {entry.detail}
                      </p>
                      <p className="text-[8.5px] text-slate-400">
                        {entry.actor}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>

        <footer className="shrink-0 border-t border-slate-200 px-5 py-3">
          {canManage ? (
            editing ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={cancelEditing}
                  disabled={isSubmitting}
                  className={secondaryButtonClass}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="employee-edit-form"
                  disabled={!isDraftValid || isSubmitting || confirming}
                  className={primaryButtonClass}
                >
                  <Check className="h-3.5 w-3.5" />
                  {isSubmitting ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onPushTemplates(employee)}
                  disabled={!anyEnrolled}
                  title={
                    anyEnrolled
                      ? 'Queue a template push for this employee'
                      : 'No templates enrolled'
                  }
                  className={`${primaryButtonClass} w-full`}
                >
                  <Send className="h-3.5 w-3.5" />
                  Queue template push
                </button>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={startEditing}
                    className={secondaryButtonClass}
                  >
                    <Pencil className="h-3 w-3" />
                    Edit profile
                  </button>
                  <button
                    type="button"
                    onClick={goToAttendance}
                    className={secondaryButtonClass}
                  >
                    View punches
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </>
            )
          ) : (
            <>
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[10.5px] leading-relaxed text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                Read-only · HR or Super Admin access is required to edit profiles
                or queue template pushes
              </div>
              <button
                type="button"
                onClick={goToAttendance}
                className={`${secondaryButtonClass} mt-2 w-full`}
              >
                View attendance punches
                <ArrowRight className="h-3 w-3" />
              </button>
            </>
          )}
        </footer>
      </aside>
    </div>,
    document.body,
  )
}
