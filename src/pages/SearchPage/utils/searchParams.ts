export type SearchFilterValues = {
  keyword: string
  keywordMatch?: 'any'
  location: string
  experienceLevels: string[]
  salaryRanges: string[]
  employmentTypes: string[]
  workingTypes: string[]
  category: string
  myJobs: string
  sort: string
  page: number
}

export type SearchQueryParams = SearchFilterValues

export const emptySearchParams: SearchFilterValues = {
  keyword: '',
  location: '',
  experienceLevels: [],
  salaryRanges: [],
  employmentTypes: [],
  workingTypes: [],
  category: '',
  myJobs: '',
  sort: '',
  page: 1,
}

function parseListParam(params: URLSearchParams, key: string): string[] {
  const values = params.getAll(key)
  if (values.length === 0) return []
  return [
    ...new Set(
      values
        .flatMap((v) => v.split(','))
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ]
}

function mapLegacySalary(rawSalary: string): string[] {
  const num = Number(rawSalary)
  if (!Number.isFinite(num) || num <= 0) return []
  if (num === 25 || num === 25_000_000) return ['FROM_25M']
  if (num < 10_000_000) return ['UNDER_10M']
  if (num < 20_000_000) return ['10M_20M', '20M_30M', '30M_50M', 'OVER_50M']
  if (num < 30_000_000) return ['20M_30M', '30M_50M', 'OVER_50M']
  if (num < 50_000_000) return ['30M_50M', 'OVER_50M']
  return ['OVER_50M']
}

export function getSearchParams(search: string): SearchFilterValues {
  const params = new URLSearchParams(search)

  const experienceLevels = parseListParam(params, 'experienceLevels')
  const salaryRanges = parseListParam(params, 'salaryRanges')
  const legacyLevel = params.get('level')?.trim().toUpperCase()
  const legacySalary = params.get('salary') ?? ''
  const employmentTypes = parseListParam(params, 'employmentTypes')
  const workingTypes = parseListParam(params, 'workingTypes')
  const legacyWorkMode = params.get('workMode')?.trim().toUpperCase() ?? ''
  const category = params.get('category') ?? params.get('field') ?? ''
  const pageRaw = Number(params.get('page'))

  return {
    keyword: params.get('keyword') ?? '',
    keywordMatch: params.get('keywordMatch') === 'any' ? 'any' : undefined,
    location: params.get('location') ?? '',
    experienceLevels: experienceLevels.length > 0 ? experienceLevels : legacyLevel === 'SENIOR' ? ['SENIOR'] : [],
    salaryRanges: salaryRanges.length > 0 ? salaryRanges : mapLegacySalary(legacySalary),
    employmentTypes,
    workingTypes: workingTypes.length > 0 ? workingTypes : legacyWorkMode ? [legacyWorkMode] : [],
    category,
    myJobs: params.get('myJobs') ?? '',
    sort: params.get('sort') ?? '',
    page: Number.isSafeInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1,
  }
}

export function serializeSearchParams(values: SearchFilterValues): string {
  const params = new URLSearchParams()
  const keyword = values.keyword.trim()
  if (keyword) {
    params.set('keyword', keyword)
    if (values.keywordMatch === 'any') params.set('keywordMatch', 'any')
  }
  if (values.location) params.set('location', values.location)
  if (values.experienceLevels.length > 0) params.set('experienceLevels', values.experienceLevels.join(','))
  if (values.salaryRanges.length > 0) params.set('salaryRanges', values.salaryRanges.join(','))
  if (values.employmentTypes.length > 0) params.set('employmentTypes', values.employmentTypes.join(','))
  if (values.workingTypes.length > 0) params.set('workingTypes', values.workingTypes.join(','))
  if (values.category) params.set('category', values.category)
  if (values.myJobs) params.set('myJobs', values.myJobs)
  if (values.sort) params.set('sort', values.sort)
  if (values.page > 1) params.set('page', String(values.page))
  return params.toString()
}

export function countActiveAdvancedFilters(filters: SearchFilterValues): number {
  let count = 0
  if (filters.experienceLevels.length > 0) count += filters.experienceLevels.length
  if (filters.salaryRanges.length > 0) count += filters.salaryRanges.length
  if (filters.employmentTypes.length > 0) count += filters.employmentTypes.length
  if (filters.workingTypes.length > 0) count += filters.workingTypes.length
  if (filters.category) count += 1
  if (filters.myJobs) count += 1
  return count
}
