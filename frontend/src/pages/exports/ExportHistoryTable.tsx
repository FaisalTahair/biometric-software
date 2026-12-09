import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  SearchX,
} from 'lucide-react'

import { formatClock, formatDateLabel, formatElapsed } from '@/api'
import type { ExportArtifact } from '@/api'

import { iconButtonClass } from './exportStyles'
import { EXPORT_STATUS_META, FORMAT_META, TIME_MODE_LABEL } from './exportMeta'

function pageItems(current: number, count: number): Array<number | 'gap'> {
  if (count <= 7) {
    return Array.from({ length: count }, (_, index) => index + 1)
  }
  if (current <= 4) return [1, 2, 3, 4, 5, 'gap', count]
  if (current >= count - 3) {
    return [1, 'gap', count - 4, count - 3, count - 2, count - 1, count]
  }
  return [1, 'gap', current - 1, current, current + 1, 'gap', count]
}

interface HistoryPaginationProps {
  page: number
  pageCount: number
  from: number
  to: number
  total: number
  onPageChange: (page: number) => void
}

function HistoryPagination({
  page,
  pageCount,
  from,
  to,
  total,
  onPageChange,
}: HistoryPaginationProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-1.5">
      <p className="text-[10px] text-slate-500">
        Showing{' '}
        <span className="font-medium tabular-nums text-slate-700">
          {from}–{to}
        </span>{' '}
        of <span className="font-medium tabular-nums text-slate-700">{total}</span>{' '}
        artifacts
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className={iconButtonClass}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        {pageItems(page, pageCount).map((item, index) =>
          item === 'gap' ? (
            <span
              key={`gap-${index}`}
              aria-hidden="true"
              className="px-1 text-[10px] text-slate-400"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={item === page ? 'page' : undefined}
              aria-label={`Page ${item}`}
              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md border px-1 text-[10px] font-medium tabular-nums transition ${
                item === page
                  ? 'border-brand-200 bg-brand-50 text-brand-800'
                  : 'border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-700'
              }`}
            >
              {item}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          aria-label="Next page"
          className={iconButtonClass}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

interface ExportHistoryTableProps {
  rows: readonly ExportArtifact[]
  loading: boolean
  page: number
  pageCount: number
  from: number
  to: number
  total: number
  onPageChange: (page: number) => void
  onDownload: (artifact: ExportArtifact) => void
}

export function ExportHistoryTable({
  rows,
  loading,
  page,
  pageCount,
  from,
  to,
  total,
  onPageChange,
  onDownload,
}: ExportHistoryTableProps) {
  return (
    <section
      aria-label="Recent export artifacts"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
        <div>
          <h2 className="text-[13px] font-semibold text-slate-800">
            Recent export artifacts
          </h2>
          <p className="text-[9.5px] text-slate-400">
            Signed downloads · retained 24 hours on the LAN node
          </p>
        </div>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9px] text-slate-500">
          Immutable audit refs
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[9px] font-semibold uppercase tracking-[0.06em] text-slate-400">
              <th scope="col" className="px-3 py-1.5">
                Artifact
              </th>
              <th scope="col" className="px-2 py-1.5">
                Format
              </th>
              <th scope="col" className="px-2 py-1.5">
                Scope
              </th>
              <th scope="col" className="px-2 py-1.5 text-right">
                Records
              </th>
              <th scope="col" className="px-2 py-1.5 text-right">
                Size
              </th>
              <th scope="col" className="px-2 py-1.5">
                Requested by
              </th>
              <th scope="col" className="px-2 py-1.5">
                Created
              </th>
              <th scope="col" className="px-2 py-1.5">
                Status
              </th>
              <th scope="col" className="px-2 py-1.5 text-right">
                <span className="sr-only">Download</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading &&
              Array.from({ length: 4 }).map((_, index) => (
                <tr key={`skeleton-${index}`} className="animate-pulse">
                  {Array.from({ length: 9 }).map((__, cell) => (
                    <td key={cell} className="px-2 py-2">
                      <div className="h-2.5 rounded bg-slate-100" />
                    </td>
                  ))}
                </tr>
              ))}

            {!loading &&
              rows.map((artifact) => {
                const format = FORMAT_META[artifact.format]
                const status = EXPORT_STATUS_META[artifact.status]
                return (
                  <tr
                    key={artifact.id}
                    className="align-top transition hover:bg-slate-50/70"
                  >
                    <td className="max-w-[220px] px-3 py-1.5">
                      <div className="flex items-start gap-1.5">
                        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
                        <div className="min-w-0">
                          <p
                            className="truncate font-mono text-[10.5px] text-slate-700"
                            title={artifact.fileName}
                          >
                            {artifact.fileName}
                          </p>
                          <p className="truncate text-[8.5px] text-slate-400">
                            {artifact.auditRef} · {artifact.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 text-[8.5px] font-semibold uppercase ring-1 ring-inset ${format.chip}`}
                      >
                        {format.label}
                      </span>
                      <p className="mt-0.5 text-[8.5px] text-slate-400">
                        {TIME_MODE_LABEL[artifact.timeMode]} ·{' '}
                        {artifact.timeZone === 'UTC' ? 'UTC' : 'IST'}
                      </p>
                    </td>
                    <td className="max-w-[180px] px-2 py-1.5">
                      <p
                        className="truncate text-[10px] text-slate-600"
                        title={artifact.scopeSummary}
                      >
                        {artifact.scopeSummary}
                      </p>
                      <p
                        className="truncate text-[8.5px] text-slate-400"
                        title={artifact.reason}
                      >
                        {artifact.reason}
                      </p>
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-[10.5px] tabular-nums text-slate-700">
                      {artifact.recordCount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-[10px] tabular-nums text-slate-500">
                      {artifact.sizeBytes > 0
                        ? `${(artifact.sizeBytes / 1024).toFixed(1)} KB`
                        : '—'}
                    </td>
                    <td className="max-w-[130px] px-2 py-1.5">
                      <p className="truncate text-[10px] text-slate-600">
                        {artifact.requestedBy}
                      </p>
                    </td>
                    <td className="px-2 py-1.5">
                      <p className="font-mono text-[10px] tabular-nums text-slate-600">
                        {formatClock(artifact.createdAtUtc)} IST
                      </p>
                      <p className="text-[8.5px] text-slate-400">
                        {formatDateLabel(artifact.createdAtUtc)} ·{' '}
                        {formatElapsed(artifact.createdAtUtc)}
                      </p>
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[8.5px] font-medium ring-1 ring-inset ${status.chip}`}
                      >
                        <span className={`h-1 w-1 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>
                      {artifact.status === 'failed' && artifact.errorMessage && (
                        <p className="mt-0.5 max-w-[170px] text-[8px] leading-snug text-rose-600">
                          {artifact.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => onDownload(artifact)}
                        disabled={artifact.status !== 'ready'}
                        aria-label={`Download ${artifact.fileName}`}
                        title={
                          artifact.status === 'ready'
                            ? 'Download signed artifact'
                            : 'Artifact failed — regenerate to download'
                        }
                        className={iconButtonClass}
                      >
                        <Download className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                )
              })}

            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center">
                  <SearchX className="mx-auto h-5 w-5 text-slate-300" />
                  <p className="mt-1 text-[11px] font-medium text-slate-600">
                    No export artifacts yet
                  </p>
                  <p className="text-[9.5px] text-slate-400">
                    Generate an export above to create the first signed artifact.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {!loading && rows.length > 0 && (
        <HistoryPagination
          page={page}
          pageCount={pageCount}
          from={from}
          to={to}
          total={total}
          onPageChange={onPageChange}
        />
      )}
    </section>
  )
}
