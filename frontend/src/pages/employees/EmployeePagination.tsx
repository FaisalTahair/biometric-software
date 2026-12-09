import { ChevronLeft, ChevronRight } from 'lucide-react'

import { iconButtonClass } from './employeeStyles'

function pageItems(current: number, count: number): Array<number | 'gap'> {
  if (count <= 7) {
    return Array.from({ length: count }, (_, index) => index + 1)
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, 'gap', count]
  }
  if (current >= count - 3) {
    return [1, 'gap', count - 4, count - 3, count - 2, count - 1, count]
  }
  return [1, 'gap', current - 1, current, current + 1, 'gap', count]
}

interface EmployeePaginationProps {
  page: number
  pageCount: number
  from: number
  to: number
  total: number
  filtered: boolean
  onPageChange: (page: number) => void
}

export function EmployeePagination({
  page,
  pageCount,
  from,
  to,
  total,
  filtered,
  onPageChange,
}: EmployeePaginationProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2">
      <p className="text-[10.5px] text-slate-500">
        Showing{' '}
        <span className="font-medium tabular-nums text-slate-700">
          {from}–{to}
        </span>{' '}
        of <span className="font-medium tabular-nums text-slate-700">{total}</span>{' '}
        employees{filtered && <span className="text-slate-400"> · filtered</span>}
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
              className="px-1 text-[10.5px] text-slate-400"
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
              className={`inline-flex h-7 min-w-7 items-center justify-center rounded-md border px-1 text-[10.5px] font-medium tabular-nums transition ${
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
