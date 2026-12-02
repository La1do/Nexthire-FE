import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { SearchTranslations } from '../../../i18n/types'
import { SelectField } from '../../_components'
import type { SearchFieldOption } from '../hooks/useSearchJobs'
import type { SearchQueryParams } from '../utils/searchParams'

type SearchFilterPanelProps = {
  content: SearchTranslations['filters']
  fieldOptions: ReadonlyArray<SearchFieldOption>
  locationOptions: ReadonlyArray<string>
  onUpdateParams: (patch: Partial<SearchQueryParams>) => void
  params: SearchQueryParams
}

export function SearchFilterPanel({
  content,
  fieldOptions,
  locationOptions,
  onUpdateParams,
  params,
}: SearchFilterPanelProps) {
  const [location, setLocation] = useState(params.location)
  const [field, setField] = useState(params.field)
  const [workMode, setWorkMode] = useState(params.workMode)
  const [level, setLevel] = useState(params.level)
  const [salary, setSalary] = useState(params.salary)

  useEffect(() => {
    setLocation(params.location)
    setField(params.field)
    setWorkMode(params.workMode)
    setLevel(params.level)
    setSalary(params.salary)
  }, [params.field, params.level, params.location, params.salary, params.workMode])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onUpdateParams({ field, level, location, salary, workMode })
  }

  return (
    <aside className="search-filter-panel search-motion">
      <div className="search-filter-heading">
        <h2>{content.title}</h2>
        <p>{content.description}</p>
      </div>

      <form className="search-filter-form" onSubmit={handleSubmit}>
        <SelectField
          label={content.locationLabel}
          name="location"
          onChange={setLocation}
          options={[
            { label: content.allOption, value: '' },
            ...locationOptions.map((item) => ({ label: item, value: item })),
          ]}
          value={location}
        />

        <SelectField
          label={content.fieldLabel}
          name="field"
          onChange={setField}
          options={[
            { label: content.allOption, value: '' },
            ...fieldOptions,
          ]}
          value={field}
        />

        <SelectField
          label={content.workModeLabel}
          name="workMode"
          onChange={setWorkMode}
          options={[
            { label: content.allOption, value: '' },
            ...content.workModeOptions,
          ]}
          value={workMode}
        />

        <SelectField
          label={content.levelLabel}
          name="level"
          onChange={setLevel}
          options={[
            { label: content.allOption, value: '' },
            ...content.levelOptions,
          ]}
          value={level}
        />

        <SelectField
          label={content.salaryLabel}
          name="salary"
          onChange={setSalary}
          options={[
            { label: content.allOption, value: '' },
            ...content.salaryOptions,
          ]}
          value={salary}
        />

        <div className="search-filter-actions">
          <Link to="/search">{content.clear}</Link>
          <button type="submit">{content.apply}</button>
        </div>
      </form>
    </aside>
  )
}
