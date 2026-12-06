import type { SearchTranslations } from '../../../i18n/types'
import { SelectField } from '../../_components'
import type { SearchFilterValues } from '../utils/searchParams'

type SearchResultsHeaderProps = {
  content: SearchTranslations['results']
  filters: SearchTranslations['filters']
  categoryOptions: ReadonlyArray<{ label: string; value: string }>
  count: number
  params: SearchFilterValues
  onSortChange: (sort: string) => void
}

export function SearchResultsHeader({ content, filters, categoryOptions, count, params, onSortChange }: SearchResultsHeaderProps) {
  const activeValues = [
    params.keyword,
    params.location,
    categoryOptions.find((category) => category.value === params.category)?.label,
    params.myJobs === 'SAVED' ? filters.savedJobs : params.myJobs === 'APPLIED' ? filters.appliedJobs : '',
    ...Object.entries(filters.experienceOptions).filter(([key]) => params.experienceLevels.includes(key)).map(([, label]) => label),
    ...Object.entries(filters.salaryRangeOptions).filter(([key]) => params.salaryRanges.includes(key)).map(([, label]) => label),
    ...Object.entries(filters.employmentTypeOptions).filter(([key]) => params.employmentTypes.includes(key)).map(([, label]) => label),
    ...Object.entries(filters.workingTypeOptions).filter(([key]) => params.workingTypes.includes(key)).map(([, label]) => label),
  ].filter(Boolean)
  const countLabel = content.countLabel.replace('{{count}}', String(count))

  return (
    <div className="search-results-header">
      <div>
        <p>{activeValues.length ? activeValues.join(' / ') : content.emptyQuery}</p>
        <h2>{content.title}</h2>
        <span>{countLabel}</span>
      </div>

      <div className="search-sort-form">
        <SelectField
          label={content.sortLabel}
          name="sort"
          onChange={onSortChange}
          options={content.sortOptions}
          value={params.sort || 'relevance'}
        />
      </div>
    </div>
  )
}
