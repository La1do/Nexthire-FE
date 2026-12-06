import { useMemo } from 'react'
import { useLocale } from '../../../i18n'
import { useAsync } from '../../../hooks/useAsync'
import { getApiErrorCode } from '../../../lib/api/apiError'
import { jobService } from '../../../services/job.service'
import { companyService } from '../../../services/company.service'
import { categoryService } from '../../../services/category.service'
import type { JobDetailSectionView, JobDetailView, RelatedJobView } from '../types'
import { SAMPLE_JOB_DETAIL } from '../mock/sampleJob'
import {
  mapJobDetail,
  mapJobDetailSections,
  mapRelatedJob,
  type JobDetailLabels,
} from '../utils/jobDetailMappers'

const RELATED_FETCH_LIMIT = 4
const RELATED_DISPLAY_LIMIT = 3

// Error codes that mean "there is no public job here" — render the 404 state
// instead of a generic error. See BE api-docs/job-service.md.
const NOT_FOUND_CODES = new Set(['JOB.JOB_NOT_PUBLIC', 'COMMON.VALIDATION_ERROR'])

export type JobDetailData = {
  job: JobDetailView | null
  sections: ReadonlyArray<JobDetailSectionView>
  related: ReadonlyArray<RelatedJobView>
  loading: boolean
  error: unknown
  notFound: boolean
}

export function useJobDetail(id: string, recruiterPreview = false): JobDetailData {
  const { locale, translations } = useLocale()
  const jobText = translations.common.job
  const content = translations.pages.jobDetail

  const labels = useMemo<JobDetailLabels>(
    () => ({
      workingType: jobText.workingType,
      salaryNegotiable: jobText.salaryNegotiable,
      postedJustNow: jobText.postedJustNow,
      postedPrefix: jobText.postedPrefix,
      postedSuffix: jobText.postedSuffix,
    }),
    [jobText],
  )

  const isDemo = id === 'demo' || !id
  const jobState = useAsync(
    () => (isDemo ? Promise.resolve(SAMPLE_JOB_DETAIL) : jobService.getJobById(id)),
    [id, isDemo],
  )
  // Fall back to sample job if in dev and backend is offline
  const raw = jobState.data ?? (jobState.error && isDemo ? SAMPLE_JOB_DETAIL : null)

  const companyId = raw?.companyId ?? null
  const companyState = useAsync(
    () => (companyId ? companyService.getPublicCompany(companyId).catch(() => null) : Promise.resolve(null)),
    [companyId],
  )

  const categoriesState = useAsync(
    () => categoryService.getCategories().catch(() => null),
    [],
  )

  const job = useMemo<JobDetailView | null>(
    () =>
      raw
        ? mapJobDetail(raw, locale, labels, companyState.data, categoriesState.data)
        : null,
    [raw, locale, labels, companyState.data, categoriesState.data],
  )

  const sections = useMemo<ReadonlyArray<JobDetailSectionView>>(
    () => (raw ? mapJobDetailSections(raw, content.sections) : []),
    [raw, content.sections],
  )

  // Related jobs share the current job's category. Skip the call until we know
  // the category so we don't fetch an unrelated list on first render.
  const categoryId = raw?.categoryId ?? null
  const relatedState = useAsync(
    () =>
      categoryId && !recruiterPreview
        ? jobService.getJobs({ categoryId, limit: RELATED_FETCH_LIMIT, sort: 'latest' })
        : Promise.resolve(null),
    [categoryId, recruiterPreview],
  )

  const related = useMemo<ReadonlyArray<RelatedJobView>>(() => {
    const items = relatedState.data?.data ?? []
    return items
      .filter((item) => item.id !== id)
      .slice(0, RELATED_DISPLAY_LIMIT)
      .map(mapRelatedJob)
  }, [relatedState.data, id])

  const notFound =
    Boolean(jobState.error) && NOT_FOUND_CODES.has(getApiErrorCode(jobState.error) ?? '')

  return {
    job,
    sections,
    related,
    loading: jobState.loading,
    error: notFound ? undefined : jobState.error,
    notFound,
  }
}
