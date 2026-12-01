import { Archive, CheckCircle2, PencilLine, Undo2 } from 'lucide-react'
import { Link } from 'react-router-dom'

import type { AdminCvTemplatesTranslations } from '../../../i18n/types'
import type { AdminCvTemplatePreset } from '../../../types/cvTemplatePreset.types'
import { AdminActionMenu } from '../../_components/admin/AdminActionMenu'
import { categoryLabel, localizedText, statusLabel } from '../cvTemplateHelpers'
import { PresetPreviewThumbnail } from './PresetPreviewThumbnail'

export type TemplatePendingAction = {
  presetId: string
  name: string
  action: 'publish' | 'archive' | 'restore'
}

type TemplateGalleryCardProps = {
  preset: AdminCvTemplatePreset
  locale: string
  content: AdminCvTemplatesTranslations
  returnTo: string
  onRequestAction: (action: TemplatePendingAction) => void
}

export function TemplateGalleryCard({
  preset,
  locale,
  content,
  returnTo,
  onRequestAction,
}: TemplateGalleryCardProps) {
  const displayName = localizedText(preset.name, locale) || preset.key
  const editPath = `/admin/cv-templates/${preset.id}/edit`
  const visibleCategories = preset.categories.slice(0, 2)
  const hiddenCount = Math.max(0, preset.categories.length - visibleCategories.length)
  const allCategoriesText = preset.categories
    .map((item) => categoryLabel(content, item))
    .join(', ')

  const actionItems =
    preset.status === 'ARCHIVED'
      ? [
          {
            icon: <Undo2 size={14} />,
            label: content.actions.restore,
            tone: 'success' as const,
            onClick: () =>
              onRequestAction({
                presetId: preset.id,
                name: displayName,
                action: 'restore',
              }),
          },
        ]
      : [
          ...(preset.status !== 'PUBLISHED'
            ? [
                {
                  icon: <CheckCircle2 size={14} />,
                  label: content.actions.publish,
                  tone: 'success' as const,
                  onClick: () =>
                    onRequestAction({
                      presetId: preset.id,
                      name: displayName,
                      action: 'publish',
                    }),
                },
              ]
            : []),
          {
            icon: <Archive size={14} />,
            label: content.actions.archive,
            tone: 'warning' as const,
            onClick: () =>
              onRequestAction({
                presetId: preset.id,
                name: displayName,
                action: 'archive',
              }),
          },
        ]

  return (
    <article className="admin-cv-card">
      <Link
        aria-label={`${content.actions.edit}: ${displayName}`}
        className="admin-cv-card__media"
        state={{ returnTo }}
        to={editPath}
      >
        <PresetPreviewThumbnail labels={content.library} preset={preset} />
      </Link>

      <div className="admin-cv-card__body">
        <div className="admin-cv-card__head">
          <h2 className="admin-cv-card__title">
            <Link state={{ returnTo }} to={editPath}>
              {displayName}
            </Link>
          </h2>
          <span
            className={`admin-cv-template-status admin-cv-template-status--${preset.status.toLowerCase()}`}
          >
            {statusLabel(content, preset.status)}
          </span>
        </div>

        <div
          aria-label={`${content.library.allCategoriesLabel}: ${allCategoriesText}`}
          className="admin-cv-card__categories"
          title={allCategoriesText}
        >
          {visibleCategories.map((item) => (
            <span className="admin-cv-template-badge" key={item}>
              {categoryLabel(content, item)}
            </span>
          ))}
          {hiddenCount > 0 ? (
            <span
              className="admin-cv-template-badge admin-cv-template-badge--more"
              title={allCategoriesText}
            >
              {content.library.categoriesMore.replace('{{count}}', String(hiddenCount))}
            </span>
          ) : null}
        </div>

        <div className="admin-cv-card__actions">
          <Link className="admin-cv-card__edit-btn" state={{ returnTo }} to={editPath}>
            <PencilLine size={15} />
            <span>{content.actions.edit}</span>
          </Link>
          <AdminActionMenu items={actionItems} label={content.table.columns.actions} />
        </div>
      </div>
    </article>
  )
}
