import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { HomeTranslations } from '../../../i18n/types'
import { SelectField } from '../../_components'
import { emptySearchParams, serializeSearchParams } from '../../SearchPage/utils/searchParams'

type JobSearchBarProps = {
  content: HomeTranslations['hero']
  locationOptions?: ReadonlyArray<string>
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

function LocationIcon() {
  return (
    <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M12 21s7-4.5 7-11a7 7 0 1 0-14 0c0 6.5 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2" />
    </svg>
  )
}

type QuickFilterKey = 'remote' | 'hybrid' | 'senior' | 'salary25'

const QUICK_FILTER_KEYS = ['remote', 'hybrid', 'senior', 'salary25'] as const

export function JobSearchBar({ content, locationOptions }: JobSearchBarProps) {
  const navigate = useNavigate()
  const [keyword, setKeyword] = useState('')
  const [location, setLocation] = useState('')
  const [activeFilters, setActiveFilters] = useState<ReadonlySet<QuickFilterKey>>(() => new Set())
  const effectiveLocationOptions = locationOptions?.length ? locationOptions : content.locationOptions

  function toggleFilter(key: QuickFilterKey) {
    setActiveFilters((current) => {
      const next = new Set(current)

      if (next.has(key)) {
        next.delete(key)
      } else {
        if (key === 'remote') next.delete('hybrid')
        if (key === 'hybrid') next.delete('remote')
        next.add(key)
      }

      return next
    })
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = serializeSearchParams({
      ...emptySearchParams,
      keyword,
      location,
      workingTypes: activeFilters.has('remote') ? ['REMOTE'] : activeFilters.has('hybrid') ? ['HYBRID'] : [],
      experienceLevels: activeFilters.has('senior') ? ['SENIOR'] : [],
      salaryRanges: activeFilters.has('salary25') ? ['FROM_25M'] : [],
    })
    navigate(query ? '/search?' + query : '/search')
  }

  return (
    <div className="job-search-shell">
      <form className="job-search-bar" onSubmit={submitSearch}>
        <div className="job-search-fields">
          <label className="job-search-field job-search-field-main">
            <span>{content.keywordLabel}</span>
            <span className="job-search-input-row">
              <SearchIcon />
              <input
                autoComplete="off"
                id="home-job-keyword"
                name="keyword"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder={content.keywordPlaceholder}
                type="search"
                value={keyword}
              />
            </span>
          </label>

          <div className="job-search-location-field">
            <span className="job-search-location-label">{content.locationLabel}</span>
            <SelectField
              className="job-search-select-field"
              hideLabel
              icon={<LocationIcon />}
              id="home-job-location"
              label={content.locationLabel}
              name="location"
              onChange={setLocation}
              options={[
                { label: content.locationPlaceholder, value: '' },
                ...effectiveLocationOptions.map((option) => ({ label: option, value: option })),
              ]}
              value={location}
            />
          </div>

          <button className="job-search-submit" type="submit">
            <SearchIcon />
            <span>{content.submit}</span>
          </button>
        </div>

        <div className="job-search-chips" aria-label={content.filterLabel}>
          {QUICK_FILTER_KEYS.map((key) => {
            const isActive = activeFilters.has(key)

            return (
              <button
                aria-pressed={isActive}
                className={`job-search-chip${isActive ? ' is-active' : ''}`}
                key={key}
                onClick={() => toggleFilter(key)}
                type="button"
              >
                {content.quickFilters[key]}
              </button>
            )
          })}
        </div>
      </form>
    </div>
  )
}
