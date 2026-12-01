import { type FormEvent, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { HomeTranslations } from '../../../i18n/types'

type HomeFaqSectionProps = {
  faq: HomeTranslations['faq']
  newsletter: HomeTranslations['newsletter']
}

export function HomeFaqSection({ faq, newsletter }: HomeFaqSectionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0)
  const [subscribed, setSubscribed] = useState(false)

  const handleSubscribe = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubscribed(true)
  }

  return (
    <section className="home-section home-faq-section" data-home-reveal>
      <div className="home-faq-layout">
        <div className="home-faq-sidebar">
          <h2>{faq.title}</h2>
          <p className="home-faq-subtitle">{faq.subtitle}</p>

          <div className="home-faq-alert-card">
            <strong>{faq.supportTitle}</strong>
            <p>{faq.supportDescription}</p>
            <form className="home-faq-alert-form" onSubmit={handleSubscribe}>
              <input
                aria-label={newsletter.emailLabel}
                autoComplete="email"
                name="email"
                placeholder={newsletter.emailPlaceholder}
                required
                type="email"
              />
              <button type="submit">{newsletter.submit}</button>
            </form>
            <small>{subscribed ? newsletter.mockLines[0] : newsletter.emailHelper}</small>
          </div>
        </div>

        <div className="home-faq-list">
          {faq.items.map((item, index) => {
            const isOpen = openIndex === index
            const panelId = `home-faq-panel-${index}`

            return (
              <div className={`home-faq-item${isOpen ? ' is-open' : ''}`} key={item.question}>
                <button
                  aria-controls={panelId}
                  aria-expanded={isOpen}
                  className="home-faq-trigger"
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  type="button"
                >
                  <span>{item.question}</span>
                  <ChevronDown aria-hidden="true" className="home-faq-chevron" size={18} />
                </button>
                <div aria-hidden={!isOpen} className="home-faq-answer" id={panelId}>
                  <div className="home-faq-answer-inner">
                    <p>{item.answer}</p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
