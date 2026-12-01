import { FileText } from 'lucide-react'
import type { HomeTranslations } from '../../../i18n/types'

type CvBuilderBannerProps = {
  content: HomeTranslations['cvBanner']
}

export function CvBuilderBanner({ content }: CvBuilderBannerProps) {
  return (
    <section className="home-section home-cv-banner-section" data-home-reveal>
      <div className="home-cv-banner">
        <div className="home-cv-banner-copy">
          <span className="home-cv-banner-eyebrow">
            <FileText aria-hidden="true" size={14} />
            <span>{content.eyebrow}</span>
          </span>
          <h2>{content.title}</h2>
          <p>{content.description}</p>
        </div>
        <a className="home-cv-banner-cta" href={content.href}>
          <span>{content.cta}</span>
          <span aria-hidden="true">→</span>
        </a>
      </div>
    </section>
  )
}
