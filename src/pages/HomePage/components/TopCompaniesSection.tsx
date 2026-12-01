import type { CSSProperties } from 'react'
import { CheckCircle2 } from 'lucide-react'
import type { HomeTranslations } from '../../../i18n/types'
import { CompanyLogoMark } from '../../_components/CompanyLogoMark'
import { createCompanyDetailHrefById, createJobDetailHrefById } from '../../_utils/jobRoutes'
import type { FeaturedCompanyView } from '../types'
import { HomeSectionState } from './HomeSectionState'

type TopCompaniesSectionProps = {
  content: HomeTranslations['topCompanies']
  states: HomeTranslations['states']
  companies: ReadonlyArray<FeaturedCompanyView>
  loading: boolean
  error: unknown
}

export function TopCompaniesSection({
  content,
  states,
  companies,
  loading,
  error,
}: TopCompaniesSectionProps) {
  const isEmpty = !companies.length
  const showPlaceholder = loading || Boolean(error) || isEmpty
  const spotlightCompanies = companies.slice(0, 3)
  const compactCompanies = companies.slice(3, 9)
  const mosaicCompanies = companies.length
    ? Array.from({ length: 8 }, (_, index) => companies[index % companies.length])
    : []
  const compactGridStyle = {
    '--compact-cols': Math.max(1, Math.min(compactCompanies.length, 6)),
  } as CSSProperties

  return (
    <section className="home-section home-top-companies-section" data-home-reveal>
      <div className="home-top-companies-header">
        <div className="home-top-companies-header-copy">
          <h2>{content.title}</h2>
          <p>{content.subtitle}</p>
        </div>

        <div className="home-top-companies-header-mosaic">
          <div className="home-top-companies-mosaic-grid">
            {mosaicCompanies.map((company, index) => (
              <a
                aria-label={company.name}
                className="home-top-companies-mosaic-tile"
                href={createCompanyDetailHrefById(company.companyId)}
                key={`${company.companyId}-${index}`}
                style={{ '--mosaic-col': index % 4 } as CSSProperties}
                title={company.name}
              >
                <CompanyLogoMark
                  alt={company.logo.alt}
                  className="home-mosaic-logo"
                  fallbackText={company.logo.fallbackText}
                  src={company.logo.src}
                  tone={company.logo.tone}
                />
              </a>
            ))}
          </div>
        </div>
      </div>

      {showPlaceholder ? (
        <HomeSectionState error={error} isEmpty={isEmpty} loading={loading} states={states} />
      ) : (
        <>
          <div className="home-top-companies-spotlight">
            {spotlightCompanies.map((company) => {
              const companyHref = createCompanyDetailHrefById(company.companyId)

              return (
                <article className="home-spotlight-company-card" key={company.companyId}>
                  <a className="home-spotlight-company-banner" href={companyHref}>
                    <span className="home-spotlight-logo-wrap">
                      <CompanyLogoMark
                        alt={company.logo.alt}
                        className="home-spotlight-logo"
                        fallbackText={company.logo.fallbackText}
                        src={company.logo.src}
                        tone={company.logo.tone}
                      />
                    </span>
                    <div className="home-spotlight-company-meta">
                      <div className="home-spotlight-company-name">
                        <strong>{company.name}</strong>
                        <CheckCircle2 aria-label={content.verifiedLabel} size={15} />
                      </div>
                      <span className="home-spotlight-subtitle">{content.verifiedLabel}</span>
                    </div>
                  </a>

                  <div className="home-spotlight-company-body">
                    {company.previewJobs.length ? (
                      <ul className="home-spotlight-jobs">
                        {company.previewJobs.map((job) => (
                          <li key={job.id}>
                            <a className="home-spotlight-job-row" href={createJobDetailHrefById(job.id)}>
                              <span className="home-spotlight-job-title">{job.title}</span>
                              <span className="home-spotlight-job-salary">{job.salary}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    <a className="home-spotlight-footer-link" href={companyHref}>
                      <span>{company.openRoles}</span>
                      <span aria-hidden="true">→</span>
                    </a>
                  </div>
                </article>
              )
            })}
          </div>

          {compactCompanies.length ? (
            <div className="home-top-companies-compact" style={compactGridStyle}>
              {compactCompanies.map((company) => (
                <a
                  className="home-compact-company-card"
                  href={createCompanyDetailHrefById(company.companyId)}
                  key={company.companyId}
                >
                  <CompanyLogoMark
                    alt={company.logo.alt}
                    className="home-compact-logo"
                    fallbackText={company.logo.fallbackText}
                    src={company.logo.src}
                    tone={company.logo.tone}
                  />
                  <strong>{company.name}</strong>
                  <small>{company.openRoles}</small>
                </a>
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}
