import type { CompanyDetailTranslations } from '../../../i18n/types'
import type { CompanyDetailViewModel } from '../utils/companyDetailMappers'

type CompanyAboutProps = {
  company: CompanyDetailViewModel
  content: CompanyDetailTranslations['sections']
}

export function CompanyAbout({ company, content }: CompanyAboutProps) {
  return (
    <section className="company-detail-about">
      <h2>{content.about}</h2>
      <p>{company.description ?? content.aboutEmpty}</p>
    </section>
  )
}
