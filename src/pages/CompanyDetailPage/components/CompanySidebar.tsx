import { Check } from 'lucide-react'
import type { CompanyDetailTranslations } from '../../../i18n/types'
import type { CompanyDetailViewModel } from '../utils/companyDetailMappers'

type CompanySidebarProps = {
  company: CompanyDetailViewModel
  content: CompanyDetailTranslations
}

export function CompanySidebar({ company, content }: CompanySidebarProps) {
  const hasValues = company.values.length > 0
  const hasPerks = company.perks.length > 0

  if (!hasValues && !hasPerks) {
    return null
  }

  const isSingle = !(hasValues && hasPerks)

  return (
    <section
      className={`company-detail-section company-detail-highlights-band${isSingle ? ' is-single' : ''}`}
    >
      {hasValues ? (
        <div className="company-detail-highlights-block">
          <h2>{content.sections.values}</h2>
          <div className="company-detail-chip-list">
            {company.values.map((value) => (
              <span className="company-detail-value-chip" key={value}>
                {value}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {hasPerks ? (
        <div className="company-detail-highlights-block">
          <h2>{content.sections.perks}</h2>
          <ul className="company-detail-perk-list">
            {company.perks.map((perk) => (
              <li key={perk}>
                <span className="company-detail-perk-check" aria-hidden="true">
                  <Check size={14} />
                </span>
                <span>{perk}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
