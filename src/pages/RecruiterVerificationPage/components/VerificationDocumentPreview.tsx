import { useEffect, useId, useRef, useState } from 'react'
import type { RecruiterVerificationTranslations } from '../../../i18n/types'
import { companyService } from '../../../services/company.service'
import type { CompanyVerificationDocument, CompanyVerificationDocumentDownload } from '../../../types/company.types'
import { PdfCvViewer } from '../../RecruiterApplicationsPage/components/PdfCvViewer'
import './verification-document-preview.css'

const previewImages = new Set(['image/jpeg', 'image/png', 'image/webp'])

type VerificationDocumentPreviewProps = {
  document: CompanyVerificationDocument
  onClose: () => void
  translations: RecruiterVerificationTranslations['documents']
}

export function VerificationDocumentPreview({ document, onClose, translations }: VerificationDocumentPreviewProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  const [download, setDownload] = useState<CompanyVerificationDocumentDownload | null>(null)
  const [failed, setFailed] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const { companyId, documentId } = document
  useEffect(() => {
    const controller = new AbortController()
    void companyService.getVerificationDocumentDownload(companyId, documentId, controller.signal)
      .then((result) => {
        const url = new URL(result.url)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Invalid document URL')
        if (!controller.signal.aborted) setDownload(result)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [attempt, companyId, documentId])

  return (
    <dialog
      aria-labelledby={headingId}
      className="verification-document-preview"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      ref={dialogRef}
    >
      <header className="verification-document-preview__header">
        <h2 id={headingId}>{download?.fileName ?? document.fileName ?? translations.types[document.type]}</h2>
        <button onClick={onClose} type="button">{translations.previewClose}</button>
      </header>
      {download ? (
        <>
          <div className="verification-document-preview__body">
            {download.mimeType.toLowerCase() === 'application/pdf' ? (
              <PdfCvViewer fileName={download.fileName} url={download.url} />
            ) : previewImages.has(download.mimeType.toLowerCase()) ? (
              imageFailed ? <p role="alert">{translations.previewError}</p> : (
                <img alt={download.fileName} onError={() => setImageFailed(true)} src={download.url} />
              )
            ) : <p>{translations.previewUnsupported}</p>}
          </div>
          <a className="verification-document-preview__original" href={download.url} rel="noopener noreferrer" target="_blank">
            {translations.openOriginal}
          </a>
        </>
      ) : failed ? (
        <div className="verification-document-preview__body">
          <p role="alert">{translations.previewError}</p>
          <button onClick={() => { setFailed(false); setAttempt((current) => current + 1) }} type="button">
            {translations.previewRetry}
          </button>
        </div>
      ) : (
        <p className="verification-document-preview__body" role="status">{translations.previewLoading}</p>
      )}
    </dialog>
  )
}
