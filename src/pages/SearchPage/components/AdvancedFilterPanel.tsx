import type { SearchTranslations } from '../../../i18n/types'
import type { SearchFilterValues } from '../utils/searchParams'

type OptionItem = {
  value: string
  label: string
}

type AdvancedFilterPanelProps = {
  id: string
  isOpen: boolean
  content: SearchTranslations['filters']
  values: SearchFilterValues
  categoryOptions: ReadonlyArray<OptionItem>
  isAuthenticated: boolean
  onChange: (patch: Partial<SearchFilterValues>) => void
  onClear: () => void
  onApply: () => void
}

function toggleArrayValue(current: string[], target: string): string[] {
  return current.includes(target)
    ? current.filter((item) => item !== target)
    : [...current, target]
}

export function AdvancedFilterPanel({
  id,
  isOpen,
  content,
  values,
  categoryOptions,
  isAuthenticated,
  onChange,
  onClear,
  onApply,
}: AdvancedFilterPanelProps) {
  const experienceOptions: OptionItem[] = [
    { value: 'INTERN', label: content.experienceOptions.INTERN },
    { value: 'UNDER_1_YEAR', label: content.experienceOptions.UNDER_1_YEAR },
    { value: '1_3_YEARS', label: content.experienceOptions['1_3_YEARS'] },
    { value: '3_5_YEARS', label: content.experienceOptions['3_5_YEARS'] },
    { value: 'OVER_5_YEARS', label: content.experienceOptions.OVER_5_YEARS },
    { value: 'SENIOR', label: content.experienceOptions.SENIOR },
  ]

  const salaryOptions: OptionItem[] = [
    { value: 'UNDER_10M', label: content.salaryRangeOptions.UNDER_10M },
    { value: '10M_20M', label: content.salaryRangeOptions['10M_20M'] },
    { value: '20M_30M', label: content.salaryRangeOptions['20M_30M'] },
    { value: '30M_50M', label: content.salaryRangeOptions['30M_50M'] },
    { value: 'OVER_50M', label: content.salaryRangeOptions.OVER_50M },
    { value: 'FROM_25M', label: content.salaryRangeOptions.FROM_25M },
    { value: 'NEGOTIABLE', label: content.salaryRangeOptions.NEGOTIABLE },
  ]

  const employmentTypeOptions: OptionItem[] = [
    { value: 'FULL_TIME', label: content.employmentTypeOptions.FULL_TIME },
    { value: 'PART_TIME', label: content.employmentTypeOptions.PART_TIME },
    { value: 'CONTRACT', label: content.employmentTypeOptions.CONTRACT },
  ]

  const workingTypeOptions: OptionItem[] = [
    { value: 'ONSITE', label: content.workingTypeOptions.ONSITE },
    { value: 'HYBRID', label: content.workingTypeOptions.HYBRID },
    { value: 'REMOTE', label: content.workingTypeOptions.REMOTE },
  ]

  return (
    <div
      aria-hidden={!isOpen}
      className="search-advanced-wrapper"
      id={id}
      inert={!isOpen}
    >
      <div
        aria-label={content.advancedToggle}
        className="search-advanced-panel"
        role="region"
      >
        <div className="search-advanced-panel__inner">
          <div className="search-advanced-panel__grid">
            <fieldset className="search-advanced-panel__col">
              <legend>{content.experienceTitle}</legend>
              <label className={`search-check-item${values.experienceLevels.length === 0 ? ' is-all-active' : ''}`}>
                <input
                  checked={values.experienceLevels.length === 0}
                  onChange={() => onChange({ experienceLevels: [] })}
                  type="checkbox"
                />
                <span>{content.allExperience}</span>
              </label>
              {experienceOptions.map((opt) => (
                <label className="search-check-item" key={opt.value}>
                  <input
                    checked={values.experienceLevels.includes(opt.value)}
                    onChange={() =>
                      onChange({
                        experienceLevels: toggleArrayValue(values.experienceLevels, opt.value),
                      })
                    }
                    type="checkbox"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </fieldset>

            <fieldset className="search-advanced-panel__col">
              <legend>{content.salaryTitle}</legend>
              <label className={`search-check-item${values.salaryRanges.length === 0 ? ' is-all-active' : ''}`}>
                <input
                  checked={values.salaryRanges.length === 0}
                  onChange={() => onChange({ salaryRanges: [] })}
                  type="checkbox"
                />
                <span>{content.allSalary}</span>
              </label>
              {salaryOptions.map((opt) => (
                <label className="search-check-item" key={opt.value}>
                  <input
                    checked={values.salaryRanges.includes(opt.value)}
                    onChange={() =>
                      onChange({
                        salaryRanges: toggleArrayValue(values.salaryRanges, opt.value),
                      })
                    }
                    type="checkbox"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </fieldset>

            <fieldset className="search-advanced-panel__col">
              <legend>{content.employmentTypeTitle}</legend>
              <label className={`search-check-item${values.employmentTypes.length === 0 ? ' is-all-active' : ''}`}>
                <input
                  checked={values.employmentTypes.length === 0}
                  onChange={() => onChange({ employmentTypes: [] })}
                  type="checkbox"
                />
                <span>{content.allEmploymentType}</span>
              </label>
              {employmentTypeOptions.map((opt) => (
                <label className="search-check-item" key={opt.value}>
                  <input
                    checked={values.employmentTypes.includes(opt.value)}
                    onChange={() =>
                      onChange({
                        employmentTypes: toggleArrayValue(values.employmentTypes, opt.value),
                      })
                    }
                    type="checkbox"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </fieldset>

            <fieldset className="search-advanced-panel__col">
              <legend>{content.workingTypeTitle}</legend>
              <label className={`search-check-item${values.workingTypes.length === 0 ? ' is-all-active' : ''}`}>
                <input
                  checked={values.workingTypes.length === 0}
                  onChange={() => onChange({ workingTypes: [] })}
                  type="checkbox"
                />
                <span>{content.allWorkingType}</span>
              </label>
              {workingTypeOptions.map((opt) => (
                <label className="search-check-item" key={opt.value}>
                  <input
                    checked={values.workingTypes.includes(opt.value)}
                    onChange={() =>
                      onChange({
                        workingTypes: toggleArrayValue(values.workingTypes, opt.value),
                      })
                    }
                    type="checkbox"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </fieldset>

            <fieldset className="search-advanced-panel__col">
              {isAuthenticated ? (
                <>
                  <legend>{content.myJobsTitle}</legend>
                  <label className={`search-check-item${!values.myJobs ? ' is-all-active' : ''}`}>
                    <input
                      checked={!values.myJobs}
                      onChange={() => onChange({ myJobs: '' })}
                      type="checkbox"
                    />
                    <span>{content.allMyJobs}</span>
                  </label>
                  <label className="search-check-item">
                    <input
                      checked={values.myJobs === 'SAVED'}
                      onChange={() =>
                        onChange({ myJobs: values.myJobs === 'SAVED' ? '' : 'SAVED' })
                      }
                      type="checkbox"
                    />
                    <span>{content.savedJobs}</span>
                  </label>
                  <label className="search-check-item">
                    <input
                      checked={values.myJobs === 'APPLIED'}
                      onChange={() =>
                        onChange({ myJobs: values.myJobs === 'APPLIED' ? '' : 'APPLIED' })
                      }
                      type="checkbox"
                    />
                    <span>{content.appliedJobs}</span>
                  </label>
                </>
              ) : (
                <>
                  <legend>{content.categoryTitle}</legend>
                  <label className={`search-check-item${!values.category ? ' is-all-active' : ''}`}>
                    <input
                      checked={!values.category}
                      onChange={() => onChange({ category: '' })}
                      type="checkbox"
                    />
                    <span>{content.allCategories}</span>
                  </label>
                  {categoryOptions.map((cat) => (
                    <label className="search-check-item" key={cat.value}>
                      <input
                        checked={values.category === cat.value}
                        onChange={() =>
                          onChange({ category: values.category === cat.value ? '' : cat.value })
                        }
                        type="checkbox"
                      />
                      <span>{cat.label}</span>
                    </label>
                  ))}
                </>
              )}
            </fieldset>
          </div>

          <div className="search-advanced-panel__footer">
            <button className="search-btn search-btn--ghost" onClick={onClear} type="button">
              {content.clearAll}
            </button>
            <button className="search-btn search-btn--primary" onClick={onApply} type="button">
              {content.apply}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
