import { FilePlus2, FileUp, LayoutTemplate } from 'lucide-react'
import { useMemo } from 'react'

import type { AdminCvTemplatesTranslations } from '../../../i18n/types'
import type { CanvasDocument } from '../../CvBuilderPage/canvas/canvas.types'
import { CvTemplatePreview } from '../../_components/cv-templates/CvTemplatePreview'
import { getCvTemplateUiMessages } from '../../_components/cv-templates/cvTemplateMessages'
import { AiCanvasImportPanel } from '../../AdminCvTemplatesPage/ai-import/AiCanvasImportPanel'
import {
  ADMIN_STARTER_IDS,
  getStarterOptionMeta,
  type AdminStarterId,
} from '../../AdminCvTemplatesPage/starterDrafts'

export type EditorDesignSource = 'starter' | 'pdf' | 'blank'

type SourcePickerPanelProps = {
  activeSource: EditorDesignSource
  selectedStarter: AdminStarterId
  locale: string
  content: AdminCvTemplatesTranslations
  onChangeSourceTab: (source: EditorDesignSource) => void
  onSelectStarter: (starterId: AdminStarterId) => void
  onSelectBlank: () => void
  onApplyPdfCanvas: (canvas: CanvasDocument) => Promise<void> | void
}

export function SourcePickerPanel({
  activeSource,
  selectedStarter,
  locale,
  content,
  onChangeSourceTab,
  onSelectStarter,
  onSelectBlank,
  onApplyPdfCanvas,
}: SourcePickerPanelProps) {
  const uiMessages = getCvTemplateUiMessages(locale)
  const builtInStarters = useMemo(
    () =>
      ADMIN_STARTER_IDS.filter((id) => id !== 'blank').map((id) =>
        getStarterOptionMeta(id, locale),
      ),
    [locale],
  )

  return (
    <section className="admin-cv-editor-card">
      <div className="admin-cv-editor-card__head">
        <h2>{content.editor.source.title}</h2>
        <p>{content.editor.source.description}</p>
      </div>

      <div className="admin-cv-editor-source-tabs" role="tablist">
        <button
          aria-selected={activeSource === 'starter'}
          className={activeSource === 'starter' ? 'is-active' : undefined}
          onClick={() => onChangeSourceTab('starter')}
          role="tab"
          type="button"
        >
          <LayoutTemplate size={15} />
          <span>{content.editor.source.startersTab}</span>
        </button>
        <button
          aria-selected={activeSource === 'pdf'}
          className={activeSource === 'pdf' ? 'is-active' : undefined}
          onClick={() => onChangeSourceTab('pdf')}
          role="tab"
          type="button"
        >
          <FileUp size={15} />
          <span>{content.editor.source.pdfTab}</span>
        </button>
        <button
          aria-selected={activeSource === 'blank'}
          className={activeSource === 'blank' ? 'is-active' : undefined}
          onClick={() => onSelectBlank()}
          role="tab"
          type="button"
        >
          <FilePlus2 size={15} />
          <span>{content.editor.source.blankTab}</span>
        </button>
      </div>

      {activeSource === 'starter' ? (
        <div
          aria-label={uiMessages.adminStarters.title}
          className="admin-cv-editor-starter-grid"
          role="radiogroup"
        >
          {builtInStarters.map((option) => {
            const isSelected = selectedStarter === option.id
            return (
              <button
                aria-checked={isSelected}
                className={`admin-cv-editor-starter-card${isSelected ? ' is-selected' : ''}`}
                key={option.id}
                onClick={() => onSelectStarter(option.id)}
                role="radio"
                type="button"
              >
                <span aria-hidden="true" className="admin-cv-editor-starter-card__thumb">
                  {option.canvas ? (
                    <CvTemplatePreview canvas={option.canvas} fallbackWidth={96} />
                  ) : null}
                </span>
                <span className="admin-cv-editor-starter-card__copy">
                  <strong>{option.title}</strong>
                  <small>{option.description}</small>
                </span>
              </button>
            )
          })}
        </div>
      ) : null}

      {activeSource === 'pdf' ? (
        <AiCanvasImportPanel content={content.aiImport} onApply={onApplyPdfCanvas} />
      ) : null}

      {activeSource === 'blank' ? (
        <div className="admin-cv-editor-blank-guide">
          <FilePlus2 aria-hidden="true" size={20} />
          <div>
            <strong>{content.editor.source.blankNoticeTitle}</strong>
            <p>{content.editor.source.blankNoticeDescription}</p>
          </div>
        </div>
      ) : null}
    </section>
  )
}
