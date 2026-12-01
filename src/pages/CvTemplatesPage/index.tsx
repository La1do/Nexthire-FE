import {
  useMemo,
  useState,
} from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Loader2,
  RefreshCcw,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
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
  const [query, setQuery] = useState('');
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

  const normalizedQuery = query.trim().toLowerCase();

  const filteredTemplates =
    useMemo(
      () =>
        templates.filter((template) => {
          const matchesCategory =
            activeCategory === 'all' || template.categories.includes(activeCategory);

          if (!matchesCategory) {
            return false;
          }

          if (!normalizedQuery) {
            return true;
          }

          const haystack = `${template.name} ${template.description}`.toLowerCase();
          return haystack.includes(normalizedQuery);
        }),
      [activeCategory, normalizedQuery, templates],
    );

  const firstTemplate = templates[0];
  const activeCategoryCount =
    categoryItems.filter((category) => category.id !== 'all' && category.count > 0).length ||
    CATEGORY_IDS.filter((id) => id !== 'all').length;
  const inventoryText =
    catalogState.status === 'loading'
      ? '…'
      : catalogState.isBuiltInFallback
        ? content.hero.inventoryLabel
        : `${formatCount(content.stats.readyTemplates, templates.length)} · ${content.stats.exportReady}`;
  const hasActiveFilters = Boolean(normalizedQuery || activeCategory !== 'all');

  function handleBrowseClick(event: React.MouseEvent<HTMLAnchorElement>) {
    const target = document.getElementById('cv-template-list');
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resetFilters() {
    setQuery('');
    setActiveCategory('all');
  }

  return (
    <article className="cv-templates-page">
      <header className="cv-templates-hero">
        <div aria-hidden="true" className="cv-templates-hero-glow" />
        <div className="cv-templates-hero-stage">
          <p className="cv-templates-hero__inventory">
            <Sparkles aria-hidden="true" size={14} />
            <span>{inventoryText}</span>
          </p>

          <div className="cv-templates-hero__copy">
            <h1>{content.hero.title}</h1>
            <p className="cv-templates-hero__description">{content.hero.description}</p>
          </div>

          <form
            className="cv-templates-search-bar"
            onSubmit={(event) => {
              event.preventDefault();
              document
                .getElementById('cv-template-list')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            <div className="cv-templates-search-fields">
              <label className="cv-templates-search-field">
                <span>{content.filters.searchPlaceholder}</span>
                <span className="cv-templates-search-input-row">
                  <Search aria-hidden="true" />
                  <input
                    autoComplete="off"
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={content.filters.searchPlaceholder}
                    type="search"
                    value={query}
                  />
                </span>
              </label>

              {firstTemplate ? (
                <Link
                  className="cv-templates-search-cta"
                  to={`/cv-builder/${firstTemplate.id}`}
                >
                  <span>{content.hero.primaryAction}</span>
                  <ArrowRight aria-hidden="true" size={16} />
                </Link>
              ) : (
                <a
                  className="cv-templates-search-cta"
                  href="#cv-template-list"
                  onClick={handleBrowseClick}
                >
                  <span>{content.hero.secondaryAction}</span>
                  <ArrowDown aria-hidden="true" size={16} />
                </a>
              )}
            </div>

            <div className="cv-templates-hero__chips">
              <a
                className="cv-templates-hero-chip"
                href="#cv-template-list"
                onClick={handleBrowseClick}
              >
                <span>{content.hero.secondaryAction}</span>
                <ArrowDown aria-hidden="true" size={14} />
              </a>

              {hasActiveFilters ? (
                <button
                  className="cv-templates-hero-chip cv-templates-hero-chip--reset"
                  onClick={resetFilters}
                  type="button"
                >
                  <RotateCcw aria-hidden="true" size={13} />
                  <span>{content.filters.reset}</span>
                </button>
              ) : null}
            </div>
          </form>

          <dl aria-label={content.routeLabel} className="cv-templates-stats">
            <div className="cv-templates-stat-item">
              <dt>
                {catalogState.status === 'loading'
                  ? '…'
                  : formatCount(content.stats.readyTemplates, templates.length)}
              </dt>
              <dd>{content.card.readyLabel}</dd>
            </div>
            <div className="cv-templates-stat-item">
              <dt>{formatCount(content.stats.categoryGroups, activeCategoryCount)}</dt>
              <dd>{content.filters.label}</dd>
            </div>
            <div className="cv-templates-stat-item">
              <dt>{content.stats.exportReady}</dt>
              <dd>PDF</dd>
            </div>
          </dl>
        </div>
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
            {hasActiveFilters ? (
              <button
                className="cv-templates-empty-reset"
                onClick={resetFilters}
                type="button"
              >
                {content.filters.reset}
              </button>
            ) : null}
          </div>
        )}
      </section>
    </article>
  );
}

export default CvTemplatesPage;
