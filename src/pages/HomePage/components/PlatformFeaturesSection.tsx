import { Compass, FileCheck2, Search } from 'lucide-react'
import type { HomeTranslations } from '../../../i18n/types'

type PlatformFeaturesSectionProps = {
  content: HomeTranslations['features']
}

function FeatureIcon({ id }: { id: string }) {
  if (id === 'smart-search') return <Search aria-hidden="true" size={18} />
  if (id === 'cv-builder') return <FileCheck2 aria-hidden="true" size={18} />
  return <Compass aria-hidden="true" size={18} />
}

export function PlatformFeaturesSection({ content }: PlatformFeaturesSectionProps) {
  return (
    <section className="home-section home-features-section" data-home-reveal>
      <div className="home-section-heading">
        <div>
          <h2>{content.title}</h2>
          <p className="home-section-subtitle">{content.subtitle}</p>
        </div>
        <a href="/search">
          <span>{content.viewAll}</span>
          <span aria-hidden="true">→</span>
        </a>
      </div>

      <div className="home-features-grid">
        {content.items.map((item, index) => (
          <article className="home-feature-card" key={item.id}>
            <div className={`home-feature-preview home-feature-preview-${index + 1}`} aria-hidden="true">
              <div className="home-feature-preview-surface">
                <div className="home-feature-preview-bar">
                  <span className="home-feature-preview-icon">
                    <FeatureIcon id={item.id} />
                  </span>
                  <strong>{item.previewTitle}</strong>
                </div>
                <div className="home-feature-preview-lines">
                  <span />
                  <span />
                </div>
                <div className="home-feature-preview-tags">
                  {item.previewTags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="home-feature-body">
              <span className="home-feature-badge">{item.badge}</span>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <a className="home-feature-link" href={item.href}>
                <span>{item.cta}</span>
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
