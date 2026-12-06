import { useNavigate } from 'react-router-dom'
import { useTranslations } from '../../i18n'
import { Button } from '../_components'
import { CompanyVerificationCard } from './components/CompanyVerificationCard'
import {
  RecruiterApplications,
  RecruiterPerformance,
  RecruiterPipeline,
  RecruiterStatGrid,
  RecruiterTasks,
} from './components/RecruiterDashboardPanels'
import { useRecruiterDashboardData } from './hooks/useRecruiterDashboardData'
import './recruiter-home-page.css'

export function RecruiterHomePage() {
  const { pages } = useTranslations()
  const content = pages.recruiterHome
  const navigate = useNavigate()
  const { data, error, loading, refresh } = useRecruiterDashboardData()

  if (loading && !data) {
    return (
      <div className="recruiter-home-page">
        <section className="recruiter-dashboard-state recruiter-panel">
          <p>{content.states.loading}</p>
        </section>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="recruiter-home-page">
        <section className="recruiter-dashboard-state recruiter-panel">
          <h2>{content.states.errorTitle}</h2>
          <p>{content.states.errorDescription}</p>
          <Button onClick={() => void refresh()}>{content.states.retry}</Button>
        </section>
      </div>
    )
  }

  const { applications, company: recruiterCompany, performance, pipeline, stats, tasks } = data

  return (
    <div className="recruiter-home-page">
      <section className="recruiter-hero">
        <div>
          <h2>{content.hero.title}</h2>
          <p>{content.hero.description}</p>
        </div>
        <div className="recruiter-hero__actions">
          <Button
            disabled={!recruiterCompany.canPostJobs}
            onClick={() => navigate('/recruiter/jobs/new', { state: { from: '/recruiter' } })}
          >
            {content.hero.primaryAction}
          </Button>
        </div>
      </section>

      <CompanyVerificationCard
        company={recruiterCompany}
        onOpenVerification={() => navigate('/recruiter/verification')}
        translations={content.verification}
      />

      <div className="recruiter-dashboard-priority">
        <RecruiterTasks tasks={tasks} translations={content.tasks} />
        <RecruiterApplications
          applications={applications}
          unnamedCandidate={pages.recruiterApplications.results.unnamedCandidate}
          translations={content.applications}
        />
      </div>

      <RecruiterStatGrid stats={stats} title={content.stats.title} />

      <div className="recruiter-dashboard-insights">
        <RecruiterPerformance points={performance} translations={content.performance} />
        <RecruiterPipeline items={pipeline} translations={content.pipeline} />
      </div>
    </div>
  )
}
