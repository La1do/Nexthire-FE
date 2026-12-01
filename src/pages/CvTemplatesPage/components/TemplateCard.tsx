import { useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';

import type {
  CvTemplatesTranslations,
} from '../../../i18n/types';

import { CvTemplatePreview } from '../../_components/cv-templates/CvTemplatePreview';
import type {
  CvTemplateCatalogItem,
  CvTemplateCategory,
} from './../../_components/cv-templates/TemplateCatalog';

interface TemplateCardProps {
  categoryLabels: Record<CvTemplateCategory, string>;
  labels: CvTemplatesTranslations['card'];
  template: CvTemplateCatalogItem;
}

export const TemplateCard = ({
  categoryLabels,
  labels,
  template,
}: TemplateCardProps) => {
  const [failedThumbnailUrl, setFailedThumbnailUrl] = useState<string | null>(null);
  const categories = template.categories.filter(
    (category) => category !== 'all',
  );
  const visibleCategories = categories.slice(0, 2);
  const hiddenCategoryCount = categories.length - visibleCategories.length;
  const showImage = Boolean(template.thumbnail && failedThumbnailUrl !== template.thumbnail);

  return (
    <article className="cv-template-card">
      <Link
        aria-label={labels.previewAlt.replace('{{name}}', template.name)}
        className="cv-template-card__media"
        to={`/cv-builder/${template.id}`}
      >
        {showImage ? (
          <img
            alt=""
            decoding="async"
            onError={() => setFailedThumbnailUrl(template.thumbnail ?? null)}
            src={template.thumbnail ?? undefined}
          />
        ) : template.canvas?.pages?.length ? (
          <CvTemplatePreview
            canvas={template.canvas}
            className="cv-template-card__preview"
          />
        ) : (
          <div aria-hidden="true" className="cv-template-card__fallback">
            <span>{template.name}</span>
          </div>
        )}
      </Link>

      <div className="cv-template-card__body">
        <div className="cv-template-card__content">
          <div className="cv-template-card__title-row">
            <h2>{template.name}</h2>
            <span className="cv-template-card__ready">
              <CheckCircle2 aria-hidden="true" size={13} />
              <span>{labels.readyLabel}</span>
            </span>
          </div>

          <p className="cv-template-card__description">{template.description}</p>

          <dl className="cv-template-card__meta">
            <dt>{labels.categoriesLabel}</dt>
            <dd>
              {visibleCategories.map((category) => (
                <span key={category}>{categoryLabels[category]}</span>
              ))}
              {hiddenCategoryCount > 0 ? <span>+{hiddenCategoryCount}</span> : null}
            </dd>
          </dl>
        </div>

        <Link className="cv-template-card__action" to={`/cv-builder/${template.id}`}>
          <span>{labels.useTemplate}</span>
          <ArrowRight aria-hidden="true" size={15} />
        </Link>
      </div>
    </article>
  );
};

export default TemplateCard;
