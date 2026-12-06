import { MapPin, Wallet } from 'lucide-react'
import type { SearchTranslations } from '../../../i18n/types'
import { CompanyLogoMark, SaveJobBookmarkButton } from '../../_components'
import { createCompanyDetailHrefById, createJobDetailHrefById } from '../../_utils/jobRoutes'
import type { JobCardView } from '../../HomePage/types'

type SearchResultCardProps = {
  job: JobCardView
  labels: SearchTranslations['results']
  locationLabel: string
  salaryLabel: string
}

export function SearchResultCard({ job, labels, locationLabel, salaryLabel }: SearchResultCardProps) {
  const companyHref = createCompanyDetailHrefById(job.companyId)

  return (
    <article className="search-result-card home-hover-card">
      <a aria-label={job.company} className="search-company-logo-link" href={companyHref}>
        <CompanyLogoMark
          alt={job.logo.alt}
          className="search-result-logo"
          fallbackText={job.logo.fallbackText}
          src={job.logo.src}
          tone={job.logo.tone}
        />
      </a>

      <div className="search-result-main">
        <div className="search-result-company">
          <a href={companyHref}>{job.company}</a>
          {job.verified ? <small>{labels.verifiedLabel}</small> : null}
        </div>

        <h3>{job.title}</h3>

        <dl className="search-result-facts">
          <div className="search-result-fact">
            <dt><MapPin aria-hidden="true" size={15} />{locationLabel}</dt>
            <dd>{job.location}</dd>
          </div>
          <div className="search-result-fact search-result-fact--salary">
            <dt><Wallet aria-hidden="true" size={15} />{salaryLabel}</dt>
            <dd>{job.salary}</dd>
          </div>
        </dl>
        <div className="search-result-meta">
          <span>{job.workMode}</span>
          <span>{job.postedAt}</span>
        </div>

        <div className="search-result-tags">
          {job.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      </div>

      <div className="search-result-actions">
        <SaveJobBookmarkButton
          className="search-save-button"
          jobId={job.id}
          labels={{
            loginAriaLabel: labels.saveLabel,
            saveAriaLabel: labels.saveLabel,
            savedAriaLabel: labels.unsaveLabel,
          }}
        />

        <a className="search-detail-link" href={createJobDetailHrefById(job.id)}>
          {labels.detailLabel}
        </a>
      </div>
    </article>
  )
}
