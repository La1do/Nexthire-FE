import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from '../../i18n'
import { getApiErrorEnvelope } from '../../lib/api/apiError'
import { applicationService } from '../../services/application.service'
import { jobService } from '../../services/job.service'
import type { PublicJobDetail } from '../../types/job.types'
import { Button } from '../_components'
import { ApplicationEmptyState } from './components/ApplicationEmptyState'
import { ApplicationFilters } from './components/ApplicationFilters'
import { ApplicationList } from './components/ApplicationList'
import { ApplicationStats } from './components/ApplicationStats'
import type { ApplicationFilter, CandidateApplication } from './types'
import { filterCandidateApplications, getApplicationStats } from './utils/applicationsData'
import { createCandidateApplicationFromApi } from './utils/applicationApi'
import './profile-applications.css'

export function ProfileApplicationsPage() {
  const { locale } = useLocale()
  const { common, pages } = useTranslations()
  const content = pages.profile.applications
  const [activeFilter, setActiveFilter] = useState<ApplicationFilter>('all')
  const [applications, setApplications] = useState<CandidateApplication[]>([])
  const [isLoading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | undefined>(undefined)
  const filteredApplications = useMemo(
    () => filterCandidateApplications(applications, activeFilter),
    [activeFilter, applications],
  )
  const stats = useMemo(() => getApplicationStats(applications), [applications])
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    [locale],
  )

  const loadApplications = useCallback(async () => {
    setLoading(true)
    setLoadError(undefined)

    try {
      const response = await applicationService.getMyApplications({ limit: 50, page: 1 })
      const uniqueJobIds = Array.from(
        new Set(response.data.map((app) => app.jobId).filter(Boolean)),
      )

      const jobDetailsById: Record<string, PublicJobDetail> = {}
      if (uniqueJobIds.length > 0) {
        const results = await Promise.allSettled(
          uniqueJobIds.map((jobId) => jobService.getJobById(jobId)),
        )
        results.forEach((result, index) => {
          if (result.status === 'fulfilled' && result.value) {
            jobDetailsById[uniqueJobIds[index]] = result.value
          }
        })
      }

      setApplications(
        response.data.map((application) =>
          createCandidateApplicationFromApi(
            application,
            content.meta.notAvailable,
            content.meta.noCoverLetter,
            {
              jobDetail: jobDetailsById[application.jobId],
              locale,
              salaryNegotiableLabel: common.job.salaryNegotiable,
              workingTypeLabels: common.job.workingType,
            },
          ),
        ),
      )
    } catch (error) {
      setLoadError(getApiErrorEnvelope(error)?.error.message ?? content.states.errorDescription)
    } finally {
      setLoading(false)
    }
  }, [
    common.job.salaryNegotiable,
    common.job.workingType,
    content.meta.noCoverLetter,
    content.meta.notAvailable,
    content.states.errorDescription,
    locale,
  ])

  useEffect(() => {
    void loadApplications()
  }, [loadApplications])

  const formatDate = (value: string) => dateFormatter.format(new Date(value))

  if (isLoading) {
    return (
      <div className="profile-applications-page">
        <section className="profile-application-state profile-card-motion">
          <p>{content.states.loading}</p>
        </section>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="profile-applications-page">
        <section className="profile-application-state profile-card-motion">
          <h2>{content.states.errorTitle}</h2>
          <p>{loadError}</p>
          <Button onClick={() => void loadApplications()}>{content.states.retry}</Button>
        </section>
      </div>
    )
  }

  return (
    <div className="profile-applications-page">
      <section className="profile-applications-hero profile-card-motion">
        <div>
          <span>{content.routeLabel}</span>
          <h2>{content.title}</h2>
          <p>{content.description}</p>
        </div>
        <a href="/search">{content.primaryAction}</a>
      </section>

      <ApplicationStats labels={content.stats} stats={stats} />

      <section className="profile-applications-panel">
        <ApplicationFilters
          activeFilter={activeFilter}
          applications={applications}
          labels={content.filters}
          onChange={setActiveFilter}
          statusLabels={content.statusLabels}
        />

        {filteredApplications.length > 0 ? (
          <ApplicationList
            actions={content.actions}
            applications={filteredApplications}
            cvPreview={content.cvPreview}
            formatDate={formatDate}
            meta={content.meta}
            onLoadCv={applicationService.getMyApplicationCv}
            progressLabels={content.progress}
            statusLabels={content.statusLabels}
          />
        ) : (
          <ApplicationEmptyState content={content.empty} onReset={() => setActiveFilter('all')} />
        )}
      </section>
    </div>
  )
}

export default ProfileApplicationsPage