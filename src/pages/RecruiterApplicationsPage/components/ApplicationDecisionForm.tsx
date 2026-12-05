import { useApplicationDetailCopy } from './applicationDetailCopy'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { RecruiterApplicationsTranslations } from '../../../i18n/types'
import type { RecruiterApplicationItem } from '../types'
import {
  APPLICATION_FEEDBACK_MAX_LENGTH,
  type RecruiterDecisionStatus,
  validateApplicationFeedback,
} from '../utils/recruiterApplicationDecisionValidation'
import { ApplicationDecisionConfirmModal } from './ApplicationDecisionConfirmModal'

export type ApplicationDecisionFormHandle = {
  openDecisionDialog: (status: RecruiterDecisionStatus) => void
}

type ApplicationDecisionFormProps = {
  application: RecruiterApplicationItem
  isSubmitting: boolean
  onSubmit: (status: RecruiterDecisionStatus, feedback: string) => Promise<boolean>
  translations: RecruiterApplicationsTranslations['drawer']['decision']
  compact?: boolean
}

type PendingDecision = {
  feedback: string
  status: RecruiterDecisionStatus
}

type DecisionValidationError = ReturnType<typeof validateApplicationFeedback>

export const ApplicationDecisionForm = forwardRef<ApplicationDecisionFormHandle, ApplicationDecisionFormProps>(
  function ApplicationDecisionForm(
    { application, isSubmitting, onSubmit, translations, compact = false },
    ref,
  ) {
  const text = useApplicationDetailCopy()
    const [feedback, setFeedback] = useState(application.statusNote ?? '')
    const [error, setError] = useState<DecisionValidationError>(null)
    const [pendingDecision, setPendingDecision] = useState<PendingDecision | null>(null)
    const textareaRef = useRef<HTMLTextAreaElement | null>(null)
    const isDecisionCompleted = ['OFFERED', 'REJECTED', 'CANCELLED'].includes(application.status)
    const isOffer = application.status === 'OFFERED'
    const isRejected = application.status === 'REJECTED'
    const errorMessage = error === 'rejectionRequired' ? translations.rejectionRequiredError
      : error === 'maxLength' ? translations.maxLengthError.replace('{{max}}', String(APPLICATION_FEEDBACK_MAX_LENGTH)) : null

    useEffect(() => {
      setFeedback(application.statusNote ?? '')
      setError(null)
      setPendingDecision(null)
    }, [application.id, application.statusNote])

    const handleDecision = useCallback((status: RecruiterDecisionStatus) => {
      if (compact) {
        const proceed = () => { setError(null); setPendingDecision({ status, feedback }) }
        if (window.dispatchEvent(new CustomEvent('hr-workspace-before-leave', { cancelable: true, detail: { proceed } }))) proceed()
        return
      }
      const validationError = validateApplicationFeedback(status, feedback)

      if (validationError) {
        setError(validationError)
        textareaRef.current?.focus()
        return
      }

      setError(null)
      setPendingDecision({ feedback: feedback.trim(), status })
    }, [feedback, compact])

    useImperativeHandle(
      ref,
      () => ({
        openDecisionDialog: (status: RecruiterDecisionStatus) => {
          if (!isDecisionCompleted && !isSubmitting) {
            handleDecision(status)
          }
        },
      }),
      [handleDecision, isDecisionCompleted, isSubmitting],
    )

  async function confirmDecision() {
    if (!pendingDecision || isSubmitting) return
    const validationError = validateApplicationFeedback(pendingDecision.status, pendingDecision.feedback)
    if (validationError) { setError(validationError); return }

    const succeeded = await onSubmit(pendingDecision.status, pendingDecision.feedback)
    if (succeeded) {
      setPendingDecision(null)
    }
  }

  if (compact) return <div className="recruiter-header-decision">
    {!isDecisionCompleted ? <><button type="button" className="recruiter-header-decision__offer" disabled={isSubmitting} onClick={() => handleDecision('OFFERED')}>{translations.offerAction}</button><button type="button" className="recruiter-header-decision__reject" disabled={isSubmitting} onClick={() => handleDecision('REJECTED')}>{translations.rejectAction}</button></> : <span role="status">{isOffer ? translations.offeredResultTitle : isRejected ? translations.rejectedResultTitle : translations.readOnlyDescription}</span>}
    {pendingDecision && <ApplicationDecisionConfirmModal application={application} feedback={pendingDecision.feedback} onFeedbackChange={value => { setPendingDecision(current => current ? { ...current, feedback: value } : null); setError(null) }} feedbackError={errorMessage} isSubmitting={isSubmitting} onCancel={() => { setPendingDecision(null); setError(null) }} onConfirm={confirmDecision} status={pendingDecision.status} translations={translations.confirmModal} />}
  </div>

  return (
    <section className="recruiter-application-decision" aria-labelledby="recruiter-application-decision-title">
      <div className="recruiter-application-decision__heading">
        <div>
          <h3 id="recruiter-application-decision-title">{translations.title}</h3>
          <p>{isDecisionCompleted ? translations.readOnlyDescription : translations.description}</p>
        </div>
      </div>

      {isOffer || isRejected ? (
        <div
          className={`recruiter-application-decision__result recruiter-application-decision__result--${isOffer ? 'offered' : 'rejected'}`}
          role="status"
        >
          <span aria-hidden="true" className="recruiter-application-decision__result-icon">
            {isOffer ? '✓' : '×'}
          </span>
          <div>
            <strong>{isOffer ? translations.offeredResultTitle : translations.rejectedResultTitle}</strong>
            <p>{isOffer ? translations.offeredResultDescription : translations.rejectedResultDescription}</p>
          </div>
        </div>
      ) : null}

      {isDecisionCompleted ? (
        <div className="recruiter-application-decision__feedback-readonly">
          <span>{translations.feedbackLabel}</span>
          <p>{feedback || translations.noFeedback}</p>
        </div>
      ) : (
        <>
          <label className="recruiter-application-decision__field">
            <span>{translations.feedbackLabel}</span>
            <textarea
              disabled={isSubmitting}
              maxLength={APPLICATION_FEEDBACK_MAX_LENGTH}
              onChange={(event) => {
                setFeedback(event.target.value)
                if (error) setError(null)
              }}
              placeholder={translations.feedbackPlaceholder}
              ref={textareaRef}
              rows={5}
              value={feedback}
            />
          </label>

          <div className="recruiter-application-decision__meta">
            <span className={error ? 'recruiter-application-decision__error' : undefined} role={error ? 'alert' : undefined}>
              {errorMessage ?? translations.feedbackHint}
            </span>
            <span>{translations.characterCount.replace('{{count}}', String(feedback.length)).replace('{{max}}', String(APPLICATION_FEEDBACK_MAX_LENGTH))}</span>
          </div>
        </>
      )}

      {!isDecisionCompleted ? (
        <div className="recruiter-application-decision__actions">
          <button
            className="recruiter-application-decision__offer"
            disabled={isSubmitting}
            onClick={() => handleDecision('OFFERED')}
            title={text.offerKey}
            type="button"
          >
            {isSubmitting ? translations.submitting : translations.offerAction}
          </button>
          <button
            className="recruiter-application-decision__reject"
            disabled={isSubmitting}
            onClick={() => handleDecision('REJECTED')}
            title={text.rejectKey}
            type="button"
          >
            {isSubmitting ? translations.submitting : translations.rejectAction}
          </button>
        </div>
      ) : null}

      {application.decidedAt ? (
        <p className="recruiter-application-decision__decided-at">
          {translations.decidedAtLabel}: <strong>{application.decidedAt}</strong>
        </p>
      ) : null}

      {pendingDecision ? (
        <ApplicationDecisionConfirmModal
          application={application}
          feedback={pendingDecision.feedback}
          isSubmitting={isSubmitting}
          onCancel={() => setPendingDecision(null)}
          onConfirm={confirmDecision}
          status={pendingDecision.status}
          translations={translations.confirmModal}
        />
      ) : null}
    </section>
  )
})
