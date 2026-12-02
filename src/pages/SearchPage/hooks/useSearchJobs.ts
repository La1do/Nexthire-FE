import { useContext, useMemo } from 'react'
import { AuthContext } from '../../../context/authContextValue'
import { useAsync } from '../../../hooks/useAsync'
import { useLocale } from '../../../i18n'
import { applicationService } from '../../../services/application.service'
import { categoryService } from '../../../services/category.service'
import { jobService } from '../../../services/job.service'
import { savedJobService } from '../../../services/savedJob.service'
import type { JobCardView } from '../../HomePage/types'
import { mapJobToCard, type JobLabels } from '../../HomePage/utils/homeMappers'
import type { SearchFilterValues } from '../utils/searchParams'
import { matchesClientFilters, toJobListQuery } from '../utils/searchQuery'

export type SearchFieldOption = {
  label: string
  value: string
}

export type SearchJobsData = {
  jobs: ReadonlyArray<JobCardView>
  total: number
  loading: boolean
  error: unknown
  fieldOptions: ReadonlyArray<SearchFieldOption>
  isCandidateAuthenticated: boolean
}

export function useSearchJobs(params: SearchFilterValues): SearchJobsData {
  const { locale, translations } = useLocale()
  const auth = useContext(AuthContext)
  const isCandidateAuthenticated = auth?.isAuthenticated === true && auth.user?.role === 'CANDIDATE'
  const jobText = translations.common.job

  const labels = useMemo<JobLabels>(
    () => ({
      workingType: jobText.workingType,
      salaryNegotiable: jobText.salaryNegotiable,
      jobsCountSuffix: jobText.jobsCountSuffix,
      rolesCountSuffix: jobText.rolesCountSuffix,
      postedJustNow: jobText.postedJustNow,
      postedPrefix: jobText.postedPrefix,
      postedSuffix: jobText.postedSuffix,
    }),
    [jobText],
  )

  const query = useMemo(() => toJobListQuery(params), [params])
  const queryKey = JSON.stringify(query)

  // oxlint-disable-next-line react/react-hooks/exhaustive-deps
  const jobsState = useAsync(() => jobService.getJobs(query), [queryKey])
  const categoriesState = useAsync(() => categoryService.getCategories(), [])

  const needSaved = isCandidateAuthenticated && params.myJobs === 'SAVED'
  const needApplied = isCandidateAuthenticated && params.myJobs === 'APPLIED'

  const savedState = useAsync(
    () => (needSaved ? savedJobService.list({ page: 1, limit: 100 }) : Promise.resolve(null)),
    [needSaved],
  )
  const appliedState = useAsync(
    () => (needApplied ? applicationService.getMyApplications({ page: 1, limit: 100 }) : Promise.resolve(null)),
    [needApplied],
  )

  const savedJobIds = useMemo(() => {
    const items = savedState.data?.data ?? []
    return new Set(items.map((item) => item.jobId))
  }, [savedState.data])

  const appliedJobIds = useMemo(() => {
    const items = appliedState.data?.data ?? []
    return new Set(items.map((item) => item.jobId))
  }, [appliedState.data])

  const filteredRawJobs = useMemo(() => {
    const raw = jobsState.data?.data ?? []
    return raw.filter((job) =>
      matchesClientFilters(
        job,
        params,
        needSaved ? savedJobIds : undefined,
        needApplied ? appliedJobIds : undefined,
      ),
    )
  }, [jobsState.data, params, needSaved, savedJobIds, needApplied, appliedJobIds])

  const jobs = useMemo<ReadonlyArray<JobCardView>>(
    () => filteredRawJobs.map((job) => mapJobToCard(job, locale, labels)),
    [filteredRawJobs, locale, labels],
  )

  const fieldOptions = useMemo<ReadonlyArray<SearchFieldOption>>(
    () => (categoriesState.data ?? []).map((category) => ({ label: category.name, value: category.id })),
    [categoriesState.data],
  )

  const hasClientFilter =
    params.experienceLevels.length > 1 ||
    params.experienceLevels.includes('OVER_5_YEARS') ||
    params.employmentTypes.length > 1 ||
    params.workingTypes.length > 1 ||
    params.salaryRanges.length > 1 ||
    params.salaryRanges.includes('NEGOTIABLE') ||
    Boolean(params.myJobs)

  const total = hasClientFilter ? jobs.length : (jobsState.data?.meta.total ?? jobs.length)

  return {
    jobs,
    total,
    loading: jobsState.loading || (needSaved && savedState.loading) || (needApplied && appliedState.loading),
    error: jobsState.error,
    fieldOptions,
    isCandidateAuthenticated,
  }
}
