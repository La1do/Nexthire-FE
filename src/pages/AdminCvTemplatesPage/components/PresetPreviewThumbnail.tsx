import { FileWarning, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type { AdminCvTemplatesTranslations } from '../../../i18n/types'
import type { AdminCvTemplatePreset } from '../../../types/cvTemplatePreset.types'
import { CvTemplatePreview } from '../../_components/cv-templates/CvTemplatePreview'
import { useLazyPresetCanvas } from '../useLazyPresetCanvas'

type PresetPreviewThumbnailProps = {
  preset: AdminCvTemplatePreset
  labels: AdminCvTemplatesTranslations['library']
}

export function PresetPreviewThumbnail({ preset, labels }: PresetPreviewThumbnailProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [failedThumbnailUrl, setFailedThumbnailUrl] = useState<string | null>(null)
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined')

  const showImage = Boolean(preset.thumbnailUrl && failedThumbnailUrl !== preset.thumbnailUrl)
  const needsCanvas = !showImage

  useEffect(() => {
    if (!needsCanvas || inView) {
      return
    }
    const node = containerRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true)
          observer.disconnect()
        }
      },
      { rootMargin: '140px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [inView, needsCanvas])

  const lazy = useLazyPresetCanvas({
    presetId: preset.id,
    initialCanvas: preset.canvas,
    needsCanvas,
    inView,
  })

  return (
    <div className="admin-cv-card__paper" ref={containerRef}>
      {showImage ? (
        <img
          alt=""
          decoding="async"
          loading="lazy"
          onError={() => setFailedThumbnailUrl(preset.thumbnailUrl ?? null)}
          src={preset.thumbnailUrl ?? undefined}
        />
      ) : lazy.status === 'ready' && lazy.canvas ? (
        <CvTemplatePreview
          canvas={lazy.canvas}
          className="admin-cv-card__canvas"
          fallbackWidth={260}
        />
      ) : lazy.status === 'error' ? (
        <div className="admin-cv-card__placeholder admin-cv-card__placeholder--error" role="status">
          <FileWarning size={20} />
          <span>{labels.previewUnavailable}</span>
          <button
            className="admin-cv-card__retry"
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              lazy.retry()
            }}
            type="button"
          >
            <RotateCcw size={13} />
            <span>{labels.previewRetry}</span>
          </button>
        </div>
      ) : lazy.status === 'empty' ? (
        <div className="admin-cv-card__placeholder">
          <span>{labels.noPreview}</span>
        </div>
      ) : (
        <div
          aria-label={labels.previewLoading}
          className="admin-cv-card__skeleton"
          role="status"
        >
          <span className="admin-cv-card__skeleton-bar is-title" />
          <span className="admin-cv-card__skeleton-bar is-sub" />
          <span className="admin-cv-card__skeleton-bar" />
          <span className="admin-cv-card__skeleton-bar is-short" />
        </div>
      )}
    </div>
  )
}
