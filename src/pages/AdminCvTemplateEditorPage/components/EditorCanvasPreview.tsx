import { AlertTriangle, ChevronLeft, ChevronRight, Maximize2, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useState } from 'react'

import type { AdminCvTemplatesTranslations } from '../../../i18n/types'
import {
  CANVAS_PAGE_HEIGHT,
  CANVAS_PAGE_WIDTH,
  type CanvasDocument,
} from '../../CvBuilderPage/canvas/canvas.types'
import { CanvasPreview } from '../../AdminCvTemplatesPage/ai-import/CanvasPreview'

type EditorCanvasPreviewProps = {
  canvas: CanvasDocument
  hasJsonError: boolean
  content: AdminCvTemplatesTranslations['editor']
}

const MIN_ZOOM = 50
const MAX_ZOOM = 140
const ZOOM_STEP = 15

export function EditorCanvasPreview({
  canvas,
  hasJsonError,
  content,
}: EditorCanvasPreviewProps) {
  const [pageIndex, setPageIndex] = useState(0)
  const [fitMode, setFitMode] = useState(true)
  const [zoomPercent, setZoomPercent] = useState(100)

  const totalPages = Math.max(1, canvas.pages.length)
  const safePageIndex = Math.min(pageIndex, totalPages - 1)
  const activePage = canvas.pages[safePageIndex]
  const isEmptyPage = !activePage || activePage.elements.length === 0

  useEffect(() => {
    if (pageIndex >= totalPages) {
      setPageIndex(Math.max(0, totalPages - 1))
    }
  }, [pageIndex, totalPages])

  const pageWidth = canvas.pageSize?.width || CANVAS_PAGE_WIDTH
  const pageHeight = canvas.pageSize?.height || CANVAS_PAGE_HEIGHT

  const paperStyle = fitMode
    ? {
        width: 'min(100%, 560px)',
      }
    : {
        width: `${Math.round((pageWidth * zoomPercent) / 100)}px`,
        maxWidth: 'none',
      }

  return (
    <section aria-label={content.preview.title} className="admin-cv-editor-preview">
      <header className="admin-cv-editor-preview__toolbar">
        <div className="admin-cv-editor-preview__pager">
          <button
            aria-label={content.preview.prevPage}
            disabled={safePageIndex <= 0}
            onClick={() => setPageIndex((current) => Math.max(0, current - 1))}
            type="button"
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {content.preview.pageOf
              .replace('{{current}}', String(safePageIndex + 1))
              .replace('{{total}}', String(totalPages))}
          </span>
          <button
            aria-label={content.preview.nextPage}
            disabled={safePageIndex >= totalPages - 1}
            onClick={() => setPageIndex((current) => Math.min(totalPages - 1, current + 1))}
            type="button"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="admin-cv-editor-preview__zoom">
          <button
            aria-pressed={fitMode}
            className={fitMode ? 'is-active' : undefined}
            onClick={() => setFitMode(true)}
            type="button"
          >
            <Maximize2 size={14} />
            <span>{content.preview.fit}</span>
          </button>
          <button
            aria-label={content.preview.zoomOut}
            disabled={!fitMode && zoomPercent <= MIN_ZOOM}
            onClick={() => {
              setFitMode(false)
              setZoomPercent((current) =>
                fitMode ? 85 : Math.max(MIN_ZOOM, current - ZOOM_STEP),
              )
            }}
            type="button"
          >
            <ZoomOut size={15} />
          </button>
          <span className="admin-cv-editor-preview__zoom-val">
            {fitMode ? content.preview.fit : `${zoomPercent}%`}
          </span>
          <button
            aria-label={content.preview.zoomIn}
            disabled={!fitMode && zoomPercent >= MAX_ZOOM}
            onClick={() => {
              setFitMode(false)
              setZoomPercent((current) =>
                fitMode ? 100 : Math.min(MAX_ZOOM, current + ZOOM_STEP),
              )
            }}
            type="button"
          >
            <ZoomIn size={15} />
          </button>
        </div>
      </header>

      {hasJsonError ? (
        <div className="admin-cv-editor-preview__banner is-warn" role="status">
          <AlertTriangle size={15} />
          <span>{content.preview.staleJsonWarning}</span>
        </div>
      ) : null}

      <div className="admin-cv-editor-preview__stage">
        <div
          className="admin-cv-editor-preview__paper"
          style={{
            ...paperStyle,
            aspectRatio: `${pageWidth} / ${pageHeight}`,
          }}
        >
          <CanvasPreview
            canvas={canvas}
            fallbackWidth={520}
            hidePager
            onPageIndexChange={setPageIndex}
            pageIndex={safePageIndex}
            pageLabel={(current, total) =>
              content.preview.pageOf
                .replace('{{current}}', String(current))
                .replace('{{total}}', String(total))
            }
          />
        </div>
        {isEmptyPage ? (
          <p className="admin-cv-editor-preview__empty-note">
            {content.preview.emptyCanvasNote}
          </p>
        ) : null}
      </div>
    </section>
  )
}
