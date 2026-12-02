import type { SearchTranslations } from '../../../i18n/types'

type SearchPaginationProps = {
  content: SearchTranslations['results']['pagination']
  onPageChange: (page: number) => void
  page: number
  totalPages: number
}

function buildPageItems(page: number, totalPages: number): ReadonlyArray<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }

  const items: Array<number | 'ellipsis'> = [1]
  const start = Math.max(2, page - 1)
  const end = Math.min(totalPages - 1, page + 1)

  if (start > 2) {
    items.push('ellipsis')
  }

  for (let current = start; current <= end; current += 1) {
    items.push(current)
  }

  if (end < totalPages - 1) {
    items.push('ellipsis')
  }

  items.push(totalPages)
  return items
}

export function SearchPagination({
  content,
  onPageChange,
  page,
  totalPages,
}: SearchPaginationProps) {
  if (totalPages <= 1) {
    return null
  }

  const pageItems = buildPageItems(page, totalPages)
  const summaryLabel = content.pageLabel
    .replace('{{page}}', String(page))
    .replace('{{totalPages}}', String(totalPages))

  return (
    <nav aria-label={summaryLabel} className="search-pagination">
      <button
        className="search-pagination-nav"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        type="button"
      >
        {content.previous}
      </button>

      <div className="search-pagination-pages">
        {pageItems.map((item, index) =>
          item === 'ellipsis' ? (
            <span aria-hidden="true" className="search-pagination-ellipsis" key={`ellipsis-${index}`}>
              ...
            </span>
          ) : (
            <button
              aria-current={item === page ? 'page' : undefined}
              className={`search-pagination-page${item === page ? ' is-active' : ''}`}
              key={item}
              onClick={() => onPageChange(item)}
              type="button"
            >
              {item}
            </button>
          ),
        )}
      </div>

      <button
        className="search-pagination-nav"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        type="button"
      >
        {content.next}
      </button>
    </nav>
  )
}
