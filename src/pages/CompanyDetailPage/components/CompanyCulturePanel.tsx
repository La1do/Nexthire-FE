import type { CompanyDetailTranslations } from '../../../i18n/types'
import type { CompanyDetailViewModel } from '../utils/companyDetailMappers'

type CompanyCulturePanelProps = {
  company: CompanyDetailViewModel
  content: CompanyDetailTranslations['sections']
}

export function CompanyCulturePanel({ company, content }: CompanyCulturePanelProps) {
  if (!company.mission && !company.culture) {
    return null
  }

  const isSingle = !(company.mission && company.culture)

  return (
    <section
      className={`company-detail-section company-detail-culture-band${isSingle ? ' is-single' : ''}`}
    >
      {company.mission ? (
        <article className="company-detail-editorial-card">
          <h2>{content.mission}</h2>
          <p>{company.mission}</p>
        </article>
      ) : null}

      {company.culture ? (
        <article className="company-detail-editorial-card">
          <h2>{content.culture}</h2>
          <p>{company.culture}</p>
        </article>
      ) : null}
    </section>
  )
}
