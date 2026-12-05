import { Check, Sparkles } from 'lucide-react'
import type { HomeTranslations } from '../../../i18n/types'

type AiShowcaseBandProps = {
  content: HomeTranslations['aiShowcase']
}

export function AiShowcaseBand({ content }: AiShowcaseBandProps) {
  return (
    <section className="home-ai-band" data-home-reveal>
      <div className="home-ai-band-inner">
        <div className="home-ai-band-copy">
          <span className="home-ai-eyebrow">
            <Sparkles aria-hidden="true" size={14} />
            <span>{content.eyebrow}</span>
          </span>
          <h2>{content.title}</h2>
          <p className="home-ai-description">{content.description}</p>
          <ul className="home-ai-bullets">
            {content.bullets.map((bullet) => (
              <li key={bullet}>
                <span className="home-ai-bullet-icon" aria-hidden="true">
                  <Check size={14} />
                </span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
          <a className="home-ai-cta" href={content.href}>
            <span>{content.cta}</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>

        <div className="home-ai-preview-card" aria-hidden="true">
          <div className="home-ai-preview-top">
            <span className="home-ai-preview-header">{content.cardHeader}</span>
            <span className="home-ai-score-pill">
              <small>{content.cardScoreLabel}</small>
              <strong>{content.cardScoreValue}</strong>
            </span>
          </div>

          <p className="home-ai-preview-role">{content.cardCandidate}</p>

          <div className="home-ai-metrics">
            {content.cardMetrics.map((metric) => (
              <div className="home-ai-metric-row" key={metric.label}>
                <div className="home-ai-metric-labels">
                  <span>{metric.label}</span>
                  <strong>{metric.score}</strong>
                </div>
                <div className="home-ai-metric-track">
                  <span style={{ width: metric.width }} />
                </div>
              </div>
            ))}
          </div>

          <div className="home-ai-preview-summary">
            <p>{content.cardSummary}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
