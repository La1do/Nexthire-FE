import { useState } from 'react'
import { ArrowRight, CheckCircle2, ChevronRight, Globe, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { CompanyDetailTranslations } from '../../../i18n/types'
import { CompanyLogoMark } from '../../_components'
import type { CompanyFollowControl } from '../hooks/useCompanyFollow'
import type { CompanyDetailViewModel } from '../utils/companyDetailMappers'

type CompanyHeroProps = {
  company: CompanyDetailViewModel
  content: CompanyDetailTranslations
  followControl: CompanyFollowControl
}

function cleanWebsiteLabel(website: string) {
  return website.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

export function CompanyHero({ company, content, followControl }: CompanyHeroProps) {
  const [heroImageFailed, setHeroImageFailed] = useState(false)
  const showCover = Boolean(company.heroImageUrl && !heroImageFailed)
  const websiteDisplay = company.website ? cleanWebsiteLabel(company.website) : ''

  const handleViewJobsClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById('company-open-jobs')
    if (!target) return
    event.preventDefault()
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <header className="company-detail-hero">
      <nav aria-label="Breadcrumb" className="company-detail-breadcrumb">
        <Link to="/">{content.breadcrumb.home}</Link>
        <ChevronRight aria-hidden="true" size={14} />
        <Link to="/companies">{content.breadcrumb.companies}</Link>
        <ChevronRight aria-hidden="true" size={14} />
        <span aria-current="page">{company.name}</span>
      </nav>

      {showCover ? (
        <div className="company-detail-cover-strip">
          <img
            alt={`${company.name}`}
            decoding="async"
            onError={() => setHeroImageFailed(true)}
            src={company.heroImageUrl ?? undefined}
          />
        </div>
      ) : null}

      <div className="company-detail-hero-row">
        <div className="company-detail-hero-identity">
          <div className="company-detail-hero-logo-wrap">
            <CompanyLogoMark
              alt={company.logo.alt}
              className="company-detail-hero-logo"
              fallbackText={company.logo.fallbackText}
              src={company.logo.src}
              tone={company.logo.tone}
            />
          </div>

          <div className="company-detail-hero-title-group">
            <div className="company-detail-hero-title-line">
              <h1>{company.name}</h1>
              {company.isVerified ? (
                <span className="company-detail-verified-badge">
                  <CheckCircle2 aria-hidden="true" size={14} />
                  <span>{content.verifiedLabel}</span>
                </span>
              ) : null}
            </div>

            <div className="company-detail-hero-meta">
              {company.location ? (
                <span>
                  <MapPin aria-hidden="true" size={14} />
                  <span>{company.location}</span>
                </span>
              ) : null}

              {websiteDisplay ? (
                <a
                  aria-label={content.hero.websiteLabel}
                  href={company.website}
                  rel="noreferrer"
                  target="_blank"
                >
                  <Globe aria-hidden="true" size={14} />
                  <span>{websiteDisplay}</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>

        <div className="company-detail-hero-actions">
          <a
            className="company-detail-primary-cta"
            href="#company-open-jobs"
            onClick={handleViewJobsClick}
          >
            <span>{content.hero.viewOpenJobs}</span>
            <ArrowRight aria-hidden="true" size={16} />
          </a>

          {followControl.canRender ? (
            <button
              aria-pressed={followControl.isFollowed}
              className="company-detail-follow-button"
              data-follow-state={
                followControl.isBusy ? 'loading' : followControl.isFollowed ? 'followed' : 'default'
              }
              disabled={followControl.isBusy}
              onClick={followControl.onToggle}
              title={followControl.title}
              type="button"
            >
              {followControl.label}
            </button>
          ) : null}
        </div>
      </div>
    </header>
  )
}
