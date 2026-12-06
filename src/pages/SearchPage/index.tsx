import { useCallback, useEffect, useMemo, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSavedJobsHydrate } from '../../hooks/useSavedJobsHydrate'
import { useTranslations } from '../../i18n'
import { EmptyState, Loading } from '../_components'
import { SearchEmptyState } from './components/SearchEmptyState'
import { SearchResultCard } from './components/SearchResultCard'
import { SearchResultsHeader } from './components/SearchResultsHeader'
import { SearchToolbar } from './components/SearchToolbar'
import { useSearchJobs } from './hooks/useSearchJobs'
import { getSearchParams, serializeSearchParams, type SearchFilterValues } from './utils/searchParams'
import './search-page.css'

export function SearchPage() {
  const { pages } = useTranslations()
  const home = pages.home
  const search = pages.search
  const location = useLocation()
  const navigate = useNavigate()
  const resultsRef = useRef<HTMLElement>(null)

  const params = useMemo(() => getSearchParams(location.search), [location.search])

  const { jobs, total, totalPages, loading, error, fieldOptions, isCandidateAuthenticated } = useSearchJobs(params)
  const locationOptions = home.hero.locationOptions

  const savedJobIds = useMemo(() => jobs.map((job) => job.id), [jobs])
  useSavedJobsHydrate(savedJobIds)

  const navigateWithParams = useCallback(
    (nextValues: SearchFilterValues) => {
      const qs = serializeSearchParams(nextValues)
      navigate(qs ? `/search?${qs}` : '/search')
    },
    [navigate],
  )

  const handleSortChange = useCallback(
    (sort: string) => {
      navigateWithParams({ ...params, sort, page: 1 })
    },
    [navigateWithParams, params],
  )

  useEffect(() => {
    const lastPage = Math.max(1, totalPages)
    if (!loading && !error && params.page > lastPage) {
      const qs = serializeSearchParams({ ...params, page: lastPage })
      navigate(qs ? '/search?' + qs : '/search', { replace: true })
    }
  }, [error, loading, navigate, params, totalPages])

  function changePage(page: number) {
    navigateWithParams({ ...params, page })
    resultsRef.current?.scrollIntoView({ block: 'start' })
  }

  const pageLabel = search.pagination.pageOf
    .replace('{{current}}', String(params.page))
    .replace('{{total}}', String(totalPages))

  return (
    <div className="search-page">
      <SearchToolbar
        categoryOptions={fieldOptions}
        content={search.toolbar}
        filterContent={search.filters}
        isAuthenticated={isCandidateAuthenticated}
        locationOptions={locationOptions}
        onSubmit={navigateWithParams}
        params={params}
      />

      <div className="search-layout search-layout--full">
        <section className="search-results search-motion" ref={resultsRef}>
          <SearchResultsHeader
            categoryOptions={fieldOptions}
            filters={search.filters}
            content={search.results}
            count={total}
            onSortChange={handleSortChange}
            params={params}
          />

          {loading ? (
            <div className="search-state">
              <Loading label={search.results.loading} />
            </div>
          ) : error ? (
            <div className="search-state">
              <EmptyState description={search.results.errorDescription} title={search.results.errorTitle} />
            </div>
          ) : jobs.length ? (
            <div className="search-result-list">
              {jobs.map((job) => (
                <SearchResultCard
                  job={job}
                  key={job.id}
                  labels={search.results}
                  locationLabel={search.filters.locationLabel}
                  salaryLabel={search.filters.salaryTitle}
                />
              ))}
            </div>
          ) : (
            <SearchEmptyState content={search.empty} />
          )}
          {!error && totalPages > 1 && (
            <nav aria-label={pageLabel} className="search-pagination">
              <button aria-label={search.pagination.previous} disabled={loading || params.page <= 1} onClick={() => changePage(params.page - 1)} type="button">
                <ChevronLeft aria-hidden="true" size={18} />
              </button>
              <span aria-live="polite">{pageLabel}</span>
              <button aria-label={search.pagination.next} disabled={loading || params.page >= totalPages} onClick={() => changePage(params.page + 1)} type="button">
                <ChevronRight aria-hidden="true" size={18} />
              </button>
            </nav>
          )}
        </section>
      </div>
    </div>
  )
}

export default SearchPage
