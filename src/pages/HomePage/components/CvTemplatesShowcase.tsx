import { useMemo } from 'react'
import { useAsync } from '../../../hooks/useAsync'
import { useLocale } from '../../../i18n'
import type { HomeTranslations } from '../../../i18n/types'
import { cvTemplatePresetService } from '../../../services/cvTemplatePreset.service'
import type { PublicCvTemplatePreset } from '../../../types/cvTemplatePreset.types'
import { CV_TEMPLATE_CATALOG } from '../../_components/cv-templates/TemplateCatalog'

type CvTemplatesShowcaseProps = {
  content: HomeTranslations['cvTemplatesShowcase']
}

type HomeTemplateItem = {
  id: string
  name: string
  description: string
  thumbnail: string
}

function pickLocalizedText(value: Record<'vi' | 'en' | 'ja', string>, locale: string) {
  return value[locale as 'vi' | 'en' | 'ja'] || value.vi || value.en || value.ja
}

function mapPresetToCard(preset: PublicCvTemplatePreset, locale: string): HomeTemplateItem {
  const fallbackThumb =
    CV_TEMPLATE_CATALOG.find((item) => item.id === preset.key)?.thumbnail ??
    CV_TEMPLATE_CATALOG[0]?.thumbnail ??
    ''

  return {
    id: preset.key,
    name: pickLocalizedText(preset.name, locale),
    description: pickLocalizedText(preset.description, locale),
    thumbnail: preset.thumbnailUrl ?? fallbackThumb,
  }
}

export function CvTemplatesShowcase({ content }: CvTemplatesShowcaseProps) {
  const { locale } = useLocale()
  const presetsState = useAsync(
    () => cvTemplatePresetService.list({ includeCanvas: false }),
    [],
  )

  const templates = useMemo<HomeTemplateItem[]>(() => {
    const remote = (presetsState.data ?? []).map((item) => mapPresetToCard(item, locale))
    if (remote.length > 0) {
      return remote.slice(0, 4)
    }

    return CV_TEMPLATE_CATALOG.slice(0, 4).map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      thumbnail: item.thumbnail,
    }))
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
        {templates.map((template) => (
          <article className="home-cv-template-card" key={template.id}>
            <a className="home-cv-template-media" href={`/cv-builder/${template.id}`}>
              <img alt={template.name} decoding="async" loading="lazy" src={template.thumbnail} />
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
        ))}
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
