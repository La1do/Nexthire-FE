import { useEffect, useState, type FormEvent } from 'react'
import type { SearchTranslations } from '../../../i18n/types'
import { SelectField } from '../../_components'
import type { SearchQueryParams } from '../utils/searchParams'

type SearchToolbarProps = {
  content: SearchTranslations['toolbar']
  locationOptions: ReadonlyArray<string>
  onUpdateParams: (patch: Partial<SearchQueryParams>) => void
  params: SearchQueryParams
}

export function SearchToolbar({ content, locationOptions, onUpdateParams, params }: SearchToolbarProps) {
  const [keyword, setKeyword] = useState(params.keyword)
  const [location, setLocation] = useState(params.location)

  useEffect(() => {
    setKeyword(params.keyword)
    setLocation(params.location)
  }, [params.keyword, params.location])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onUpdateParams({ keyword, location })
  }

  return (
    <section className="search-toolbar search-motion">
      <div>
        <h1>{content.title}</h1>
        <p>{content.description}</p>
      </div>

      <form className="search-toolbar-form" onSubmit={handleSubmit}>
        <label>
          <span>{content.keywordLabel}</span>
          <input
            autoComplete="off"
            name="keyword"
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={content.keywordPlaceholder}
            type="search"
            value={keyword}
          />
        </label>

        <SelectField
          label={content.locationLabel}
          name="location"
          onChange={setLocation}
          options={[
            { label: content.locationPlaceholder, value: '' },
            ...locationOptions.map((item) => ({ label: item, value: item })),
          ]}
          value={location}
        />

        <button type="submit">{content.submit}</button>
      </form>
    </section>
  )
}
