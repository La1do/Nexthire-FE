import {
  useMemo,
  useState,
} from 'react';
import { AlertCircle, Loader2, RefreshCcw } from 'lucide-react';
import { Link } from 'react-router-dom';

import { useAsync } from '../../hooks/useAsync';
import { useLocale, useTranslations } from '../../i18n';
import { cvTemplatePresetService } from '../../services/cvTemplatePreset.service';
import { getCvTemplateUiMessages } from './../_components/cv-templates/cvTemplateMessages';
import {
  resolveCatalogViewState,
  type CvTemplateCategory,
} from './../_components/cv-templates/TemplateCatalog';

import {
  TemplateCard,
} from './components/TemplateCard';

import './cv-templates.css';

const CATEGORY_IDS: CvTemplateCategory[] = [
  'all',
  'it',
  'marketing',
  'sales',
  'hr',
];

function formatCount(template: string, count: number) {
  return template.replace('{{count}}', String(count));
}

export function CvTemplatesPage() {
  const { locale } = useLocale();
  const { pages } = useTranslations();
  const content = pages.cvTemplates;
  const uiMessages = getCvTemplateUiMessages(locale);
  const [reloadNonce, setReloadNonce] = useState(0);
  const presetsState = useAsync(
    () => cvTemplatePresetService.list({ includeCanvas: true }),
    [reloadNonce],
  );

  const [
    activeCategory,
    setActiveCategory,
  ] =
    useState<CvTemplateCategory>(
      'all',
    );

  const catalogState = useMemo(
    () =>
      resolveCatalogViewState({
        loading: presetsState.loading,
        error: presetsState.error,
        data: presetsState.data,
        locale,
      }),
    [locale, presetsState.data, presetsState.error, presetsState.loading],
  );

  const templates = catalogState.items;

  const categoryItems = useMemo(
    () =>
      CATEGORY_IDS.map((id) => ({
        id,
        count:
          id === 'all'
            ? templates.length
            : templates.filter((template) =>
              template.categories.includes(id),
            ).length,
        label: content.categories[id],
      })),
    [content.categories, templates],
  );

  const filteredTemplates =
    useMemo(
      () =>
        templates.filter(
          (template) =>
            activeCategory ===
              'all' ||
            template.categories.includes(
              activeCategory,
            ),
        ),
      [activeCategory, templates],
    );

  const firstTemplate = templates[0];
  const availableCategoryCount = CATEGORY_IDS.filter((id) => id !== 'all').length;

  return (
    <article className="cv-templates-page">
      <header className="cv-templates-hero">
        <div className="cv-templates-hero__copy">
          <p className="cv-templates-hero__inventory">{content.hero.inventoryLabel}</p>
          <h1>{content.hero.title}</h1>
          <p>{content.hero.description}</p>
          <div className="cv-templates-hero__actions">
            {firstTemplate ? (
              <Link className="cv-templates-button cv-templates-button--primary" to={`/cv-builder/${firstTemplate.id}`}>
                <span>{content.hero.primaryAction}</span>
                <span aria-hidden="true">→</span>
              </Link>
            ) : null}
            <a className="cv-templates-button cv-templates-button--secondary" href="#cv-template-list">
              <span>{content.hero.secondaryAction}</span>
              <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>

        <dl className="cv-templates-stats" aria-label={content.routeLabel}>
          <div>
            <dt>
              {catalogState.status === 'loading'
                ? '…'
                : formatCount(content.stats.readyTemplates, templates.length)}
            </dt>
            <dd>{content.card.readyLabel}</dd>
          </div>
          <div>
            <dt>{formatCount(content.stats.categoryGroups, availableCategoryCount)}</dt>
            <dd>{content.filters.label}</dd>
          </div>
          <div>
            <dt>{content.stats.exportReady}</dt>
            <dd>PDF</dd>
          </div>
        </dl>
      </header>

      <section aria-labelledby="cv-template-list-title" className="cv-templates-catalog" id="cv-template-list">
        <div className="cv-templates-section-head">
          <div>
            <h2 id="cv-template-list-title">{content.routeLabel}</h2>
            <p>
              {catalogState.status === 'loading'
                ? uiMessages.catalog.loadingTitle
                : formatCount(content.filters.countLabel, filteredTemplates.length)}
            </p>
          </div>
        </div>

        <div aria-label={content.filters.label} className="cv-templates-filter">
          {categoryItems.map((category) => {
            const isActive = activeCategory === category.id;

            return (
              <button
                aria-pressed={isActive}
                className={isActive ? 'is-active' : ''}
                disabled={catalogState.status !== 'ready'}
                key={category.id}
                onClick={() => setActiveCategory(category.id)}
                type="button"
              >
                <span>{category.label}</span>
                <small>{category.count}</small>
              </button>
            );
          })}
        </div>

        {catalogState.status === 'loading' ? (
          <div
            aria-busy="true"
            className="cv-templates-status cv-templates-status--loading"
            role="status"
          >
            <div className="cv-templates-status__head">
              <Loader2 aria-hidden="true" className="cv-templates-spinner" size={18} />
              <div>
                <h3>{uiMessages.catalog.loadingTitle}</h3>
                <p>{uiMessages.catalog.loadingDescription}</p>
              </div>
            </div>
            <div aria-hidden="true" className="cv-templates-skeleton-grid">
              {[0, 1, 2].map((index) => (
                <div className="cv-template-card cv-template-card--skeleton" key={index}>
                  <div className="cv-template-card__media cv-template-card__media--skeleton" />
                  <div className="cv-template-card__body">
                    <span className="cv-template-skeleton-line cv-template-skeleton-line--title" />
                    <span className="cv-template-skeleton-line" />
                    <span className="cv-template-skeleton-line cv-template-skeleton-line--cta" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : catalogState.status === 'error' ? (
          <div className="cv-templates-status cv-templates-status--error" role="alert">
            <div className="cv-templates-status__head">
              <AlertCircle aria-hidden="true" size={20} />
              <div>
                <h3>{uiMessages.catalog.errorTitle}</h3>
                <p>{uiMessages.catalog.errorDescription}</p>
              </div>
            </div>
            <button
              className="cv-templates-retry-button"
              onClick={() => setReloadNonce((current) => current + 1)}
              type="button"
            >
              <RefreshCcw aria-hidden="true" size={16} />
              <span>{uiMessages.catalog.retry}</span>
            </button>
          </div>
        ) : filteredTemplates.length ? (
          <>
            {catalogState.isBuiltInFallback ? (
              <p className="cv-templates-fallback-notice" role="status">
                {uiMessages.catalog.builtInFallbackNotice}
              </p>
            ) : null}
            <div className="cv-templates-grid">
              {filteredTemplates.map((template) => (
                <TemplateCard
                  categoryLabels={content.categories}
                  key={template.id}
                  labels={content.card}
                  template={template}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="cv-templates-empty">
            <h3>{content.filters.emptyTitle}</h3>
            <p>{content.filters.emptyDescription}</p>
          </div>
        )}
      </section>

      <section aria-label={content.notes.title} className="cv-templates-support">
        <div className="cv-templates-notes">
          <h2>{content.notes.title}</h2>
          <ul>
            {content.notes.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="cv-templates-upcoming">
          <div>
            <h2>{content.upcoming.title}</h2>
            <p>{content.upcoming.description}</p>
          </div>
          <div className="cv-templates-upcoming__grid">
            {content.upcoming.items.map((item) => (
              <article aria-disabled="true" className="cv-template-upcoming-card" key={item.name}>
                <span>{content.upcoming.badge}</span>
                <h3>{item.name}</h3>
                <p>{item.description}</p>
                <small>{item.category}</small>
              </article>
            ))}
          </div>
        </div>
      </section>
    </article>
  );
}

export default CvTemplatesPage;
