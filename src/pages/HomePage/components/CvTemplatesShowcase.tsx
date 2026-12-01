import { useMemo, useState } from 'react'
import { useAsync } from '../../../hooks/useAsync'
import { useLocale } from '../../../i18n'
import type { HomeTranslations } from '../../../i18n/types'
import { cvTemplatePresetService } from '../../../services/cvTemplatePreset.service'
import { CvTemplatePreview } from '../../_components/cv-templates/CvTemplatePreview'
import {
  getBuiltInCatalogItems,
  toPublicCatalogItem,
  type CvTemplateCatalogItem,
} from '../../_components/cv-templates/TemplateCatalog'

type CvTemplatesShowcaseProps = {
  content: HomeTranslations['cvTemplatesShowcase']
}

export function CvTemplatesShowcase({ content }: CvTemplatesShowcaseProps) {
  const { locale } = useLocale()
  const [failedThumbnails, setFailedThumbnails] = useState<ReadonlySet<string>>(() => new Set())
  const presetsState = useAsync(
    () => cvTemplatePresetService.list({ includeCanvas: true }),
    [],
  )

  const templates = useMemo<CvTemplateCatalogItem[]>(() => {
    const remote = (presetsState.data ?? []).map((item) => toPublicCatalogItem(item, locale))
    if (remote.length > 0) {
      return remote.slice(0, 4)
    }

    return getBuiltInCatalogItems(locale).slice(0, 4)
  }, [locale, presetsState.data])

  return (
    <section className="home-section home-cv-templates-section" data-home-reveal>
      <div className="home-section-heading">
        <div>
          <h2>{content.title}</h2>
          <p className="home-section-subtitle">{content.subtitle}</p>
        </div>
        <a href="/cv-templates">
          <span>{content.viewAll}</span>
          <span aria-hidden="true">→</span>
        </a>
      </div>

      <div className="home-cv-templates-grid">
        {templates.map((template) => {
          const showImage = Boolean(template.thumbnail && !failedThumbnails.has(template.thumbnail))

          return (
            <article className="home-cv-template-card" key={template.id}>
              <a className="home-cv-template-media" href={`/cv-builder/${template.id}`}>
                {showImage ? (
                  <img
                    alt={template.name}
                    decoding="async"
                    loading="lazy"
                    onError={() => {
                      const url = template.thumbnail
                      if (!url) return
                      setFailedThumbnails((prev) => new Set(prev).add(url))
                    }}
                    src={template.thumbnail ?? undefined}
                  />
                ) : template.canvas?.pages?.length ? (
                  <CvTemplatePreview
                    canvas={template.canvas}
                    className="home-cv-template-preview"
                  />
                ) : (
                  <div aria-hidden="true" className="home-cv-template-fallback">
                    <span>{template.name}</span>
                  </div>
                )}
              </a>
              <div className="home-cv-template-body">
                <h3>{template.name}</h3>
                <p>{template.description}</p>
                <a className="home-cv-template-link" href={`/cv-builder/${template.id}`}>
                  <span>{content.useTemplate}</span>
                  <span aria-hidden="true">→</span>
                </a>
              </div>
            </article>
          )
        })}
      </div>

      <div className="home-cv-templates-footer">
        <a className="home-cv-templates-cta" href="/cv-templates">
          <span>{content.ctaButton}</span>
          <span aria-hidden="true">→</span>
        </a>
      </div>
    </section>
  )
}
