import { useMemo, useState } from 'react'
import {
  Building2,
  CheckCircle2,
  Laptop,
  MapPin,
  RotateCcw,
  Search,
} from 'lucide-react'
import { useAsync } from '../../hooks/useAsync'
import { useLocale, useTranslations } from '../../i18n'
import type { CompaniesSort } from '../../i18n/types'
import { DEFAULT_JOB_LOCATION, jobService } from '../../services/job.service'
import type {
  JobWorkingType,
  PublicFeaturedCompany,
  PublicJobListItem,
} from '../../types/job.types'
import { Button, CompanyLogoMark, SelectField } from '../_components'
import { createCompanyDetailHrefById, createJobDetailHrefById } from '../_utils/jobRoutes'
import { formatPostedAt, formatSalary, initials, intlLocale, pickTone } from '../_utils/jobFormat'
import './companies.css'

const COMPANY_LIMIT = 20
const JOB_LIMIT = 100
const SORT_OPTIONS: CompaniesSort[] = ['mostJobs', 'latest', 'name']

type CompaniesPageData = {
  featuredCompanies: PublicFeaturedCompany[]
  jobs: PublicJobListItem[]
}

type CompanyDirectoryItem = {
  activeJobCount: number
  companyId: string
  jobs: PublicJobListItem[]
  latestPublishedAt: string | null
  locations: string[]
  logoUrl: string
  name: string
  skills: string[]
  workModes: JobWorkingType[]
}

type MutableCompanyDirectoryItem = Omit<CompanyDirectoryItem, 'locations' | 'skills' | 'workModes'> & {
  locations: Set<string>
  skills: Map<string, number>
  workModes: Set<JobWorkingType>
}

function latestDate(left: string | null, right: string | null) {
  if (!left) return right
  if (!right) return left

  return new Date(left).getTime() >= new Date(right).getTime() ? left : right
}

function ensureCompany(
  companies: Map<string, MutableCompanyDirectoryItem>,
  companyId: string,
  name: string | null,
  logoUrl: string | null,
) {
  const current = companies.get(companyId)

  if (current) {
    if (name && current.name === '-') {
      current.name = name
    }

    if (logoUrl && !current.logoUrl) {
      current.logoUrl = logoUrl
    }

    return current
  }

  const next: MutableCompanyDirectoryItem = {
    activeJobCount: 0,
    companyId,
    jobs: [],
    latestPublishedAt: null,
    locations: new Set(),
    logoUrl: logoUrl ?? '',
    name: name ?? '-',
    skills: new Map(),
    workModes: new Set(),
  }

  companies.set(companyId, next)
  return next
}

function buildCompanyDirectory(
  featuredCompanies: ReadonlyArray<PublicFeaturedCompany>,
  jobs: ReadonlyArray<PublicJobListItem>,
) {
  const companies = new Map<string, MutableCompanyDirectoryItem>()

  for (const company of featuredCompanies) {
    const entry = ensureCompany(
      companies,
      company.companyId,
      company.companyName,
      company.companyLogoUrl,
    )

    entry.activeJobCount = Math.max(entry.activeJobCount, company.activeJobCount)
    entry.latestPublishedAt = latestDate(entry.latestPublishedAt, company.latestPublishedAt)
  }

  for (const job of jobs) {
    const entry = ensureCompany(companies, job.companyId, job.companyName, job.companyLogoUrl)
    entry.jobs.push(job)
    entry.activeJobCount = Math.max(entry.activeJobCount, entry.jobs.length)
    entry.latestPublishedAt = latestDate(entry.latestPublishedAt, job.publishedAt)
    entry.workModes.add(job.workingType)

    if (job.location && job.location !== DEFAULT_JOB_LOCATION) {
      entry.locations.add(job.location)
    }

    for (const skill of job.skills) {
      const normalizedSkill = skill.trim()

      if (normalizedSkill) {
        entry.skills.set(normalizedSkill, (entry.skills.get(normalizedSkill) ?? 0) + 1)
      }
    }
  }

  return Array.from(companies.values()).map<CompanyDirectoryItem>((company) => ({
    activeJobCount: company.activeJobCount,
    companyId: company.companyId,
    jobs: [...company.jobs].sort(compareJobsByPublishedAt),
    latestPublishedAt: company.latestPublishedAt,
    locations: Array.from(company.locations).sort((left, right) => left.localeCompare(right)),
    logoUrl: company.logoUrl,
    name: company.name,
    skills: Array.from(company.skills.entries())
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .map(([skill]) => skill)
      .slice(0, 4),
    workModes: Array.from(company.workModes),
  }))
}

function compareJobsByPublishedAt(left: PublicJobListItem, right: PublicJobListItem) {
  return new Date(right.publishedAt ?? 0).getTime() - new Date(left.publishedAt ?? 0).getTime()
}

function normalizeSearch(value: string) {
  return value.trim().toLowerCase()
}

function filterCompanies(
  companies: ReadonlyArray<CompanyDirectoryItem>,
  query: string,
  location: string,
  workMode: string,
) {
  const normalizedQuery = normalizeSearch(query)

  return companies.filter((company) => {
    const matchesQuery =
      !normalizedQuery ||
      company.name.toLowerCase().includes(normalizedQuery) ||
      company.locations.some((item) => item.toLowerCase().includes(normalizedQuery)) ||
      company.skills.some((skill) => skill.toLowerCase().includes(normalizedQuery)) ||
      company.jobs.some((job) => job.title.toLowerCase().includes(normalizedQuery))
    const matchesLocation = !location || company.locations.includes(location)
    const matchesWorkMode = !workMode || company.workModes.includes(workMode as JobWorkingType)

    return matchesQuery && matchesLocation && matchesWorkMode
  })
}

function sortCompanies(
  companies: ReadonlyArray<CompanyDirectoryItem>,
  sort: CompaniesSort,
  locale: string,
) {
  const collator = new Intl.Collator(intlLocale(locale), { sensitivity: 'base' })

  return [...companies].sort((left, right) => {
    if (sort === 'name') {
      return collator.compare(left.name, right.name)
    }

    if (sort === 'latest') {
      return new Date(right.latestPublishedAt ?? 0).getTime() - new Date(left.latestPublishedAt ?? 0).getTime()
    }

    return right.activeJobCount - left.activeJobCount || collator.compare(left.name, right.name)
  })
}

function createCompanyJobsHref(company: CompanyDirectoryItem) {
  const params = new URLSearchParams({ keyword: company.name })
  return `/search?${params.toString()}`
}

function formatNumber(value: number, locale: string) {
  return new Intl.NumberFormat(intlLocale(locale), {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

async function fetchCompaniesPageData(): Promise<CompaniesPageData> {
  const [featuredCompanies, jobsResponse] = await Promise.all([
    jobService.getFeaturedCompanies(COMPANY_LIMIT),
    jobService.getJobs({ limit: JOB_LIMIT, sort: 'latest' }),
  ])

  return {
    featuredCompanies,
    jobs: jobsResponse.data,
  }
}

export function CompaniesPage() {
  const { locale } = useLocale()
  const { common, pages } = useTranslations()
  const content = pages.companies
  const [reloadKey, setReloadKey] = useState(0)
  const [query, setQuery] = useState('')
  const [location, setLocation] = useState('')
  const [workMode, setWorkMode] = useState('')
  const [sort, setSort] = useState<CompaniesSort>('mostJobs')
  const state = useAsync(fetchCompaniesPageData, [reloadKey])
  const directory = useMemo(
    () => buildCompanyDirectory(state.data?.featuredCompanies ?? [], state.data?.jobs ?? []),
    [state.data?.featuredCompanies, state.data?.jobs],
  )
  const locationOptions = useMemo(
    () =>
      Array.from(new Set(directory.flatMap((company) => company.locations)))
        .filter(Boolean)
        .sort((left, right) => left.localeCompare(right)),
    [directory],
  )
  const visibleCompanies = useMemo(
    () => sortCompanies(filterCompanies(directory, query, location, workMode), sort, locale),
    [directory, location, locale, query, sort, workMode],
  )
  const latestJobs = useMemo(
    () => visibleCompanies.flatMap((company) => company.jobs).sort(compareJobsByPublishedAt).slice(0, 5),
    [visibleCompanies],
  )
  const stats = useMemo(
    () => ({
      companies: directory.length,
      openRoles: directory.reduce((total, company) => total + company.activeJobCount, 0),
      remoteFriendly: directory.filter(
        (company) => company.workModes.includes('REMOTE') || company.workModes.includes('HYBRID'),
      ).length,
    }),
    [directory],
  )
  const jobLabels = common.job
  const hasActiveFilters = Boolean(query.trim() || location || workMode || sort !== 'mostJobs')

  function resetFilters() {
    setQuery('')
    setLocation('')
    setWorkMode('')
    setSort('mostJobs')
  }

  if (state.loading) {
    return (
      <div className="companies-page">
        <section className="companies-state">
          <p>{content.states.loading}</p>
        </section>
      </div>
    )
  }

  if (state.error) {
    return (
      <div className="companies-page">
        <section className="companies-state">
          <Building2 aria-hidden="true" />
          <h1>{content.states.errorTitle}</h1>
          <p>{content.states.errorDescription}</p>
          <Button onClick={() => setReloadKey((current) => current + 1)}>
            {content.actions.retry}
          </Button>
        </section>
      </div>
    )
  }

  return (
    <div className="companies-page">
      <section className="companies-hero">
        <div className="companies-hero-glow" aria-hidden="true" />
        <div className="companies-hero-stage">
          <div className="companies-hero-copy">
            <h1>{content.hero.title}</h1>
            <p className="companies-hero-description">{content.hero.description}</p>
          </div>

          <div className="companies-search-shell">
            <form
              className="companies-search-bar"
              onSubmit={(event) => {
                event.preventDefault()
              }}
            >
              <div className="companies-search-fields">
                <label className="companies-search-field">
                  <span>{content.hero.searchLabel}</span>
                  <span className="companies-search-input-row">
                    <Search aria-hidden="true" />
                    <input
                      autoComplete="off"
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder={content.hero.searchPlaceholder}
                      type="search"
                      value={query}
                    />
                  </span>
                </label>

                <div className="companies-search-select-wrap">
                  <SelectField
                    className="companies-search-select"
                    hideLabel
                    icon={<MapPin aria-hidden="true" />}
                    id="companies-location-filter"
                    label={content.hero.locationLabel}
                    name="location"
                    onChange={setLocation}
                    options={[
                      { label: content.hero.locationAll, value: '' },
                      ...locationOptions.map((item) => ({ label: item, value: item })),
                    ]}
                    value={location}
                  />
                </div>

                <div className="companies-search-select-wrap">
                  <SelectField
                    className="companies-search-select"
                    hideLabel
                    icon={<Laptop aria-hidden="true" />}
                    id="companies-workmode-filter"
                    label={content.hero.workModeLabel}
                    name="workMode"
                    onChange={setWorkMode}
                    options={[
                      { label: content.hero.workModeAll, value: '' },
                      ...Object.entries(jobLabels.workingType).map(([value, label]) => ({
                        label,
                        value,
                      })),
                    ]}
                    value={workMode}
                  />
                </div>

                <button className="companies-search-submit" type="submit">
                  <Search aria-hidden="true" />
                  <span>{pages.home?.hero?.submit ?? content.hero.searchLabel}</span>
                </button>
              </div>

              <div className="companies-search-chips" role="group" aria-label={content.hero.workModeLabel}>
                {Object.entries(jobLabels.workingType).map(([value, label]) => {
                  const isActive = workMode === value
                  return (
                    <button
                      aria-pressed={isActive}
                      className={`companies-search-chip${isActive ? ' is-active' : ''}`}
                      key={value}
                      onClick={() => setWorkMode(isActive ? '' : value)}
                      type="button"
                    >
                      {label}
                    </button>
                  )
                })}

                {hasActiveFilters ? (
                  <button
                    className="companies-search-chip companies-search-chip-reset"
                    onClick={resetFilters}
                    type="button"
                  >
                    <RotateCcw aria-hidden="true" size={13} />
                    <span>{content.hero.reset}</span>
                  </button>
                ) : null}
              </div>
            </form>
          </div>

          <div className="companies-stats" aria-label={content.routeLabel}>
            <div className="companies-stat-item">
              <strong>{formatNumber(stats.companies, locale)}</strong>
              <small>{content.stats.companies}</small>
            </div>
            <div className="companies-stat-item">
              <strong>{formatNumber(stats.openRoles, locale)}</strong>
              <small>{content.stats.openRoles}</small>
            </div>
            <div className="companies-stat-item">
              <strong>{formatNumber(stats.remoteFriendly, locale)}</strong>
              <small>{content.stats.remoteFriendly}</small>
            </div>
          </div>
        </div>
      </section>

      <section className="companies-directory">
        <div className="companies-section-heading">
          <div>
            <h2>{content.sections.directoryTitle}</h2>
            <p>{content.sections.directoryDescription}</p>
          </div>

          <div className="companies-sort-tabs" aria-label={content.sections.directoryTitle}>
            {SORT_OPTIONS.map((option) => (
              <button
                className={sort === option ? 'is-active' : ''}
                key={option}
                onClick={() => setSort(option)}
                type="button"
              >
                {content.sort[option]}
              </button>
            ))}
          </div>
        </div>

        {visibleCompanies.length ? (
          <div className="companies-grid">
            {visibleCompanies.map((company) => (
              <CompanyCard
                company={company}
                content={content}
                jobLabels={jobLabels}
                key={company.companyId}
                locale={locale}
              />
            ))}
          </div>
        ) : (
          <section className="companies-empty">
            <Building2 aria-hidden="true" />
            <h2>{content.states.emptyTitle}</h2>
            <p>{content.states.emptyDescription}</p>
            <button onClick={resetFilters} type="button">
              {content.hero.reset}
            </button>
          </section>
        )}
      </section>

      {latestJobs.length ? (
        <section className="companies-latest-panel">
          <div className="companies-section-heading">
            <div>
              <h2>{content.sections.latestJobsTitle}</h2>
              <p>{content.sections.latestJobsDescription}</p>
            </div>
          </div>

          <div className="companies-latest-list">
            {latestJobs.map((job) => (
              <a className="companies-latest-job" href={createJobDetailHrefById(job.id)} key={job.id}>
                <span>{job.companyName ?? '-'}</span>
                <strong>{job.title}</strong>
                <small>{formatPostedAt(job.publishedAt, locale, jobLabels)}</small>
              </a>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

type CompanyCardProps = {
  company: CompanyDirectoryItem
  content: ReturnType<typeof useTranslations>['pages']['companies']
  jobLabels: ReturnType<typeof useTranslations>['common']['job']
  locale: string
}

function CompanyCard({ company, content, jobLabels, locale }: CompanyCardProps) {
  const previewJobs = company.jobs.slice(0, 2)
  const primaryLocation = company.locations[0] ?? ''
  const subtitle = primaryLocation
    ? `${content.card.verified} · ${primaryLocation}`
    : content.card.verified
  const companyHref = createCompanyDetailHrefById(company.companyId)
  const companyJobsHref = createCompanyJobsHref(company)

  return (
    <article className="company-directory-card">
      <a className="company-card-banner" href={companyHref} title={company.name}>
        <span className="company-card-logo-wrap">
          <CompanyLogoMark
            alt={`${company.name} logo`}
            className="company-directory-logo"
            fallbackText={initials(company.name)}
            src={company.logoUrl}
            tone={pickTone(company.companyId)}
          />
        </span>
        <div className="company-card-banner-meta">
          <div className="company-card-banner-name">
            <strong>{company.name}</strong>
            <CheckCircle2 aria-label={content.card.verified} size={15} />
          </div>
          <span className="company-card-banner-subtitle">{subtitle}</span>
        </div>
      </a>

      <div className="company-card-body">
        {previewJobs.length ? (
          <ul className="company-card-jobs-list">
            {previewJobs.map((job) => (
              <li key={job.id}>
                <a
                  className="company-card-job-row"
                  href={createJobDetailHrefById(job.id)}
                  title={job.title}
                >
                  <span className="company-card-job-title">{job.title}</span>
                  <span className="company-card-job-salary">
                    {formatSalary(job, locale, jobLabels.salaryNegotiable)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="company-card-no-jobs">{content.card.noJobs}</p>
        )}

        <div className="company-card-footer">
          <a className="company-card-footer-primary" href={companyHref}>
            <span>
              {company.activeJobCount} {content.card.openRoles}
            </span>
            <span aria-hidden="true">→</span>
          </a>
          <a className="company-card-footer-secondary" href={companyJobsHref}>
            {content.actions.viewJobs}
          </a>
        </div>
      </div>
    </article>
  )
}

export default CompaniesPage
