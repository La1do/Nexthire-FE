import type {
  JobExperienceLevel,
  JobListQuery,
  JobType,
  JobWorkingType,
  PublicJobListItem,
} from '../../../types/job.types'
import type { SearchFilterValues } from './searchParams'

const WORKING_TYPES = new Set<JobWorkingType>(['ONSITE', 'REMOTE', 'HYBRID'])
const EMPLOYMENT_TYPES = new Set<JobType>(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'FREELANCE'])

const EXPERIENCE_MAP: Record<string, JobExperienceLevel[]> = {
  INTERN: ['INTERN'],
  UNDER_1_YEAR: ['FRESHER'],
  '1_3_YEARS': ['JUNIOR'],
  '3_5_YEARS': ['MIDDLE'],
  SENIOR: ['SENIOR'],
  OVER_5_YEARS: ['SENIOR', 'LEAD'],
}

// Match the conversion used by the job search API when evaluating a union of salary ranges.
const SALARY_TO_VND_RATES: Record<string, number> = {
  USD: 25_000,
  EUR: 27_000,
  GBP: 32_000,
  JPY: 170,
  SGD: 18_500,
}

const SALARY_BOUNDS: Record<string, { min?: number; max?: number }> = {
  UNDER_10M: { max: 10_000_000 },
  '10M_20M': { min: 10_000_000, max: 20_000_000 },
  '20M_30M': { min: 20_000_000, max: 30_000_000 },
  '30M_50M': { min: 30_000_000, max: 50_000_000 },
  OVER_50M: { min: 50_000_000 },
  FROM_25M: { min: 25_000_000 },
}

export const SEARCH_PAGE_SIZE = 12

const SORTS = new Set<NonNullable<JobListQuery['sort']>>([
  'relevance',
  'latest',
  'deadline_asc',
  'salary_desc',
  'salary_asc',
])

export function toJobListQuery(params: SearchFilterValues): JobListQuery {
  const query: JobListQuery = { page: params.page, limit: SEARCH_PAGE_SIZE }

  const keyword = params.keyword.trim()
  if (keyword) query.q = keyword
  if (params.location) query.location = params.location
  if (params.category) query.categoryId = params.category

  // Backend accepts single values for workingType, employmentType, experienceLevel.
  if (params.workingTypes.length === 1 && WORKING_TYPES.has(params.workingTypes[0] as JobWorkingType)) {
    query.workingType = params.workingTypes[0] as JobWorkingType
  }

  if (params.employmentTypes.length === 1 && EMPLOYMENT_TYPES.has(params.employmentTypes[0] as JobType)) {
    query.employmentType = params.employmentTypes[0] as JobType
  }

  if (params.experienceLevels.length === 1) {
    const mapped = EXPERIENCE_MAP[params.experienceLevels[0]]
    if (mapped && mapped.length === 1) {
      query.experienceLevel = mapped[0]
    }
  }

  // Only push salary bounds to API when NEGOTIABLE is not also selected,
  // so negotiable jobs are not excluded before client-side union matching.
  const numericRanges = params.salaryRanges.filter((r) => r !== 'NEGOTIABLE' && SALARY_BOUNDS[r])
  if (numericRanges.length > 0 && !params.salaryRanges.includes('NEGOTIABLE')) {
    query.salaryCurrency = 'VND'
    const mins = numericRanges.map((r) => SALARY_BOUNDS[r].min).filter((v): v is number => typeof v === 'number')
    const maxes = numericRanges.map((r) => SALARY_BOUNDS[r].max)
    if (mins.length === numericRanges.length) {
      query.salaryMin = Math.min(...mins)
    }
    if (maxes.every((v): v is number => typeof v === 'number')) {
      query.salaryMax = Math.max(...maxes)
    }
  }

  if (SORTS.has(params.sort as NonNullable<JobListQuery['sort']>)) {
    query.sort = params.sort as JobListQuery['sort']
  }

  return query
}

function jobMatchesSalaryRange(job: PublicJobListItem, rangeKey: string): boolean {
  if (rangeKey === 'NEGOTIABLE') {
    return !job.isSalaryVisible || (job.salaryMin === null && job.salaryMax === null)
  }
  const bounds = SALARY_BOUNDS[rangeKey]
  if (!bounds || !job.isSalaryVisible) return false
  const rate = SALARY_TO_VND_RATES[job.salaryCurrency.toUpperCase()] ?? 1
  if (bounds.min !== undefined && (job.salaryMax === null || job.salaryMax * rate < bounds.min)) return false
  if (bounds.max !== undefined && (job.salaryMin === null || job.salaryMin * rate > bounds.max)) return false
  return true
}

export function matchesClientFilters(
  job: PublicJobListItem,
  params: SearchFilterValues,
  savedJobIds?: Set<string>,
  appliedJobIds?: Set<string>,
): boolean {
  if (params.experienceLevels.length > 0) {
    const allowed = new Set(params.experienceLevels.flatMap((key) => EXPERIENCE_MAP[key] ?? []))
    if (allowed.size > 0 && !allowed.has(job.experienceLevel)) return false
  }

  if (params.employmentTypes.length > 0 && !params.employmentTypes.includes(job.employmentType)) {
    return false
  }

  if (params.workingTypes.length > 0 && !params.workingTypes.includes(job.workingType)) {
    return false
  }

  if (
    (params.salaryRanges.length > 1 || params.salaryRanges.includes('NEGOTIABLE')) &&
    !params.salaryRanges.some((r) => jobMatchesSalaryRange(job, r))
  ) {
    return false
  }

  if (params.myJobs === 'SAVED' && savedJobIds && !savedJobIds.has(job.id)) {
    return false
  }

  if (params.myJobs === 'APPLIED' && appliedJobIds && !appliedJobIds.has(job.id)) {
    return false
  }

  return true
}
