import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslations } from '../../i18n'
import { useSavedJobsHydrate } from '../../hooks/useSavedJobsHydrate'
import { EmptyState, Loading } from '../_components'
import { SearchEmptyState } from './components/SearchEmptyState'
import { SearchFilterPanel } from './components/SearchFilterPanel'
import { SearchPagination } from './components/SearchPagination'
import { SearchResultCard } from './components/SearchResultCard'
import { SearchResultsHeader } from './components/SearchResultsHeader'
import { SearchToolbar } from './components/SearchToolbar'
import { useSearchJobs } from './hooks/useSearchJobs'
import { getSearchParams, toUrlSearchParams, type SearchQueryParams } from './utils/searchParams'
import './search-page.css'

export function SearchPage() {
  const { pages } = useTranslations()
  const home = pages.home
  const search = pages.search

  const [urlSearchParams, setUrlSearchParams] = useSearchParams()
  const searchString = urlSearchParams.toString()
  const params = useMemo(() => getSearchParams(searchString), [searchString])

  const { jobs, total, page, totalPages, loading, error, fieldOptions } = useSearchJobs(params)
  const locationOptions = home.hero.locationOptions

  const savedJobIds = useMemo(() => jobs.map((job) => job.id), [jobs])
  useSavedJobsHydrate(savedJobIds)

  const updateParams = useCallback(
    (patch: Partial<SearchQueryParams>, resetPage = true) => {
      const next: SearchQueryParams = {
        ...params,
        ...patch,
        page: resetPage ? 1 : (patch.page ?? params.page),
      }
      setUrlSearchParams(toUrlSearchParams(next))
    },
    [params, setUrlSearchParams],
  )

  const handleSortChange = useCallback(
    (sort: string) => {
      updateParams({ sort }, true)
    },
    [updateParams],
  )

  const handlePageChange = useCallback(
    (nextPage: number) => {
      updateParams({ page: Math.max(1, nextPage) }, false)
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    },
    [updateParams],
  )

  return (
    <div className="search-page">
      <SearchToolbar
        content={search.toolbar}
        locationOptions={locationOptions}
        onUpdateParams={updateParams}
        params={params}
      />

      <div className="search-layout">
        <SearchFilterPanel
          content={search.filters}
          fieldOptions={fieldOptions}
          locationOptions={locationOptions}
          onUpdateParams={updateParams}
          params={params}
        />

        <section className="search-results search-motion">
          <SearchResultsHeader
            content={search.results}
            count={total}
            fieldOptions={fieldOptions}
            filtersContent={search.filters}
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
            <>
              <div className="search-result-list">
                {jobs.map((job) => (
                  <SearchResultCard job={job} key={job.id} labels={search.results} />
                ))}
              </div>
              <SearchPagination
                content={search.results.pagination}
                onPageChange={handlePageChange}
                page={page}
                totalPages={totalPages}
              />
            </>
          ) : (
            <SearchEmptyState content={search.empty} />
          )}
        </section>
      </div>
    </div>
  )
}

export default SearchPage
