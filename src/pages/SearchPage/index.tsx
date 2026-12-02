import { useCallback, useMemo } from 'react'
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

  const params = useMemo(() => getSearchParams(location.search), [location.search])

  const { jobs, total, loading, error, fieldOptions, isCandidateAuthenticated } = useSearchJobs(params)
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
        <section className="search-results search-motion">
          <SearchResultsHeader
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
                <SearchResultCard job={job} key={job.id} labels={search.results} />
              ))}
            </div>
          ) : (
            <SearchEmptyState content={search.empty} />
          )}
        </section>
      </div>
    </div>
  )
}

export default SearchPage
