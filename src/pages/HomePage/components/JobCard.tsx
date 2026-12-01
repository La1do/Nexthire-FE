import { MapPin } from 'lucide-react'
import { CompanyLogoMark, SaveJobBookmarkButton } from '../../_components'
import { createCompanyDetailHrefById, createJobDetailHrefById } from '../../_utils/jobRoutes'
import type { JobCardView } from '../types'

type JobCardProps = {
  job: JobCardView
  labels: {
    loginAriaLabel: string
    saveAriaLabel: string
    savedAriaLabel: string
  }
  variant?: 'default' | 'compact'
}

function CheckIcon() {
  return (
    <svg aria-label="Verified company" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
      <path d="m9 12 2 2 4-5" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  )
}

export function JobCard({ job, labels, variant = 'default' }: JobCardProps) {
  const classes = ['job-card', variant === 'compact' ? 'job-card-compact' : ''].filter(Boolean).join(' ')
  const companyHref = createCompanyDetailHrefById(job.companyId)

  return (
    <article className={classes}>
      <a aria-label={`${job.title} ${job.company}`} className="job-card-link-layer" href={createJobDetailHrefById(job.id)} />

      <div className="job-card-main">
        <a aria-label={job.company} className="job-card-company-link" href={companyHref}>
          <CompanyLogoMark
            alt={job.logo.alt}
            className="job-company-logo-image"
            fallbackText={job.logo.fallbackText}
            src={job.logo.src}
            tone={job.logo.tone}
          />
        </a>

        <div className="job-card-body">
          <div className="job-card-head">
            <h3>{job.title}</h3>
            <span className="job-mode-badge">{job.workMode}</span>
          </div>

          <div className="job-company-row">
            <a className="job-company job-company-link" href={companyHref}>{job.company}</a>
            {job.verified ? <CheckIcon /> : null}
          </div>
        </div>
      </div>

      <div className="job-card-bottom">
        <div className="job-meta-row">
          <strong className="job-salary-text">{job.salary}</strong>
          <span className="job-meta-dot" aria-hidden="true">·</span>
          <span className="job-location-text">
            <MapPin aria-hidden="true" size={13} />
            <span>{job.location}</span>
          </span>
        </div>

        <SaveJobBookmarkButton
          className="job-save-overlay"
          jobId={job.id}
          labels={labels}
        />
      </div>
    </article>
  )
}
