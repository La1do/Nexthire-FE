import type { ApplicationResponse } from '../../../types/application.types'
import type { PublicJobDetail } from '../../../types/job.types'
import { formatSalary } from '../../_utils/jobFormat'
import type { CandidateApplication } from '../types'

type ApplicationJobEnrichment = {
  jobDetail?: PublicJobDetail
  locale: string
  salaryNegotiableLabel: string
  workingTypeLabels: Record<string, string>
}

export function createCandidateApplicationFromApi(
  application: ApplicationResponse,
  fallbackLabel: string,
  noCoverLetterLabel: string,
  enrichment?: ApplicationJobEnrichment,
): CandidateApplication {
  const extra = application as Record<string, unknown>
  const job = extra.job as Record<string, unknown> | undefined
  const detail = enrichment?.jobDetail

  const location =
    detail?.location?.trim() ||
    (typeof extra.location === 'string' && extra.location.trim()) ||
    (typeof job?.location === 'string' && job.location.trim()) ||
    fallbackLabel

  const rawWorkingType =
    detail?.workingType ||
    (typeof extra.workingType === 'string' && extra.workingType.trim()) ||
    (typeof job?.workingType === 'string' && job.workingType.trim()) ||
    ''

  const workingType = rawWorkingType
    ? enrichment?.workingTypeLabels[rawWorkingType] || rawWorkingType
    : fallbackLabel

  const salaryLabel = detail
    ? formatSalary(
        {
          isSalaryVisible: detail.isSalaryVisible,
          salaryCurrency: detail.salaryCurrency,
          salaryMax: detail.salaryMax,
          salaryMin: detail.salaryMin,
        },
        enrichment.locale,
        enrichment.salaryNegotiableLabel,
      )
    : (typeof extra.salaryLabel === 'string' && extra.salaryLabel.trim()) ||
      (typeof job?.salaryLabel === 'string' && job.salaryLabel.trim()) ||
      fallbackLabel

  return {
    appliedAt: application.submittedAt,
    companyName: application.companyName,
    coverLetter: application.coverLetter?.trim() || noCoverLetterLabel,
    currentProgressStep: application.currentProgressStep ?? application.progress?.currentProgressStep ?? null,
    cvFileName: application.cvFileName,
    id: application.id,
    jobId: application.jobId,
    jobTitle: application.jobTitle,
    location,
    progress: application.progress ?? null,
    salaryLabel,
    status: application.status,
    updatedAt: application.updatedAt,
    workingType,
  }
}