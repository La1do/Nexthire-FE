import { useParams } from 'react-router-dom'
import { useTranslations } from '../../i18n'
import { EmptyState, Loading } from '../_components'
import { CompanyAbout } from './components/CompanyAbout'
import { CompanyCulturePanel } from './components/CompanyCulturePanel'
import { CompanyHero } from './components/CompanyHero'
import { CompanyOpenJobs } from './components/CompanyOpenJobs'
import { CompanySidebar } from './components/CompanySidebar'
import { CompanySnapshot } from './components/CompanySnapshot'
import { useCompanyDetail } from './hooks/useCompanyDetail'
import { useCompanyFollow } from './hooks/useCompanyFollow'
import './company-detail.css'

export function CompanyDetailPage() {
  const { id = '' } = useParams()
  const { pages } = useTranslations()
  const content = pages.companyDetail
  const { company, loading, error, notFound } = useCompanyDetail(id)
  const followControl = useCompanyFollow(company?.id ?? '', content.follow)

  if (loading) {
    return (
      <div className="company-detail-page">
        <div className="company-detail-state">
          <Loading label={content.states.loading} />
        </div>
      </div>
    )
  }

  if (notFound) {
    return (
      <div className="company-detail-page">
        <section className="company-detail-not-found">
          <span>404</span>
          <h1>{content.notFound.title}</h1>
          <p>{content.notFound.description}</p>
          <a href="/search">{content.notFound.action}</a>
        </section>
      </div>
    )
  }

  if (error || !company) {
    return (
      <div className="company-detail-page">
        <div className="company-detail-state">
          <EmptyState
            description={content.states.errorDescription}
            title={content.states.errorTitle}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="company-detail-page">
      <div className="company-detail-container">
        <CompanyHero company={company} content={content} followControl={followControl} />

        <div className="company-detail-overview-band">
          <CompanyAbout company={company} content={content.sections} />
          <CompanySnapshot company={company} content={content} />
        </div>

        <CompanyOpenJobs
          company={company}
          content={content.openJobs}
          title={content.sections.openJobs}
        />

        <CompanyCulturePanel company={company} content={content.sections} />

        <CompanySidebar company={company} content={content} />
      </div>
    </div>
  )
}

export default CompanyDetailPage
