export type SearchQueryParams = {
  field: string
  keyword: string
  level: string
  location: string
  page: number
  salary: string
  sort: string
  workMode: string
}

export type SearchLabelOption = {
  label: string
  value: string
}

export type ActiveSearchLabelOptions = {
  fieldOptions?: ReadonlyArray<SearchLabelOption>
  levelOptions?: ReadonlyArray<SearchLabelOption>
  salaryOptions?: ReadonlyArray<SearchLabelOption>
  workModeOptions?: ReadonlyArray<SearchLabelOption>
}

export const emptySearchParams: SearchQueryParams = {
  field: '',
  keyword: '',
  level: '',
  location: '',
  page: 1,
  salary: '',
  sort: '',
  workMode: '',
}

function normalizeWorkMode(raw: string | null): string {
  const value = (raw ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '')
  if (value === 'REMOTE' || value === 'HYBRID' || value === 'ONSITE') {
    return value
  }
  return ''
}

function normalizeLevel(raw: string | null): string {
  const value = (raw ?? '').trim().toUpperCase()
  if (
    value === 'INTERN' ||
    value === 'FRESHER' ||
    value === 'JUNIOR' ||
    value === 'MIDDLE' ||
    value === 'SENIOR' ||
    value === 'LEAD'
  ) {
    return value
  }
  return ''
}

function normalizePage(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? '', 10)
  return Number.isFinite(parsed) && parsed > 1 ? parsed : 1
}

export function getSearchParams(search: string): SearchQueryParams {
  const params = new URLSearchParams(search)

  return {
    field: (params.get('field') ?? '').trim(),
    keyword: (params.get('keyword') ?? '').trim(),
    level: normalizeLevel(params.get('level')),
    location: (params.get('location') ?? '').trim(),
    page: normalizePage(params.get('page')),
    salary: (params.get('salary') ?? '').trim(),
    sort: (params.get('sort') ?? '').trim(),
    workMode: normalizeWorkMode(params.get('workMode')),
  }
}

export function toUrlSearchParams(params: SearchQueryParams): URLSearchParams {
  const next = new URLSearchParams()

  if (params.keyword.trim()) {
    next.set('keyword', params.keyword.trim())
  }
  if (params.location.trim()) {
    next.set('location', params.location.trim())
  }
  if (params.field.trim()) {
    next.set('field', params.field.trim())
  }
  if (params.workMode.trim()) {
    next.set('workMode', params.workMode.trim())
  }
  if (params.level.trim()) {
    next.set('level', params.level.trim())
  }
  if (params.salary.trim()) {
    next.set('salary', params.salary.trim())
  }
  if (params.sort.trim()) {
    next.set('sort', params.sort.trim())
  }
  if (params.page > 1) {
    next.set('page', String(params.page))
  }

  return next
}

function findOptionLabel(options: ReadonlyArray<SearchLabelOption> | undefined, value: string): string | null {
  if (!value || !options?.length) {
    return null
  }
  return options.find((option) => option.value === value)?.label ?? null
}

function formatFallbackSalary(raw: string): string {
  const amount = Number(raw)
  if (!Number.isFinite(amount) || amount <= 0) {
    return raw
  }
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M+`
  }
  return `${amount.toLocaleString('en-US')}+`
}

export function getActiveSearchLabels(
  params: SearchQueryParams,
  options: ActiveSearchLabelOptions = {},
): string[] {
  const labels: string[] = []

  if (params.keyword) {
    labels.push(params.keyword)
  }
  if (params.location) {
    labels.push(params.location)
  }
  if (params.field) {
    const fieldLabel = findOptionLabel(options.fieldOptions, params.field)
    if (fieldLabel) {
      labels.push(fieldLabel)
    }
  }
  if (params.workMode) {
    labels.push(findOptionLabel(options.workModeOptions, params.workMode) ?? params.workMode)
  }
  if (params.level) {
    labels.push(findOptionLabel(options.levelOptions, params.level) ?? params.level)
  }
  if (params.salary) {
    labels.push(findOptionLabel(options.salaryOptions, params.salary) ?? formatFallbackSalary(params.salary))
  }

  return labels
}

export function getActiveSearchValues(params: SearchQueryParams) {
  return [
    params.keyword,
    params.location,
    params.field,
    params.workMode,
    params.level,
    params.salary,
  ].filter(Boolean)
}
