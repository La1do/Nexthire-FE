import {
  AlertTriangle,
  FileUp,
  Loader2,
  RefreshCw,
  RotateCcw,
  Upload,
  Wand2,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'

import { Button } from '../../_components'
import type { AdminCvTemplatesTranslations } from '../../../i18n/types'
import { getApiErrorCode } from '../../../lib/api/apiError'
import type { CanvasDocument } from '../../CvBuilderPage/canvas/canvas.types'
import type {
  CvTemplateDesignJob,
  CvTemplateDesignSanitizeReport,
} from '../../../types/cvTemplateDesign.types'
import { CanvasPreview } from './CanvasPreview'
import { useCanvasDesignJob } from './useCanvasDesignJob'
import { validatePdfImportFile } from '../cvTemplateHelpers'

const fill = (template: string, values: Record<string, string | number>): string =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replace(`{{${key}}}`, String(value)),
    template,
  )

function SanitizeSummary({
  report,
  content,
}: {
  report: CvTemplateDesignSanitizeReport
  content: AdminCvTemplatesTranslations['aiImport']
}) {
  return (
    <ul className="admin-cv-template-ai__report">
      <li>
        {fill(content.elementsKept, {
          kept: report.elementsKept,
          returned: report.elementsReturned,
        })}
      </li>
      {report.dropped.length > 0 ? (
        <li>{fill(content.dropped, { count: report.dropped.length })}</li>
      ) : null}
      {report.clamped > 0 ? <li>{fill(content.clamped, { count: report.clamped })}</li> : null}
      <li>
        {fill(content.bindings, {
          resolved: report.bindingsResolved,
          cleared: report.bindingsCleared,
        })}
      </li>
      {report.piiScrubbed > 0 ? (
        <li className="admin-cv-template-ai__report--warn">
          {fill(content.piiScrubbed, { count: report.piiScrubbed })}
        </li>
      ) : null}
    </ul>
  )
}

function ParsedSummary({
  job,
  content,
}: {
  job: CvTemplateDesignJob
  content: AdminCvTemplatesTranslations['aiImport']
}) {
  const parsed = job.parsedResume
  if (!parsed) {
    return null
  }

  return (
    <div className="admin-cv-template-ai__parsed">
      <h4>{content.parsedTitle}</h4>
      <p>{parsed.profile.fullName ?? '—'}</p>
      <p>
        {fill(content.parsedSummary, {
          experiences: parsed.experiences.length,
          educations: parsed.educations.length,
          skills: parsed.skills.length,
        })}
      </p>
    </div>
  )
}

export function AiCanvasImportPanel({
  content,
  onApply,
}: {
  content: AdminCvTemplatesTranslations['aiImport']
  onApply: (canvas: CanvasDocument) => Promise<void> | void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const activeRunRef = useRef(0)
  const [isDragging, setDragging] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [applyError, setApplyError] = useState<string | null>(null)
  const [isApplying, setApplying] = useState(false)

  const {
    job,
    jobId,
    isUploading,
    isRunning,
    uploadError,
    pollError,
    start,
    retryPoll,
    reset,
  } = useCanvasDesignJob()

  const startFileImport = (file: File) => {
    setApplyError(null)
    const fileError = validatePdfImportFile(file, content)
    if (fileError) {
      setValidationError(fileError)
      return
    }
    setValidationError(null)
    setSelectedFile(file)
    activeRunRef.current += 1
    start(file)
  }

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) {
      startFileImport(file)
    }
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (!isRunning) {
      setDragging(true)
    }
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    if (isRunning) {
      return
    }
    const file = event.dataTransfer.files?.[0]
    if (file) {
      startFileImport(file)
    }
  }

  const handleChooseAnother = () => {
    activeRunRef.current += 1
    setValidationError(null)
    setApplyError(null)
    setSelectedFile(null)
    reset()
    inputRef.current?.click()
  }

  const errorText = (): string | null => {
    if (validationError) {
      return validationError
    }
    if (uploadError) {
      const uploadCode = getApiErrorCode(uploadError)
      if (uploadCode && content.errors[uploadCode]) {
        return content.errors[uploadCode]
      }
      return content.uploadFailed
    }
    if (pollError) {
      return content.pollError
    }
    if (job?.status === 'FAILED') {
      const known = job.errorCode ? content.errors[job.errorCode] : undefined
      return known ?? job.errorMessage ?? content.failed
    }
    return null
  }

  const error = errorText()
  const statusText = isUploading
    ? content.uploading
    : job?.status === 'QUEUED'
      ? content.queued
      : job?.status === 'PROCESSING'
        ? content.processing
        : content.analyzing

  const handleApply = async (canvas: CanvasDocument) => {
    const runAtClick = activeRunRef.current
    setApplyError(null)
    setApplying(true)
    try {
      await onApply(canvas)
    } catch {
      if (activeRunRef.current === runAtClick) {
        setApplyError(content.applyFailed)
      }
    } finally {
      if (activeRunRef.current === runAtClick) {
        setApplying(false)
      }
    }
  }

  const showDropzone = !isRunning && !job && !uploadError && !pollError

  return (
    <section className="admin-cv-template-ai">
      <div className="admin-cv-template-ai__head">
        <h3>{content.title}</h3>
        <p>{content.description}</p>
      </div>

      <input
        accept="application/pdf,.pdf"
        hidden
        onChange={handleFile}
        ref={inputRef}
        type="file"
      />

      {showDropzone ? (
        <div
          className={`admin-cv-template-ai__dropzone${isDragging ? ' is-dragging' : ''}`}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <FileUp aria-hidden="true" size={22} />
          <p className="admin-cv-template-ai__dropzone-prompt">{content.dropzonePrompt}</p>
          <Button
            onClick={() => inputRef.current?.click()}
            size="sm"
            variant="secondary"
          >
            <Upload size={15} />
            <span>{content.dropzoneButton}</span>
          </Button>
          <small className="admin-cv-template-ai__constraints">{content.constraints}</small>
        </div>
      ) : null}

      {selectedFile && !showDropzone ? (
        <p className="admin-cv-template-ai__file">{selectedFile.name}</p>
      ) : null}

      {isRunning ? (
        <div aria-live="polite" className="admin-cv-template-ai__status" role="status">
          <Loader2 className="animate-spin" size={16} />
          <span>{statusText}</span>
        </div>
      ) : null}

      {error ? (
        <div className="admin-cv-template-ai__error" role="alert">
          <AlertTriangle size={16} />
          <div className="admin-cv-template-ai__error-body">
            <span>{error}</span>
            {job?.id || job?.errorCode ? (
              <details className="admin-cv-template-ai__details">
                <summary>{content.technicalDetails}</summary>
                <dl>
                  {job?.id ? (
                    <div>
                      <dt>{content.jobIdLabel}</dt>
                      <dd>
                        <code>{job.id}</code>
                      </dd>
                    </div>
                  ) : null}
                  {job?.errorCode ? (
                    <div>
                      <dt>Code</dt>
                      <dd>
                        <code>{job.errorCode}</code>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </details>
            ) : null}
          </div>
        </div>
      ) : null}

      {applyError ? (
        <div className="admin-cv-template-ai__error" role="alert">
          <AlertTriangle size={16} />
          <span>{applyError}</span>
        </div>
      ) : null}

      {job?.status === 'SUCCEEDED' && job.canvas ? (
        <div className="admin-cv-template-ai__result">
          <CanvasPreview
            canvas={job.canvas}
            pageLabel={(current, total) => fill(content.pageOf, { current, total })}
          />
          <div className="admin-cv-template-ai__side">
            {job.sanitizeReport ? (
              <SanitizeSummary content={content} report={job.sanitizeReport} />
            ) : null}
            <ParsedSummary content={content} job={job} />
          </div>
        </div>
      ) : null}

      {!isRunning && (job || uploadError || pollError) ? (
        <div className="admin-cv-template-ai__actions">
          {job?.status === 'SUCCEEDED' && job.canvas ? (
            <Button
              disabled={isApplying}
              onClick={() => void handleApply(job.canvas as CanvasDocument)}
              size="sm"
              variant="primary"
            >
              {isApplying ? <Loader2 className="animate-spin" size={15} /> : <Wand2 size={15} />}
              <span>{content.apply}</span>
            </Button>
          ) : null}

          {pollError && jobId && retryPoll ? (
            <Button onClick={retryPoll} size="sm" variant="primary">
              <RefreshCw size={15} />
              <span>{content.retryPoll}</span>
            </Button>
          ) : null}

          {uploadError && selectedFile ? (
            <Button
              onClick={() => startFileImport(selectedFile)}
              size="sm"
              variant="secondary"
            >
              <RotateCcw size={15} />
              <span>{content.retryNewJob}</span>
            </Button>
          ) : null}

          <Button onClick={handleChooseAnother} size="sm" variant="ghost">
            <RotateCcw size={15} />
            <span>{content.chooseAnotherFile || content.retry}</span>
          </Button>
        </div>
      ) : null}
    </section>
  )
}
