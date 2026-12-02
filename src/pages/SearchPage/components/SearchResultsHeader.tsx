import type { SearchTranslations } from '../../../i18n/types'
import { SelectField } from '../../_components'
import type { SearchFilterValues } from '../utils/searchParams'
import { getActiveSearchValues } from '../utils/searchParams'

type SearchResultsHeaderProps = {
  content: SearchTranslations['results']
  count: number
  params: SearchFilterValues
  onSortChange: (sort: string) => void
}

export function SearchResultsHeader({ content, count, params, onSortChange }: SearchResultsHeaderProps) {
  const activeValues = getActiveSearchValues(params)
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
