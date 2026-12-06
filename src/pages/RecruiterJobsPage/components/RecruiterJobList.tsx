import { Link } from 'react-router-dom'
import type { RecruiterJobCreateTranslations, RecruiterJobsTranslations } from '../../../i18n/types'
import type { ApiMeta, RecruiterJobResponse } from '../../../types/job.types'
import type { RecruiterJobAction, RecruiterJobActionState } from '../types'
import {
  canJobHaveApplications,
  formatCompactNumber,
  formatJobCount,
  formatRecruiterJobDate,
  formatRecruiterJobSalary,
} from '../utils/recruiterJobsData'
import { RecruiterJobActionMenu } from './RecruiterJobActionMenu'
import { RecruiterJobStatusBadge } from './RecruiterJobStatusBadge'
import './recruiter-job-list.css'

type RecruiterJobListProps = {
  actionState: RecruiterJobActionState
  applicationCounts?: Readonly<Record<string, number>>
  createTranslations: RecruiterJobCreateTranslations
  jobs: RecruiterJobResponse[]
  locale: string
  meta: ApiMeta
  onAction: (job: RecruiterJobResponse, action: RecruiterJobAction) => void
  onOpenJob: (jobId: string) => void
  onPageChange: (page: number) => void
  pagination: { previous: string; next: string; pageOf: string }
  translations: RecruiterJobsTranslations
}

const DEADLINE_SOON_MS = 7 * 24 * 60 * 60 * 1000

function getDeadlineClass(deadline: string | null) {
  if (!deadline) return undefined
  const remaining = Date.parse(deadline) - Date.now()
  if (remaining < 0) return 'recruiter-job-list__deadline--overdue'
  if (remaining <= DEADLINE_SOON_MS) return 'recruiter-job-list__deadline--soon'
  return undefined
}

function renderJobMeta(job: RecruiterJobResponse, translations: RecruiterJobCreateTranslations) {
  return [
    job.employmentType && translations.form.options.employmentTypes[job.employmentType],
    job.workingType && translations.form.options.workingTypes[job.workingType],
    job.experienceLevel && translations.form.options.experienceLevels[job.experienceLevel],
  ].filter(Boolean).join(' · ')
}

export function RecruiterJobList({
  actionState,
  applicationCounts = {},
  createTranslations,
  jobs,
  locale,
  meta,
  onAction,
  onOpenJob,
  onPageChange,
  pagination,
  translations,
}: RecruiterJobListProps) {
  const { table, detail, metrics } = translations
  const count = formatCompactNumber(meta.total, locale)
  const countLabel = table.count.replace('{{count}}', count)
  const pageLabel = pagination.pageOf
    .replace('{{current}}', String(meta.page))
    .replace('{{total}}', String(meta.totalPages))

  return (
    <section className="recruiter-panel recruiter-job-list">
      <table className="recruiter-job-list__table" role="table">
        <caption>{countLabel}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {[table.job, table.status, table.applications, table.deadline, table.updated, detail.salary, table.actions].map((label) => (
              <th key={label} role="columnheader" scope="col">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {jobs.map((job) => {
            const jobMeta = renderJobMeta(job, createTranslations)
            const applicationCount = applicationCounts[job.id] ?? job.applicationCount
            return (
              <tr
                key={job.id}
                onClick={(event) => {
                  if (event.target instanceof Element && !event.target.closest('a, button, .recruiter-job-action-menu')) {
                    onOpenJob(job.id)
                  }
                }}
                role="row"
              >
                <th className="recruiter-job-list__title" role="rowheader" scope="row">
                  <Link to={`/recruiter/jobs/${job.id}`}>{job.title}</Link>
                  {jobMeta && <span>{jobMeta}</span>}
                  {job.location && <span>{job.location}</span>}
                </th>
                <td role="cell">
                  <span aria-hidden="true" className="recruiter-job-list__mobile-label">{table.status}</span>
                  <RecruiterJobStatusBadge label={createTranslations.statusLabels[job.status]} status={job.status} />
                </td>
                <td role="cell">
                  <span aria-hidden="true" className="recruiter-job-list__mobile-label">{table.applications}</span>
                  {canJobHaveApplications(job.status, applicationCount) ? (
                    <Link
                      aria-label={`${translations.actions.viewApplications}: ${job.title}`}
                      className="recruiter-job-list__applications"
                      to={`/recruiter/applications?jobId=${encodeURIComponent(job.id)}`}
                    >
                      {formatJobCount(applicationCount, locale, metrics.applicationsSuffix)}
                    </Link>
                  ) : metrics.noData}
                </td>
                <td role="cell">
                  <span aria-hidden="true" className="recruiter-job-list__mobile-label">{table.deadline}</span>
                  <span className={getDeadlineClass(job.deadline)}>
                    {formatRecruiterJobDate(job.deadline, locale, metrics.noDeadline)}
                  </span>
                </td>
                <td role="cell">
                  <span aria-hidden="true" className="recruiter-job-list__mobile-label">{table.updated}</span>
                  {formatRecruiterJobDate(job.updatedAt, locale, metrics.noData)}
                </td>
                <td role="cell">
                  <span aria-hidden="true" className="recruiter-job-list__mobile-label">{detail.salary}</span>
                  {formatRecruiterJobSalary(job, locale, metrics.salaryHidden, metrics.salaryNegotiable)}
                </td>
                <td className="recruiter-job-list__actions" role="cell">
                  <RecruiterJobActionMenu actionState={actionState} job={job} onAction={onAction} translations={translations} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {meta.totalPages > 1 ? (
        <nav aria-label={pageLabel} className="recruiter-jobs-pagination">
          <button aria-label={pagination.previous} disabled={meta.page <= 1} onClick={() => onPageChange(meta.page - 1)} type="button">
            ‹
          </button>
          <span>{pageLabel}</span>
          <button aria-label={pagination.next} disabled={meta.page >= meta.totalPages} onClick={() => onPageChange(meta.page + 1)} type="button">
            ›
          </button>
        </nav>
      ) : null}
    </section>
  )
}
