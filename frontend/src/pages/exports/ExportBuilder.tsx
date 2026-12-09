import {
  AlertTriangle,
  FileDown,
  Info,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'

import {
  ATTENDANCE_RANGE_START,
  ATTENDANCE_TODAY,
  EXPORT_DEPARTMENTS,
  EXPORT_FORMATS,
  EXPORT_PRESETS,
  EXPORT_TERMINALS,
  EXPORT_TIME_MODES,
  EXPORT_TIME_ZONES,
  findExportPreset,
  formatExportSize,
  listExportColumnMappings,
  resolveExportColumnMapping,
} from '@/api'
import type {
  ExportFilters,
  ExportPreview,
  ExportTimeMode,
} from '@/api'

import {
  controlClass,
  filterLabelClass,
  primaryButtonClass,
} from './exportStyles'

const MIN_REASON = 10

interface ExportBuilderProps {
  filters: ExportFilters
  preview: ExportPreview
  canManage: boolean
  generating: boolean
  reason: string
  onFilterChange: (patch: Partial<ExportFilters>) => void
  onReasonChange: (value: string) => void
  onReset: () => void
  onGenerate: () => void
}

export function ExportBuilder({
  filters,
  preview,
  canManage,
  generating,
  reason,
  onFilterChange,
  onReasonChange,
  onReset,
  onGenerate,
}: ExportBuilderProps) {
  const preset = findExportPreset(filters.presetId)
  const mappingProfiles = listExportColumnMappings(filters.presetId)
  const columnMapping = resolveExportColumnMapping(
    filters.presetId,
    filters.columnMappingId,
  )
  const canSubmit =
    canManage &&
    !generating &&
    reason.trim().length >= MIN_REASON &&
    preview.blockers.length === 0 &&
    preview.recordCount > 0

  return (
    <div className="grid gap-2.5 xl:grid-cols-[minmax(0,1fr)_342px]">
      <section
        aria-label="Export configuration"
        className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div>
            <h2 className="text-[13px] font-semibold text-slate-800">
              Prescribed export template
            </h2>
            <p className="text-[9.5px] text-slate-400">
              Bid-defined extracts · CSV / XLSX / JSON / XML
            </p>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-[10.5px] font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>

        <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
          {EXPORT_PRESETS.map((option) => {
            const active = option.id === filters.presetId
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onFilterChange({
                    presetId: option.id,
                    format: option.defaultFormat,
                    ...(listExportColumnMappings(option.id).some(
                      (profile) => profile.id === filters.columnMappingId,
                    )
                      ? {}
                      : { columnMappingId: 'gem_default' }),
                  })
                }
                className={`rounded-lg border px-2 py-1.5 text-left transition ${
                  active
                    ? 'border-brand-400 bg-brand-50/70 ring-1 ring-inset ring-brand-200'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-semibold ${
                      active ? 'text-brand-800' : 'text-slate-700'
                    }`}
                  >
                    {option.name}
                  </span>
                  <span className="rounded bg-white px-1 py-0.5 font-mono text-[8px] uppercase text-slate-400 ring-1 ring-inset ring-slate-200">
                    {option.defaultFormat}
                  </span>
                </span>
                <span className="mt-0.5 block text-[9px] leading-snug text-slate-500">
                  {option.description}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className={filterLabelClass}>From date</span>
            <input
              type="date"
              value={filters.fromDate}
              min={ATTENDANCE_RANGE_START}
              max={filters.toDate}
              onChange={(event) =>
                onFilterChange({ fromDate: event.target.value })
              }
              className={controlClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={filterLabelClass}>To date</span>
            <input
              type="date"
              value={filters.toDate}
              min={filters.fromDate}
              max={ATTENDANCE_TODAY}
              onChange={(event) =>
                onFilterChange({ toDate: event.target.value })
              }
              className={controlClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={filterLabelClass}>Shift</span>
            <select
              value={filters.shift}
              onChange={(event) =>
                onFilterChange({
                  shift: event.target.value as ExportFilters['shift'],
                })
              }
              className={controlClass}
            >
              <option value="all">All shifts</option>
              <option value="A">Shift A · 06:00–14:00</option>
              <option value="B">Shift B · 14:00–22:00</option>
              <option value="C">Shift C · 22:00–06:00</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={filterLabelClass}>Department</span>
            <select
              value={filters.department}
              onChange={(event) =>
                onFilterChange({ department: event.target.value })
              }
              className={controlClass}
            >
              <option value="all">All departments</option>
              {EXPORT_DEPARTMENTS.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="col-span-2 flex flex-col gap-1">
            <span className={filterLabelClass}>Terminal scope</span>
            <select
              value={filters.terminalId}
              onChange={(event) =>
                onFilterChange({ terminalId: event.target.value })
              }
              className={controlClass}
            >
              <option value="all">All terminals (12)</option>
              {EXPORT_TERMINALS.map((terminal) => (
                <option key={terminal.id} value={terminal.id}>
                  {terminal.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={filterLabelClass}>Timezone</span>
            <select
              value={filters.timeZone}
              onChange={(event) =>
                onFilterChange({
                  timeZone: event.target.value as ExportFilters['timeZone'],
                })
              }
              className={controlClass}
            >
              {EXPORT_TIME_ZONES.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={filterLabelClass}>Format</span>
            <select
              value={filters.format}
              onChange={(event) =>
                onFilterChange({
                  format: event.target.value as ExportFilters['format'],
                })
              }
              className={controlClass}
            >
              {EXPORT_FORMATS.map((format) => (
                <option key={format.id} value={format.id}>
                  {format.label} · .{format.extension}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-[248px] flex-1">
            <span className={filterLabelClass}>Timestamp source</span>
            <div className="mt-1 inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
              {EXPORT_TIME_MODES.map((mode) => {
                const active = mode.id === filters.timeMode
                return (
                  <button
                    key={mode.id}
                    type="button"
                    title={mode.hint}
                    aria-pressed={active}
                    onClick={() =>
                      onFilterChange({ timeMode: mode.id as ExportTimeMode })
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-medium transition ${
                      active
                        ? 'bg-white text-brand-800 shadow-sm ring-1 ring-inset ring-brand-200'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {mode.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 pb-0.5">
            <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-600">
              <input
                type="checkbox"
                checked={filters.includeHeaders}
                onChange={(event) =>
                  onFilterChange({ includeHeaders: event.target.checked })
                }
                className="h-3 w-3 rounded border-slate-300 accent-brand-700"
              />
              Column headers
            </label>
            <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-600">
              <input
                type="checkbox"
                checked={filters.includeAuditRefs}
                onChange={(event) =>
                  onFilterChange({ includeAuditRefs: event.target.checked })
                }
                className="h-3 w-3 rounded border-slate-300 accent-brand-700"
              />
              Audit references
            </label>
          </div>
        </div>

        <div className="mt-2 rounded-lg border border-brand-100 bg-brand-50/40 px-2 py-1.5">
          <div className="flex flex-wrap items-start justify-between gap-1.5">
            <div className="min-w-0">
              <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-brand-700">
                Prescribed column mapping
              </p>
              <p className="mt-0.5 text-[8px] text-slate-500">
                {columnMapping.profile.buyer} ·{' '}
                {columnMapping.profile.revision} ·{' '}
                {columnMapping.columns.length} fields ·{' '}
                {columnMapping.validation.ok ? (
                  <span className="font-medium text-emerald-600">
                    schema validated
                  </span>
                ) : (
                  <span className="font-medium text-rose-600">
                    {columnMapping.validation.errors.length} validation error
                    {columnMapping.validation.errors.length === 1 ? '' : 's'}
                  </span>
                )}
              </p>
            </div>
            <label className="shrink-0">
              <span className="sr-only">Prescribed column mapping</span>
              <select
                aria-label="Prescribed column mapping"
                value={filters.columnMappingId}
                onChange={(event) =>
                  onFilterChange({ columnMappingId: event.target.value })
                }
                className="h-7 w-48 rounded-md border border-slate-300 bg-white px-1.5 text-[10.5px] text-slate-700 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              >
                {mappingProfiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-1 flex flex-wrap gap-1">
            {columnMapping.columns.slice(0, 7).map((column) => (
              <span
                key={`${column.header}-${column.source}`}
                title={`Source: ${column.source}${column.required ? ' · required' : ''}${
                  column.transform && column.transform !== 'none'
                    ? ` · ${column.transform.replaceAll('_', ' ')}`
                    : ''
                }`}
                className="inline-flex max-w-[200px] items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[8px] ring-1 ring-inset ring-brand-100"
              >
                <span className="truncate font-mono font-semibold text-slate-700">
                  {column.header}
                </span>
                {column.header !== column.source && (
                  <span className="truncate text-slate-400">
                    ← {column.source}
                  </span>
                )}
              </span>
            ))}
            {columnMapping.columns.length > 7 && (
              <span className="inline-flex items-center rounded bg-white px-1.5 py-0.5 text-[8px] text-slate-500 ring-1 ring-inset ring-brand-100">
                +{columnMapping.columns.length - 7} more
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1 text-[8px] text-slate-500">
            <span className="rounded bg-white px-1 py-0.5 font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
              {columnMapping.rules.label}
            </span>
            <span>
              {columnMapping.rules.delimiter === '\t'
                ? 'TAB'
                : `“${columnMapping.rules.delimiter}”`}{' '}
              delimited
            </span>
            <span>· {columnMapping.rules.encoding}</span>
            <span>· date {columnMapping.rules.datePattern}</span>
            <span>· {columnMapping.rules.lineEnding}</span>
            {columnMapping.validation.omittedSources.length > 0 && (
              <span className="text-amber-700">
                · {columnMapping.validation.omittedSources.length} canonical
                field
                {columnMapping.validation.omittedSources.length === 1
                  ? ''
                  : 's'}{' '}
                omitted
              </span>
            )}
          </div>
        </div>

        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/60 px-2 py-1.5">
          <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
            Columns in this template ({preset.columns.length})
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {preset.columns.map((column) => (
              <span
                key={column}
                className="rounded bg-white px-1.5 py-0.5 text-[8.5px] text-slate-600 ring-1 ring-inset ring-slate-200"
              >
                {column}
              </span>
            ))}
          </div>
        </div>
      </section>

      <aside
        aria-label="Export preview"
        className="flex min-h-0 flex-col rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-semibold text-slate-800">
              Export preview
            </h2>
            <p className="text-[9.5px] text-slate-400">
              {preset.name} · {preset.columns.length} columns
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[8.5px] font-medium uppercase tracking-wide text-slate-500 ring-1 ring-inset ring-slate-200">
            Signed
          </span>
        </div>

        <div className="mt-2 flex items-end gap-2">
          <p className="text-[30px] font-semibold leading-none tracking-tight text-slate-900 tabular-nums">
            {preview.recordCount.toLocaleString('en-IN')}
          </p>
          <div className="pb-0.5">
            <p className="text-[10px] font-medium text-slate-600">
              records in scope
            </p>
            <p className="text-[9px] text-slate-400">
              {preview.excludedRecords > 0
                ? `${preview.excludedRecords} excluded by preset rules`
                : 'No preset exclusions'}
            </p>
          </div>
        </div>

        <p className="mt-1.5 text-[9.5px] leading-relaxed text-slate-500">
          {preview.scopeSummary}
        </p>

        <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5">
          <p className="truncate font-mono text-[10px] text-slate-700" title={preview.fileName}>
            {preview.fileName}
          </p>
          <p className="mt-0.5 flex items-center justify-between text-[8.5px] text-slate-400">
            <span>Estimated {formatExportSize(preview.estimatedBytes)}</span>
            <span>
              {filters.timeMode === 'raw' ? 'Raw RTC' : 'NTP'} ·{' '}
              {filters.timeZone === 'UTC' ? 'UTC' : 'IST'}
            </span>
          </p>
        </div>

        {preview.blockers.length > 0 && (
          <p className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[9.5px] leading-relaxed text-rose-700">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            <span>{preview.blockers.join(' ')}</span>
          </p>
        )}

        <div className="mt-1.5 min-h-0 flex-1 overflow-y-auto">
          <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
            Pre-flight checks
          </p>
          <ul className="mt-1 space-y-1">
            {preview.warnings.map((warning) => (
              <li
                key={warning.code}
                className={`flex items-start gap-1.5 rounded-md border px-2 py-1 text-[9px] leading-relaxed ${
                  warning.tone === 'danger'
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : warning.tone === 'warning'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-sky-200 bg-sky-50 text-sky-700'
                }`}
              >
                {warning.tone === 'info' ? (
                  <Info className="mt-0.5 h-3 w-3 shrink-0" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                )}
                <span>{warning.message}</span>
              </li>
            ))}
            {preview.warnings.length === 0 && (
              <li className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[9px] text-emerald-700">
                Scope is clean — no unmapped punches, flags or pending approvals.
              </li>
            )}
          </ul>
        </div>

        <div className="mt-2 border-t border-slate-100 pt-2">
          {canManage ? (
            <>
              <label
                htmlFor="export-reason"
                className="flex items-center justify-between text-[10px] font-medium text-slate-600"
              >
                <span>Audit reason</span>
                <span className="text-[8.5px] font-normal text-slate-400">
                  {reason.trim().length}/{MIN_REASON} min
                </span>
              </label>
              <textarea
                id="export-reason"
                value={reason}
                onChange={(event) => onReasonChange(event.target.value)}
                rows={2}
                placeholder="e.g. Payroll W1 draft for Finance review before the 18:00 cutoff."
                className="mt-1 w-full resize-none rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
              <button
                type="button"
                onClick={onGenerate}
                disabled={!canSubmit}
                className={`${primaryButtonClass} mt-1.5 w-full`}
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                {generating ? 'Generating artifact…' : 'Generate export'}
              </button>
              <p className="mt-1 text-[8.5px] leading-relaxed text-slate-400">
                Generation is recorded with your actor ID. Signed link expires in
                24 hours; downloads are mocked in this build.
              </p>
            </>
          ) : (
            <div className="flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[9.5px] leading-relaxed text-slate-500">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>
                Read-only · Super Admin or HR / Attendance Manager access is
                required to generate exports.
              </span>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
