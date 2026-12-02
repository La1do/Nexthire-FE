import type { JobExperienceLevel, JobListQuery, JobWorkingType } from '../../../types/job.types'
import type { SearchQueryParams } from './searchParams'

export const DEFAULT_SEARCH_PAGE_SIZE = 12

const WORKING_TYPES = new Set<JobWorkingType>(['ONSITE', 'REMOTE', 'HYBRID'])

const EXPERIENCE_LEVELS = new Set<JobExperienceLevel>([
  'INTERN',
  'FRESHER',
  'JUNIOR',
  'MIDDLE',
  'SENIOR',
  'LEAD',
])

const SORTS = new Set<NonNullable<JobListQuery['sort']>>([
  'relevance',
  'latest',
  'deadline_asc',
  'salary_desc',
  'salary_asc',
])

// Translate the URL-driven search form params into a public jobs query.
// Values that don't map to a known API filter are simply dropped.
export function toJobListQuery(params: SearchQueryParams): JobListQuery {
  const query: JobListQuery = {
    page: params.page > 1 ? params.page : 1,
    limit: DEFAULT_SEARCH_PAGE_SIZE,
  }

  const keyword = params.keyword.trim()
  if (keyword) {
    query.q = keyword
  }

  if (params.location) {
    query.location = params.location
  }

  if (params.field) {
    query.categoryId = params.field
  }

  if (WORKING_TYPES.has(params.workMode as JobWorkingType)) {
    query.workingType = params.workMode as JobWorkingType
  }

  if (EXPERIENCE_LEVELS.has(params.level as JobExperienceLevel)) {
    query.experienceLevel = params.level as JobExperienceLevel
  }

  const salaryMin = Number(params.salary)
  if (Number.isFinite(salaryMin) && salaryMin > 0) {
    query.salaryMin = salaryMin
    query.salaryCurrency = 'VND'
  }

  if (SORTS.has(params.sort as NonNullable<JobListQuery['sort']>)) {
    query.sort = params.sort as JobListQuery['sort']
  }

  return query
}
