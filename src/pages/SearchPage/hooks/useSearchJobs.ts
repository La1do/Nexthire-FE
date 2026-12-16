import { useContext, useMemo } from 'react'
import { AuthContext } from '../../../context/authContextValue'
import { useAsync } from '../../../hooks/useAsync'
import { useLocale } from '../../../i18n'
import { applicationService } from '../../../services/application.service'
import { categoryService } from '../../../services/category.service'
import { jobService } from '../../../services/job.service'
import { savedJobService } from '../../../services/savedJob.service'
import type { ListEnvelope } from '../../../types/job.types'
import type { JobCardView } from '../../HomePage/types'
import { mapJobToCard, type JobLabels } from '../../HomePage/utils/homeMappers'
import type { SearchFilterValues } from '../utils/searchParams'
import { matchesClientFilters, SEARCH_PAGE_SIZE, toJobListQuery } from '../utils/searchQuery'
import { getAlternativeKeywords, mergeKeywordResults } from '../utils/alternativeKeywords'

export type SearchFieldOption = {
  label: string
  value: string
}

export type SearchJobsData = {
  jobs: ReadonlyArray<JobCardView>
  total: number
  totalPages: number
  loading: boolean
  error: unknown
  fieldOptions: ReadonlyArray<SearchFieldOption>
  isCandidateAuthenticated: boolean
}

async function fetchAllPages<T>(fetchPage: (page: number, limit: number) => Promise<ListEnvelope<T>>) {
  const limit = 100
  const first = await fetchPage(1, limit)
  const items = [...first.data]
  for (let page = 2; page <= first.meta.totalPages; page++) {
    items.push(...(await fetchPage(page, limit)).data)
  }
  return items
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

  const needSaved = isCandidateAuthenticated && params.myJobs === 'SAVED'
  const needApplied = isCandidateAuthenticated && params.myJobs === 'APPLIED'
  const keywords = getAlternativeKeywords(params)
  const hasClientFilter =
    keywords.length > 0 ||
    params.experienceLevels.length > 1 ||
    params.experienceLevels.includes('OVER_5_YEARS') ||
    params.employmentTypes.length > 1 ||
    params.workingTypes.length > 1 ||
    params.salaryRanges.length > 1 ||
    params.salaryRanges.includes('NEGOTIABLE') ||
    needSaved ||
    needApplied

  const query = toJobListQuery(params)
  const queryKey = JSON.stringify({ ...query, page: hasClientFilter ? 1 : query.page, hasClientFilter, keywords })
  // oxlint-disable-next-line react/react-hooks/exhaustive-deps
  const jobsState = useAsync(async () => {
    if (keywords.length > 0) {
      const groups = await Promise.all(keywords.map((q) =>
        fetchAllPages((page, limit) => jobService.getJobs({ ...query, q, page, limit })),
      ))
      const items = mergeKeywordResults(groups, query.sort)
      return { queryKey, items, total: items.length, totalPages: 0 }
    }
    if (hasClientFilter) {
      const items = await fetchAllPages((page, limit) => jobService.getJobs({ ...query, page, limit }))
      return { queryKey, items, total: items.length, totalPages: 0 }
    }
    const { data, meta } = await jobService.getJobs(query)
    return { queryKey, items: data, total: meta.total, totalPages: meta.totalPages }
  }, [queryKey])
  const categoriesState = useAsync(() => categoryService.getCategories(), [])

  const savedState = useAsync(
    () => (needSaved ? fetchAllPages((page, limit) => savedJobService.list({ page, limit })) : Promise.resolve(null)),
    [needSaved],
  )
  const appliedState = useAsync(
    () => (needApplied ? fetchAllPages((page, limit) => applicationService.getMyApplications({ page, limit })) : Promise.resolve(null)),
    [needApplied],
  )

  const savedJobIds = useMemo(() => {
    const items = savedState.data ?? []
    return new Set(items.map((item) => item.jobId))
  }, [savedState.data])

  const appliedJobIds = useMemo(() => {
    const items = appliedState.data ?? []
    return new Set(items.map((item) => item.jobId))
  }, [appliedState.data])

  const response = jobsState.data?.queryKey === queryKey ? jobsState.data : undefined
  const filteredRawJobs = useMemo(() => {
    const raw = response?.items ?? []
    if (!hasClientFilter) return raw
    return raw.filter((job) =>
      matchesClientFilters(
        job,
        params,
        needSaved ? savedJobIds : undefined,
        needApplied ? appliedJobIds : undefined,
      ),
    )
  }, [response, params, hasClientFilter, needSaved, savedJobIds, needApplied, appliedJobIds])

  const jobs = useMemo<ReadonlyArray<JobCardView>>(() => {
    const offset = (params.page - 1) * SEARCH_PAGE_SIZE
    const visible = hasClientFilter ? filteredRawJobs.slice(offset, offset + SEARCH_PAGE_SIZE) : filteredRawJobs
    return visible.map((job) => mapJobToCard(job, locale, labels))
  }, [filteredRawJobs, hasClientFilter, params.page, locale, labels])

  const fieldOptions = useMemo<ReadonlyArray<SearchFieldOption>>(
    () => (categoriesState.data ?? []).map((category) => ({ label: category.name, value: category.id })),
    [categoriesState.data],
  )

  const total = hasClientFilter ? filteredRawJobs.length : response?.total ?? 0
  const totalPages = hasClientFilter ? Math.ceil(total / SEARCH_PAGE_SIZE) : response?.totalPages ?? 0

  return {
    jobs,
    total,
    totalPages,
    loading: (!response && !jobsState.error) || jobsState.loading || (needSaved && savedState.loading) || (needApplied && appliedState.loading),
    error: jobsState.error ?? (needSaved ? savedState.error : needApplied ? appliedState.error : undefined),
    fieldOptions,
    isCandidateAuthenticated,
  }
}
