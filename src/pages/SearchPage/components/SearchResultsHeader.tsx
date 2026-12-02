import type { SearchTranslations } from '../../../i18n/types'
import { SelectField } from '../../_components'
import type { SearchFieldOption } from '../hooks/useSearchJobs'
import type { SearchQueryParams } from '../utils/searchParams'
import { getActiveSearchLabels } from '../utils/searchParams'

type SearchResultsHeaderProps = {
  content: SearchTranslations['results']
  count: number
  fieldOptions: ReadonlyArray<SearchFieldOption>
  filtersContent: SearchTranslations['filters']
  onSortChange: (sort: string) => void
  params: SearchQueryParams
}

export function SearchResultsHeader({
  content,
  count,
  fieldOptions,
  filtersContent,
  onSortChange,
  params,
}: SearchResultsHeaderProps) {
  const activeLabels = getActiveSearchLabels(params, {
    fieldOptions,
    levelOptions: filtersContent.levelOptions,
    salaryOptions: filtersContent.salaryOptions,
    workModeOptions: filtersContent.workModeOptions,
  })
  const countLabel = content.countLabel.replace('{{count}}', String(count))

  return (
    <div className="search-results-header">
      <div>
        <p>{activeLabels.length ? activeLabels.join(' / ') : content.emptyQuery}</p>
        <h2>{content.title}</h2>
        <span>{countLabel}</span>
      </div>

      <div className="search-sort-form">
        <SelectField
          label={content.sortLabel}
          name="sort"
          onChange={onSortChange}
          options={content.sortOptions}
          value={params.sort || content.sortOptions[0]?.value || 'relevance'}
        />
      </div>
    </div>
  )
}
