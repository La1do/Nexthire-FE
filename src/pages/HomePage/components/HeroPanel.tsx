import type { HomeTranslations } from '../../../i18n/types'
import type { HeroStatView } from '../types'
import { JobSearchBar } from './JobSearchBar'

type HeroPanelProps = {
  content: HomeTranslations['hero']
  locationOptions?: ReadonlyArray<string>
  stats: ReadonlyArray<HeroStatView>
}

export function HeroPanel({ content, locationOptions, stats }: HeroPanelProps) {
  return (
    <section className="home-hero">
      <div className="home-hero-glow" aria-hidden="true" />
      <div className="home-hero-stage">
        <div className="home-hero-copy">
          <h1>{content.title}</h1>
          <p className="home-hero-description">{content.description}</p>
        </div>

        <div className="home-hero-search">
          <JobSearchBar content={content} locationOptions={locationOptions} />
        </div>

        {stats.length ? (
          <div className="home-hero-stats">
            {stats.map((stat) => (
              <div className="home-hero-stat-item" key={stat.label}>
                <strong>{stat.value}</strong>
                <small>{stat.label}</small>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}
