import {
  AlertTriangle,
  Check,
  Fingerprint,
  Search,
  UserCheck,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'

import { formatClock, formatDateLabel } from '@/api'
import type { AttendancePunch, EmployeeOption } from '@/api'

import { primaryButtonClass, secondaryButtonClass } from './attendanceStyles'

const MIN_REASON = 10

interface MapEmployeeModalProps {
  punch: AttendancePunch
  employees: readonly EmployeeOption[]
  onClose: () => void
  onConfirm: (employee: EmployeeOption, reason: string) => void
}

export function MapEmployeeModal({
  punch,
  employees,
  onClose,
  onConfirm,
}: MapEmployeeModalProps) {
  const searchRef = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => searchRef.current?.focus(), 40)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(timer)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  const matches = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return employees
    return employees.filter((employee) =>
      [employee.name, employee.code, employee.department]
        .join(' ')
        .toLowerCase()
        .includes(query),
    )
  }, [employees, search])

  const selected = employees.find((employee) => employee.id === selectedId)
  const templateId = punch.unmapped?.templateId ?? punch.employeeCode
  const canSubmit = Boolean(selected) && reason.trim().length >= MIN_REASON

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected) {
      setError('Select the employee this biometric template belongs to.')
      return
    }
    if (reason.trim().length < MIN_REASON) {
      setError(`Add an audit reason of at least ${MIN_REASON} characters.`)
      return
    }
    onConfirm(selected, reason.trim())
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[6vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-employee-title"
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <UserCheck className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="map-employee-title"
                className="text-[15px] font-semibold text-slate-900"
              >
                Map biometric template
              </h2>
              <p className="font-mono text-[10px] text-slate-500">
                {templateId} · {punch.punchId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mapping dialog"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form className="px-5 py-3.5" onSubmit={handleSubmit} noValidate>
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-[10.5px] sm:grid-cols-4">
            <div>
              <p className="text-[9px] uppercase tracking-wide text-slate-400">
                Template
              </p>
              <p className="mt-0.5 font-mono font-semibold text-amber-700">
                {templateId}
              </p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-wide text-slate-400">
                Terminal
              </p>
              <p className="mt-0.5 truncate font-mono text-slate-700">
                {punch.terminalId}
              </p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-wide text-slate-400">
                First sighting
              </p>
              <p className="mt-0.5 truncate text-slate-700">
                {formatDateLabel(
                  punch.unmapped?.firstSeenAtUtc ?? punch.occurredAtUtc,
                )}
              </p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-wide text-slate-400">
                Latest punch
              </p>
              <p className="mt-0.5 truncate font-mono text-slate-700">
                {formatClock(punch.occurredAtUtc, punch.timeZone)} IST
              </p>
            </div>
          </div>

          <div className="mt-3">
            <label
              htmlFor="map-employee-search"
              className="block text-[11px] font-medium text-slate-700"
            >
              Find employee
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="map-employee-search"
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setError(null)
                }}
                placeholder="Search by name, employee code or department…"
                className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div
              role="listbox"
              aria-label="Employee matches"
              className="mt-1.5 max-h-[186px] overflow-y-auto rounded-lg border border-slate-200 bg-white"
            >
              {matches.length === 0 ? (
                <p className="px-3 py-6 text-center text-[11.5px] text-slate-400">
                  No active employee matches “{search.trim()}”.
                </p>
              ) : (
                matches.map((employee) => {
                  const active = employee.id === selectedId
                  return (
                    <button
                      key={employee.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedId(employee.id)
                        setError(null)
                      }}
                      className={`flex w-full items-center gap-2.5 border-b border-slate-100 px-3 py-1.5 text-left transition last:border-b-0 ${
                        active
                          ? 'bg-brand-50/70'
                          : 'hover:bg-slate-50 focus-visible:bg-slate-50'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                          active
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {active && <Check className="h-2.5 w-2.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11.5px] font-medium text-slate-800">
                          {employee.name}
                        </span>
                        <span className="block truncate text-[9.5px] text-slate-400">
                          <span className="font-mono">{employee.code}</span> ·{' '}
                          {employee.department}
                        </span>
                      </span>
                      <span className="shrink-0 text-[9px] text-slate-400">
                        {employee.id}
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          <div className="mt-3">
            <label
              htmlFor="map-employee-reason"
              className="flex items-center justify-between text-[11px] font-medium text-slate-700"
            >
              <span>Audit reason</span>
              <span className="text-[9.5px] font-normal text-slate-400">
                {reason.trim().length}/{MIN_REASON} min
              </span>
            </label>
            <textarea
              id="map-employee-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value)
                setError(null)
              }}
              rows={2}
              placeholder="e.g. Photo verified against HR roster; template belongs to EMP-1042."
              className="mt-1 w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            <p className="mt-1 text-[9.5px] text-slate-400">
              Stored in the audit trail with your operator ID. The punch is
              requeued for ERP sync after mapping.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-2.5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-700"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="text-[9.5px] text-slate-400">
              Maker-checker action · mock state only
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={secondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className={primaryButtonClass}
              >
                <Fingerprint className="h-3 w-3" />
                Confirm mapping
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
