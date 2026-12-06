import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../../context'
import { useLocale } from '../../../i18n'
import type { RecruiterHomeTranslations } from '../../../i18n/types'
import { getApiErrorCode } from '../../../lib/api/apiError'
import { applicationService } from '../../../services/application.service'
import { companyService } from '../../../services/company.service'
import { jobService } from '../../../services/job.service'
import type { ApplicationResponse, ApplicationStatus } from '../../../types/application.types'
import type { CompanyResponse } from '../../../types/company.types'
import type { RecruiterDashboardData } from '../types'
import {
  getDashboardWindowStart,
  mapRecruiterDashboardData,
  type RecruiterApplicationCounts,
} from '../utils/recruiterDashboardMappers'

const APPLICATION_COUNT_STATUSES: readonly ApplicationStatus[] = ['SUBMITTED', 'OFFERED', 'REJECTED']

async function getMyCompanyOrNull(): Promise<CompanyResponse | null> {
  try {
    return await companyService.getMyCompany()
  } catch (error) {
    if (getApiErrorCode(error) === 'COMPANY.NOT_FOUND') {
      return null
    }

    throw error
  }
}

async function getApplicationWindow(windowStart: Date, signal: AbortSignal) {
  const query = { limit: 100, sortBy: 'submittedAt', sortOrder: 'desc' } as const
  let response = await applicationService.getRecruiterApplications({ ...query, page: 1 }, signal)
  const { total, totalPages } = response.meta
  const recent = response.data.slice(0, 3)
  const withinWindow = new Map<string, ApplicationResponse>()

  for (let page = 1; page <= totalPages; page++) {
    for (const application of response.data) {
      if (Date.parse(application.submittedAt) >= windowStart.getTime()) {
        withinWindow.set(application.id, application)
      }
    }

    const last = response.data.at(-1)
    if (page === totalPages || !last || Date.parse(last.submittedAt) < windowStart.getTime()) break
    response = await applicationService.getRecruiterApplications({ ...query, page: page + 1 }, signal)
  }

  return { total, recent, chart: [...withinWindow.values()] }
}

async function getApplicationCounts(total: number): Promise<RecruiterApplicationCounts> {
  const entries = await Promise.all(
    APPLICATION_COUNT_STATUSES.map(async (status) => {
      const response = await applicationService.getRecruiterApplications({ limit: 1, status })
      return [status, response.meta.total] as const
    }),
  )
  const candidates = await applicationService.getRecruiterCandidates({ limit: 1, page: 1 })
  const counts = Object.fromEntries(entries) as Partial<Record<ApplicationStatus, number>>

  return {
    candidateProfiles: candidates.meta.total,
    offered: counts.OFFERED ?? 0,
    rejected: counts.REJECTED ?? 0,
    submitted: counts.SUBMITTED ?? 0,
    total,
  }
}

async function getRecruiterDashboardData(
  content: RecruiterHomeTranslations,
  locale: string,
  signal: AbortSignal,
): Promise<RecruiterDashboardData> {
  const windowStart = getDashboardWindowStart()
  const company = await getMyCompanyOrNull()

  if (!company) {
    return mapRecruiterDashboardData({
      applicationCounts: { candidateProfiles: 0, offered: 0, rejected: 0, submitted: 0, total: 0 },
      chartApplications: [],
      windowStart,
      company,
      content,
      jobStatusCounts: {},
      locale,
      recentApplications: [],
    })
  }

  const [jobStatusCounts, applicationWindow] = await Promise.all([
    jobService.getRecruiterJobStatusCounts(),
    getApplicationWindow(windowStart, signal),
  ])
  const applicationCounts = await getApplicationCounts(applicationWindow.total)

  return mapRecruiterDashboardData({
    applicationCounts,
    chartApplications: applicationWindow.chart,
    windowStart,
    company,
    content,
    jobStatusCounts,
    locale,
    recentApplications: applicationWindow.recent,
  })
}

export function useRecruiterDashboardData() {
  const { user } = useAuth()
  const { locale, translations } = useLocale()
  const content = translations.pages.recruiterHome
  const query = useQuery({
    queryFn: ({ signal }) => getRecruiterDashboardData(content, locale, signal),
    queryKey: ['recruiter-dashboard', user?.id ?? 'anonymous', locale],
  })

  return {
    data: query.data,
    error: query.error,
    loading: query.isPending || query.isFetching,
    refresh: query.refetch,
  }
}
