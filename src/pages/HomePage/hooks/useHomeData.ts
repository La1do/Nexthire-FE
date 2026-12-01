import { useMemo } from 'react'
import { useLocale } from '../../../i18n'
import { useAsync } from '../../../hooks/useAsync'
import { categoryService } from '../../../services/category.service'
import { jobService } from '../../../services/job.service'
import { formatSalary } from '../../_utils/jobFormat'
import type {
  CategoryView,
  FeaturedCompanyJobPreview,
  FeaturedCompanyView,
  HeroStatView,
  IndustryGroupView,
  JobCardView,
} from '../types'
import {
  groupJobsByCategory,
  mapCategory,
  mapFeaturedCompany,
  mapHeroStats,
  mapJobToCard,
  type JobLabels,
} from '../utils/homeMappers'

const JOB_LIST_LIMIT = 24
const FEATURED_COMPANY_LIMIT = 9

export type HomeDataSection<TData> = {
  data: TData
  loading: boolean
  error: unknown
}

export type HomeData = {
  jobs: HomeDataSection<ReadonlyArray<JobCardView>>
  industryGroups: HomeDataSection<ReadonlyArray<IndustryGroupView>>
  companies: HomeDataSection<ReadonlyArray<FeaturedCompanyView>>
  categories: HomeDataSection<ReadonlyArray<CategoryView>>
  stats: HomeDataSection<ReadonlyArray<HeroStatView>>
}

export function useHomeData(): HomeData {
  const { locale, translations } = useLocale()
  const jobText = translations.common.job

  const jobLabels = useMemo<JobLabels>(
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

  const jobsState = useAsync(
    () => jobService.getJobs({ limit: JOB_LIST_LIMIT, sort: 'latest' }),
    [],
  )
  const companiesState = useAsync(() => jobService.getFeaturedCompanies(FEATURED_COMPANY_LIMIT), [])
  const spotlightIdsKey = useMemo(
    () =>
      (companiesState.data ?? [])
        .slice(0, 3)
        .map((company) => company.companyId)
        .join(','),
    [companiesState.data],
  )
  const spotlightJobsState = useAsync(async () => {
    if (!spotlightIdsKey) {
      return {} as Record<string, ReadonlyArray<FeaturedCompanyJobPreview>>
    }

    const ids = spotlightIdsKey.split(',').filter(Boolean)
    const results = await Promise.allSettled(
      ids.map((id) => jobService.getJobsByCompany(id, { limit: 2, sort: 'latest' })),
    )

    const mapped: Record<string, ReadonlyArray<FeaturedCompanyJobPreview>> = {}
    results.forEach((result, index) => {
      const companyId = ids[index]
      if (!companyId || result.status !== 'fulfilled') return
      mapped[companyId] = (result.value.data ?? []).slice(0, 2).map((job) => ({
        id: job.id,
        title: job.title,
        salary: formatSalary(job, locale, jobLabels.salaryNegotiable),
      }))
    })
    return mapped
  }, [spotlightIdsKey, locale, jobLabels.salaryNegotiable])
  const categoriesState = useAsync(() => categoryService.getCategories(), [])
  const statsState = useAsync(() => jobService.getHomeStats(), [])

  const jobCards = useMemo<ReadonlyArray<JobCardView>>(
    () => (jobsState.data?.data ?? []).map((job) => mapJobToCard(job, locale, jobLabels)),
    [jobsState.data, locale, jobLabels],
  )

  const categories = useMemo<ReadonlyArray<CategoryView>>(
    () => (categoriesState.data ?? []).map((category) => mapCategory(category, jobLabels)),
    [categoriesState.data, jobLabels],
  )

  const companies = useMemo<ReadonlyArray<FeaturedCompanyView>>(() => {
    const previewMap = spotlightJobsState.data ?? {}
    return (companiesState.data ?? []).map((company) => {
      const base = mapFeaturedCompany(company, jobLabels)
      const fetchedPreviews = previewMap[company.companyId]
      if (fetchedPreviews?.length) {
        return { ...base, previewJobs: fetchedPreviews }
      }
      const fallbackPreviews = jobCards
        .filter((job) => job.companyId === company.companyId)
        .slice(0, 2)
        .map((job) => ({ id: job.id, title: job.title, salary: job.salary }))
      return { ...base, previewJobs: fallbackPreviews }
    })
  }, [companiesState.data, jobLabels, spotlightJobsState.data, jobCards])

  const stats = useMemo<ReadonlyArray<HeroStatView>>(
    () =>
      statsState.data
        ? mapHeroStats(statsState.data, locale, {
            openRoles: translations.pages.home.hero.stats.openRoles,
            companies: translations.pages.home.hero.stats.companies,
            categories: translations.pages.home.hero.stats.categories,
          })
        : [],
    [statsState.data, locale, translations.pages.home.hero.stats],
  )

  const industryGroups = useMemo<ReadonlyArray<IndustryGroupView>>(
    () => groupJobsByCategory(jobCards, categories),
    [jobCards, categories],
  )

  return {
    jobs: { data: jobCards, loading: jobsState.loading, error: jobsState.error },
    industryGroups: {
      data: industryGroups,
      loading: jobsState.loading || categoriesState.loading,
      error: jobsState.error ?? categoriesState.error,
    },
    companies: { data: companies, loading: companiesState.loading, error: companiesState.error },
    categories: { data: categories, loading: categoriesState.loading, error: categoriesState.error },
    stats: { data: stats, loading: statsState.loading, error: statsState.error },
  }
}
