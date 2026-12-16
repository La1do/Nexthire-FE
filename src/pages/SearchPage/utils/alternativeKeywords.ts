import type { JobListQuery, PublicJobListItem } from '../../../types/job.types'
import type { SearchFilterValues } from './searchParams'

const MAX_ALTERNATIVES = 8
const MAX_KEYWORD_LENGTH = 200

export function splitAlternativeKeywords(value: string): string[] {
  return [...new Set(value.split('|').map((term) => term.trim()).filter((term) => term && term.length <= MAX_KEYWORD_LENGTH))]
    .slice(0, MAX_ALTERNATIVES)
}

export function getAlternativeKeywords(params: SearchFilterValues): string[] {
  return params.keywordMatch === 'any' ? splitAlternativeKeywords(params.keyword) : []
}

// Match the API's currency conversions when sorting the combined result set.
const currencyRates: Record<string, number> = { USD: 25_000, EUR: 27_000, GBP: 32_000, JPY: 170, SGD: 18_500 }

function salaryValue(job: PublicJobListItem, amount: number | null) {
  return job.isSalaryVisible && amount !== null
    ? amount * (currencyRates[job.salaryCurrency?.toUpperCase()] ?? 1)
    : null
}

export function mergeKeywordResults(
  groups: ReadonlyArray<ReadonlyArray<PublicJobListItem>>,
  sort: JobListQuery['sort'],
): PublicJobListItem[] {
  const byId = new Map<string, { job: PublicJobListItem; matches: number; bestRank: number }>()
  for (const group of groups) {
    const seen = new Set<string>()
    group.forEach((job, rank) => {
      if (seen.has(job.id)) return
      seen.add(job.id)
      const entry = byId.get(job.id)
      if (entry) {
        entry.matches++
        entry.bestRank = Math.min(entry.bestRank, rank)
      } else {
        byId.set(job.id, { job, matches: 1, bestRank: rank })
      }
    })
  }

  return [...byId.values()].sort((a, b) => {
    const newest = (Date.parse(b.job.publishedAt ?? '') || -Infinity) - (Date.parse(a.job.publishedAt ?? '') || -Infinity)
    let order = 0
    if (sort === 'deadline_asc') {
      order = (Date.parse(a.job.deadline ?? '') || Infinity) - (Date.parse(b.job.deadline ?? '') || Infinity)
    } else if (sort === 'salary_asc') {
      order = (salaryValue(a.job, a.job.salaryMin) ?? Infinity) - (salaryValue(b.job, b.job.salaryMin) ?? Infinity)
    } else if (sort === 'salary_desc') {
      order = (salaryValue(b.job, b.job.salaryMax) ?? -Infinity) - (salaryValue(a.job, a.job.salaryMax) ?? -Infinity)
    } else if (sort !== 'latest') {
      order = b.matches - a.matches || a.bestRank - b.bestRank
    }
    return order || newest || a.job.id.localeCompare(b.job.id)
  }).map(({ job }) => job)
}
