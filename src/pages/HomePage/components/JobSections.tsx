import { useMemo, useState } from 'react'
import { MapPin } from 'lucide-react'
import type { HomeTranslations } from '../../../i18n/types'
import { DEFAULT_JOB_LOCATION } from '../../../services/job.service'
import type { JobCardView } from '../types'
import { HomeSectionState } from './HomeSectionState'
import { JobCard } from './JobCard'

type JobSectionsProps = {
  content: HomeTranslations['jobs']
  states: HomeTranslations['states']
  jobs: ReadonlyArray<JobCardView>
  loading: boolean
  error: unknown
}

type LocationOption = {
  label: string
  rawValue: string
}

function normalizeCityLabel(rawLocation: string) {
  return rawLocation
    .replace(/,\s*(viet\s*nam|vietnam)$/i, '')
    .trim()
}

function extractLocationOptions(jobs: ReadonlyArray<JobCardView>): LocationOption[] {
  const seen = new Map<string, LocationOption>()

  for (const job of jobs) {
    const raw = job.location
    if (!raw || raw === DEFAULT_JOB_LOCATION) continue

    const label = normalizeCityLabel(raw)
    const key = label.toLowerCase()
    if (!seen.has(key)) {
      seen.set(key, { label, rawValue: raw })
    }

    if (seen.size >= 6) {
      break
    }
  }

  return Array.from(seen.values())
}

export function JobSections({
  content,
  states,
  jobs,
  loading,
  error,
}: JobSectionsProps) {
  const [selectedLocation, setSelectedLocation] = useState('')

  const locationOptions = useMemo(() => extractLocationOptions(jobs), [jobs])

  const activeLocation = useMemo(() => {
    if (!selectedLocation) return ''
    return locationOptions.some((opt) => opt.label === selectedLocation) ? selectedLocation : ''
  }, [locationOptions, selectedLocation])

  const visibleJobs = useMemo(() => {
    const filtered = activeLocation
      ? jobs.filter((job) => normalizeCityLabel(job.location).toLowerCase() === activeLocation.toLowerCase())
      : jobs

    return filtered.slice(0, 9)
  }, [jobs, activeLocation])

  const isEmpty = !visibleJobs.length
  const showPlaceholder = loading || Boolean(error) || isEmpty

  return (
    <section className="home-section home-jobs-section" data-home-reveal>
      <div className="home-jobs-heading">
        <div className="home-jobs-title-group">
          <h2>{content.title}</h2>
          <p>{content.subtitle}</p>
        </div>

        <a className="home-section-more" href="/search">
          <span>{content.viewAll}</span>
          <span aria-hidden="true">→</span>
        </a>
      </div>

      {locationOptions.length > 0 ? (
        <div className="home-location-filter-row" role="group" aria-label={content.locationFilterLabel}>
          <span className="home-location-filter-label">{content.locationFilterLabel}</span>
          <button
            aria-pressed={activeLocation === ''}
            className={`home-location-pill${activeLocation === '' ? ' is-active' : ''}`}
            onClick={() => setSelectedLocation('')}
            type="button"
          >
            {content.allLocations}
          </button>
          {locationOptions.map((option) => {
            const isActive = activeLocation === option.label
            return (
              <button
                aria-pressed={isActive}
                className={`home-location-pill${isActive ? ' is-active' : ''}`}
                key={option.label}
                onClick={() => setSelectedLocation(option.label)}
                type="button"
              >
                <MapPin aria-hidden="true" size={13} />
                <span>{option.label}</span>
              </button>
            )
          })}
        </div>
      ) : null}

      {showPlaceholder ? (
        <HomeSectionState error={error} isEmpty={isEmpty} loading={loading} states={states} />
      ) : (
        <div className="home-card-grid">
          {visibleJobs.map((job) => (
            <JobCard
              job={job}
              key={job.id}
              labels={{
                loginAriaLabel: content.saveLabel,
                saveAriaLabel: content.saveLabel,
                savedAriaLabel: content.saveLabel,
              }}
            />
          ))}
        </div>
      )}
    </section>
  )
}
