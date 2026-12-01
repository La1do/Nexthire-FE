import { Briefcase, Calendar, Clock, Globe, MapPin, Users } from 'lucide-react'
import type { CompanyDetailTranslations } from '../../../i18n/types'
import type { CompanyDetailViewModel } from '../utils/companyDetailMappers'

type CompanySnapshotProps = {
  company: CompanyDetailViewModel
  content: CompanyDetailTranslations
}

function cleanWebsiteLabel(website: string) {
  return website.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

export function CompanySnapshot({ company, content }: CompanySnapshotProps) {
  const facts = [
    {
      icon: Calendar,
      label: content.snapshot.founded,
      value: company.founded,
    },
    {
      icon: Users,
      label: content.snapshot.size,
      value: company.size,
    },
    {
      icon: Briefcase,
      label: content.sidebar.industry,
      value: company.industry,
    },
    {
      icon: MapPin,
      label: content.snapshot.location,
      value: company.location,
    },
    {
      icon: Globe,
      label: content.sidebar.website,
      value: company.website ? cleanWebsiteLabel(company.website) : '—',
      href: company.website || undefined,
    },
    ...(company.responseTime
      ? [
          {
            icon: Clock,
            label: content.snapshot.responseTime,
            value: company.responseTime,
          },
        ]
      : []),
  ]

  return (
    <section aria-label={content.sidebar.title} className="company-detail-facts-card">
      <div className="company-detail-facts-grid">
        {facts.map((fact) => {
          const Icon = fact.icon

          return (
            <div className="company-detail-fact-item" key={fact.label}>
              <span className="company-detail-fact-icon" aria-hidden="true">
                <Icon size={16} />
              </span>
              <div className="company-detail-fact-copy">
                <span className="company-detail-fact-label">{fact.label}</span>
                {fact.href ? (
                  <a
                    className="company-detail-fact-value company-detail-fact-link"
                    href={fact.href}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {fact.value}
                  </a>
                ) : (
                  <strong className="company-detail-fact-value">{fact.value || '—'}</strong>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
