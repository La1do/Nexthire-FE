import { useState } from 'react'
import { Building2, CalendarClock, Check, ShieldCheck } from 'lucide-react'
import type { HomeTranslations } from '../../../i18n/types'

type ApplicationTrackerBandProps = {
  content: HomeTranslations['applicationTracker']
}

function getCompanyInitials(companyMeta: string): string {
  const companyName = companyMeta.split('·')[0]?.trim() ?? ''
  const words = companyName.split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'NH'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase()
}

export function ApplicationTrackerBand({ content }: ApplicationTrackerBandProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const activeApplication = content.applications[activeIndex] ?? content.applications[0]

  if (!activeApplication) {
    return null
  }

  const companyInitials = getCompanyInitials(activeApplication.companyMeta)

  return (
    <section className="home-tracker-band" data-home-reveal>
      <div className="home-tracker-band-inner">
        <div className="home-tracker-band-copy">
          <span className="home-tracker-eyebrow">
            <ShieldCheck aria-hidden="true" size={14} />
            <span>{content.eyebrow}</span>
          </span>
          <h2>{content.title}</h2>
          <p className="home-tracker-description">{content.description}</p>
          <ul className="home-tracker-bullets">
            {content.bullets.map((bullet) => (
              <li key={bullet}>
                <span className="home-tracker-bullet-icon" aria-hidden="true">
                  <Check size={14} />
                </span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
          <div className="home-tracker-actions">
            <a className="home-tracker-cta" href={content.href}>
              <span>{content.cta}</span>
              <span aria-hidden="true">→</span>
            </a>
            <a className="home-tracker-secondary-cta" href={content.secondaryHref}>
              {content.secondaryCta}
            </a>
          </div>
        </div>

        <div className="home-tracker-stage">
          <div className="home-tracker-stage-top">
            <div className="home-tracker-live-heading">
              <span className="home-tracker-live-dot" aria-hidden="true" />
              <span className="home-tracker-preview-header">{content.cardHeader}</span>
            </div>

            {content.applications.length > 1 ? (
              <div
                aria-label={content.cardSwitcherLabel}
                className="home-tracker-tabs"
                role="tablist"
              >
                {content.applications.map((application, index) => {
                  const isSelected = index === activeIndex
                  return (
                    <button
                      aria-selected={isSelected}
                      className={`home-tracker-tab${isSelected ? ' is-active' : ''}`}
                      key={application.id}
                      onClick={() => setActiveIndex(index)}
                      role="tab"
                      type="button"
                    >
                      {application.tabLabel}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>

          <div className="home-tracker-main-card">
            <div className="home-tracker-card-header">
              <div className="home-tracker-company-badge" aria-hidden="true">
                {companyInitials}
              </div>

              <div className="home-tracker-job-info">
                <div className="home-tracker-title-row">
                  <strong className="home-tracker-job-title">{activeApplication.jobTitle}</strong>
                  <span
                    className={`home-tracker-stage-badge is-${activeApplication.statusTone}`}
                  >
                    {activeApplication.statusBadge}
                  </span>
                </div>
                <span className="home-tracker-company-meta">
                  <Building2 aria-hidden="true" size={13} />
                  <span>{activeApplication.companyMeta}</span>
                </span>
              </div>
            </div>

            <div className="home-tracker-salary-strip">
              <span className="home-tracker-salary-caption">{content.cardSubtitle}</span>
              <span className="home-tracker-salary-pill">
                <small>{activeApplication.salaryLabel}</small>
                <strong>{activeApplication.salaryValue}</strong>
              </span>
            </div>

            <ol className="home-tracker-stepper">
              {activeApplication.steps.map((step, index) => (
                <li
                  className={`home-tracker-step is-${step.state}`}
                  key={step.label}
                >
                  <span className="home-tracker-step-node" aria-hidden="true">
                    {step.state === 'completed' ? (
                      <Check size={13} strokeWidth={2.75} />
                    ) : (
                      <span>{index + 1}</span>
                    )}
                  </span>
                  <strong className="home-tracker-step-label">{step.label}</strong>
                  <span className="home-tracker-step-time">{step.time}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className={`home-tracker-floating-event is-${activeApplication.statusTone}`}>
            <div className="home-tracker-schedule-head">
              <span className="home-tracker-schedule-label">
                <CalendarClock aria-hidden="true" size={14} />
                <span>{activeApplication.scheduleLabel}</span>
              </span>
              <span
                className={`home-tracker-schedule-badge is-${activeApplication.statusTone}`}
              >
                {activeApplication.scheduleBadge}
              </span>
            </div>
            <strong className="home-tracker-schedule-title">
              {activeApplication.scheduleTitle}
            </strong>
            <p>{activeApplication.scheduleNote}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
