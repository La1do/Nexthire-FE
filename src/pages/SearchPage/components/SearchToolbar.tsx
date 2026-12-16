import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { ChevronDown, MapPin, Search, SlidersHorizontal, X } from 'lucide-react'
import type { SearchTranslations } from '../../../i18n/types'
import { SelectField } from '../../_components'
import type { SearchFieldOption } from '../hooks/useSearchJobs'
import { countActiveAdvancedFilters, emptySearchParams, type SearchFilterValues } from '../utils/searchParams'
import { AdvancedFilterPanel } from './AdvancedFilterPanel'

type SearchToolbarProps = {
  content: SearchTranslations['toolbar']
  filterContent: SearchTranslations['filters']
  locationOptions: ReadonlyArray<string>
  categoryOptions: ReadonlyArray<SearchFieldOption>
  isAuthenticated: boolean
  params: SearchFilterValues
  onSubmit: (nextValues: SearchFilterValues) => void
}

export function SearchToolbar({
  content,
  filterContent,
  locationOptions,
  categoryOptions,
  isAuthenticated,
  params,
  onSubmit,
}: SearchToolbarProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState<SearchFilterValues>(params)
  const shellRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  useEffect(() => {
    setDraft(params)
  }, [params])

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: MouseEvent) => {
      if (shellRef.current && !shellRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const locationSelectOptions = useMemo(
    () => [
      { label: content.locationPlaceholder, value: '' },
      ...locationOptions.map((location) => ({ label: location, value: location })),
    ],
    [content.locationPlaceholder, locationOptions],
  )

  const activeCount = countActiveAdvancedFilters(draft)

  const handlePatch = (patch: Partial<SearchFilterValues>) => {
    setDraft((prev) => ({ ...prev, ...patch, page: 1 }))
  }

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsOpen(false)
    onSubmit({ ...draft, page: 1 })
  }

  const handleApply = () => {
    setIsOpen(false)
    onSubmit({ ...draft, page: 1 })
  }

  const handleClearFilters = () => {
    const cleared: SearchFilterValues = {
      ...emptySearchParams,
      keyword: draft.keyword,
      keywordMatch: draft.keywordMatch,
      location: draft.location,
      sort: draft.sort,
      page: 1,
    }
    setDraft(cleared)
    setIsOpen(false)
    onSubmit(cleared)
  }

  return (
    <section className="search-toolbar search-motion">
      <div className="search-toolbar__intro">
        <h1>{content.title}</h1>
        <p>{content.description}</p>
      </div>

      <div className={`search-bar-shell${isOpen ? ' is-expanded' : ''}`} ref={shellRef}>
        <form className="search-unified-bar" onSubmit={handleFormSubmit}>
          <label className="search-unified-bar__field search-unified-bar__field--keyword">
            <Search aria-hidden="true" className="search-unified-bar__icon" />
            <span className="search-sr-only">{content.keywordLabel}</span>
            <input
              autoComplete="off"
              onChange={(e) => handlePatch({ keyword: e.target.value, keywordMatch: e.target.value.includes('|') ? draft.keywordMatch : undefined })}
              placeholder={content.keywordPlaceholder}
              type="text"
              value={draft.keyword}
            />
            {draft.keyword ? (
              <button
                aria-label={content.clearKeyword}
                className="search-unified-bar__clear"
                onClick={() => handlePatch({ keyword: '', keywordMatch: undefined })}
                type="button"
              >
                <X size={15} />
              </button>
            ) : null}
          </label>

          <div
            className="search-unified-bar__field search-unified-bar__field--location"
            onPointerDownCapture={() => setIsOpen(false)}
          >
            <SelectField
              className={`search-location-select${draft.location ? '' : ' is-placeholder'}`}
              compact
              hideLabel
              icon={<MapPin aria-hidden="true" className="search-unified-bar__icon" />}
              label={content.locationLabel}
              menuClassName="search-location-select__menu"
              onChange={(value) => handlePatch({ location: value })}
              options={locationSelectOptions}
              placeholder={content.locationPlaceholder}
              value={draft.location}
            />
          </div>

          <button
            aria-controls={panelId}
            aria-expanded={isOpen}
            className={`search-unified-bar__filter-toggle${isOpen ? ' is-open' : ''}`}
            onClick={() => setIsOpen((prev) => !prev)}
            type="button"
          >
            <SlidersHorizontal aria-hidden="true" size={16} />
            <span>{content.advancedToggle}</span>
            {activeCount > 0 ? (
              <span className="search-unified-bar__badge">{activeCount}</span>
            ) : null}
            <ChevronDown
              aria-hidden="true"
              className={`search-unified-bar__chevron${isOpen ? ' is-open' : ''}`}
              size={16}
            />
          </button>

          <button className="search-unified-bar__submit" type="submit">
            {content.submit}
          </button>
        </form>

        <AdvancedFilterPanel
          categoryOptions={categoryOptions}
          content={filterContent}
          id={panelId}
          isAuthenticated={isAuthenticated}
          isOpen={isOpen}
          onApply={handleApply}
          onChange={handlePatch}
          onClear={handleClearFilters}
          values={draft}
        />
      </div>
    </section>
  )
}
