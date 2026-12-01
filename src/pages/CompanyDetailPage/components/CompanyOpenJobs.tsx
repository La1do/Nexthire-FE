import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { CompanyDetailTranslations } from '../../../i18n/types'
import { JobCard } from '../../HomePage/components/JobCard'
import type { CompanyDetailViewModel } from '../utils/companyDetailMappers'

type CompanyOpenJobsProps = {
  company: CompanyDetailViewModel
  content: CompanyDetailTranslations['openJobs']
  title: string
}

const JOBS_PER_PAGE = 4

export function CompanyOpenJobs({ company, content, title }: CompanyOpenJobsProps) {
  const [page, setPage] = useState(0)
  const totalJobs = company.openJobs.length
  const totalPages = Math.max(1, Math.ceil(totalJobs / JOBS_PER_PAGE))

  useEffect(() => {
    setPage(0)
  }, [company.id, totalJobs])

  const safePage = Math.min(page, totalPages - 1)
  const visibleJobs = company.openJobs.slice(
    safePage * JOBS_PER_PAGE,
    safePage * JOBS_PER_PAGE + JOBS_PER_PAGE,
  )

  return (
    <section className="company-detail-section company-detail-open-jobs" id="company-open-jobs">
      <div className="company-detail-section-header">
        <div>
          <h2>
            {title} ({totalJobs})
          </h2>
          <p>{content.description}</p>
        </div>

        {totalPages > 1 ? (
          <div className="company-detail-jobs-nav">
            <button
              aria-label={content.prevPage}
              className="company-detail-page-btn"
              disabled={safePage === 0}
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              type="button"
            >
              <ArrowLeft aria-hidden="true" size={16} />
            </button>
            <span className="company-detail-page-indicator">
              {safePage + 1} / {totalPages}
            </span>
            <button
              aria-label={content.nextPage}
              className="company-detail-page-btn"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
              type="button"
            >
              <ArrowRight aria-hidden="true" size={16} />
            </button>
          </div>
        ) : null}
      </div>

      {visibleJobs.length ? (
        <div className="company-detail-job-grid">
          {visibleJobs.map((job) => (
            <JobCard
              job={job}
              key={job.id}
              labels={{
                loginAriaLabel: content.saveLabel,
                saveAriaLabel: content.saveLabel,
                savedAriaLabel: content.saveLabel,
              }}
              variant="compact"
            />
          ))}
        </div>
      ) : (
        <div className="company-detail-empty">
          <strong>{content.emptyTitle}</strong>
          <p>{content.emptyDescription}</p>
        </div>
      )}
    </section>
  )
}
