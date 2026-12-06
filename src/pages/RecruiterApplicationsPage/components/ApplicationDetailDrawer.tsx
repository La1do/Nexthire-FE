import { useApplicationDetailCopy } from './applicationDetailCopy'
import './application-detail-drawer.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Keyboard,
  Maximize2,
  Minimize2,
  UserCheck,
  X,
} from 'lucide-react'
import { Ai2DemoPanel } from './ai2/Ai2DemoPanel'
import type { RecruiterApplicationsTranslations } from '../../../i18n/types'
import type { HrReview } from '../../../types/hr-review.types'
import type { RecruiterApplicationItem } from '../types'
import type { RecruiterDecisionStatus } from '../utils/recruiterApplicationDecisionValidation'
import { AiMatchBadge } from './AiMatchBadge'
import { Ai1EvidencePanel } from './ai1/Ai1EvidencePanel'
import type { JumpToPdfPayload } from './ai1/Ai1EvidenceView'
import { ApplicationDecisionForm, type ApplicationDecisionFormHandle } from './ApplicationDecisionForm'
import { ApplicationKeyboardShortcutsModal } from './ApplicationKeyboardShortcutsModal'
import { ApplicationReviewWorkspace } from './ApplicationReviewWorkspace'
import { HrReviewNotebook } from './HrReviewNotebook'
import { JobSourceReference } from './JobSourceReference'
import './hr-review-notebook.css'

type ApplicationDetailDrawerProps = {
  application: RecruiterApplicationItem
  applications?: ReadonlyArray<RecruiterApplicationItem>
  currentIndex?: number
  hasNext?: boolean
  hasPrevious?: boolean
  isMatching: boolean
  isStatusUpdating: boolean
  matchingMessage?: string
  matchLabels: RecruiterApplicationsTranslations['match']
  meta: RecruiterApplicationsTranslations['meta']
  onClose: () => void
  onDecision?: (status: RecruiterDecisionStatus) => void
  onEmail: (application: RecruiterApplicationItem) => void
  onNavigateNext?: () => void
  onNavigatePrevious?: () => void
  onOpenResume: (application: RecruiterApplicationItem) => void
  onRunMatch: (application: RecruiterApplicationItem) => void
  onSelectApplication?: (application: RecruiterApplicationItem) => void
  onStatusChange: (applicationId: string, status: RecruiterDecisionStatus, feedback: string) => Promise<boolean>
  statusLabels: RecruiterApplicationsTranslations['statusLabels']
  totalCount?: number
  translations: RecruiterApplicationsTranslations['drawer']
}

function ExternalLinkIcon() {
  return (
    <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M14 3h7v7" />
      <path d="M10 14 21 3" />
      <path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" />
    </svg>
  )
}

function MailIcon() {
  return (
    <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <rect height="14" rx="2" width="18" x="3" y="5" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  )
}

function getInitials(name?: string | null) {
  const parts = (name ?? '').trim().split(/\s+/)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : ''
  return `${first}${last}`.toUpperCase() || '?'
}

function getMatchActionLabel(
  application: RecruiterApplicationItem,
  isMatching: boolean,
  labels: RecruiterApplicationsTranslations['match'],
) {
  if (isMatching) {
    return labels.processingAction
  }

  if (application.cvParseStatus === 'PARSING') {
    return labels.retryAction
  }

  if (application.cvParseStatus === 'FAILED') {
    return labels.retryAction
  }

  return labels.runAction
}

export function ApplicationDetailDrawer({
  application,
  applications,
  currentIndex,
  hasNext,
  hasPrevious,
  isMatching,
  isStatusUpdating,
  matchingMessage,
  matchLabels,
  meta,
  onClose: closeDrawer,
  onDecision,
  onEmail,
  onNavigateNext,
  onNavigatePrevious,
  onOpenResume,
  onRunMatch,
  onSelectApplication,
  onStatusChange,
  statusLabels,
  totalCount,
  translations,
}: ApplicationDetailDrawerProps) {
  const text = useApplicationDetailCopy()
  const candidateDisplayName = application.candidateName || text.missingCandidate
  const canLeaveReview = useCallback((proceed: () => void) => {
    if (window.dispatchEvent(new CustomEvent('hr-workspace-before-leave', { cancelable: true, detail: { proceed } }))) proceed()
    else { setReviewTab('interview'); setMobileActiveTab('evaluation') }
  }, [])
  const onClose = useCallback(() => canLeaveReview(closeDrawer), [canLeaveReview, closeDrawer])
  const [isExpanded, setIsExpanded] = useState(true)
  const [mobileActiveTab, setMobileActiveTab] = useState<'evaluation' | 'workspace'>('workspace')
  const [reviewTab, setReviewTab] = useState<'evidence' | 'interview' | 'profile'>('evidence')
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [hrReview, setHrReview] = useState<HrReview | null>(null)
  const [reviewAvailable, setReviewAvailable] = useState(false)
  useEffect(() => {
    const reveal = () => { setReviewTab('interview'); setMobileActiveTab('evaluation') }
    window.addEventListener('hr-workspace-reveal', reveal)
    return () => window.removeEventListener('hr-workspace-reveal', reveal)
  }, [])
  const [jumpTarget, setJumpTarget] = useState<JumpToPdfPayload | null>(null)
  const drawerRef = useRef<HTMLElement | null>(null)
  const decisionFormRef = useRef<ApplicationDecisionFormHandle | null>(null)
  const isMatchActionDisabled = isMatching

  const handleJumpToPdf = useCallback((payload: JumpToPdfPayload | string) => {
    setIsExpanded(true)
    setMobileActiveTab('workspace')
    if (typeof payload === 'string') {
      setJumpTarget({ phrase: payload })
    } else {
      setJumpTarget(payload)
    }
  }, [])

  useEffect(() => {
    setHrReview(null)
    setJumpTarget(null)
  }, [application.id])

  const candidateCvSkills = useMemo(() => {
    if (!hrReview?.requirements) return []
    const set = new Set<string>()
    for (const req of hrReview.requirements) {
      for (const ev of req.evidence || []) {
        const isSkillSrc =
          ev.source.toLowerCase() === 'skill' ||
          ev.source.toLowerCase() === 'skills' ||
          ev.evidenceId.startsWith('skills/') ||
          ev.evidenceId.startsWith('skill')
        if (isSkillSrc && ev.text?.trim()) {
          set.add(ev.text.trim())
        }
      }
      for (const comp of req.components || []) {
        for (const ev of comp.evidence || []) {
          const isSkillSrc =
            ev.source.toLowerCase() === 'skill' ||
            ev.source.toLowerCase() === 'skills' ||
            ev.evidenceId.startsWith('skills/') ||
            ev.evidenceId.startsWith('skill')
          if (isSkillSrc && ev.text?.trim()) {
            set.add(ev.text.trim())
          }
        }
      }
    }
    return Array.from(set)
  }, [hrReview])

  const derivedIndex = useMemo(() => {
    if (currentIndex !== undefined) return currentIndex
    if (applications && applications.length > 0) {
      const idx = applications.findIndex((app) => app.id === application.id)
      return idx >= 0 ? idx + 1 : undefined
    }
    return undefined
  }, [currentIndex, applications, application.id])

  const derivedTotal = useMemo(() => {
    if (totalCount !== undefined) return totalCount
    return applications ? applications.length : undefined
  }, [totalCount, applications])

  const canGoPrevious = useMemo(() => {
    if (hasPrevious !== undefined) return hasPrevious
    if (derivedIndex !== undefined) return derivedIndex > 1
    return false
  }, [hasPrevious, derivedIndex])

  const canGoNext = useMemo(() => {
    if (hasNext !== undefined) return hasNext
    if (derivedIndex !== undefined && derivedTotal !== undefined) return derivedIndex < derivedTotal
    return false
  }, [hasNext, derivedIndex, derivedTotal])

  const handleNext = useCallback(() => canLeaveReview(() => {
    if (onNavigateNext) {
      onNavigateNext()
      return
    }
    if (applications && onSelectApplication && derivedIndex !== undefined && derivedTotal !== undefined) {
      if (derivedIndex < derivedTotal) {
        onSelectApplication(applications[derivedIndex])
      }
    }
  }), [canLeaveReview, onNavigateNext, applications, onSelectApplication, derivedIndex, derivedTotal])

  const handlePrevious = useCallback(() => canLeaveReview(() => {
    if (onNavigatePrevious) {
      onNavigatePrevious()
      return
    }
    if (applications && onSelectApplication && derivedIndex !== undefined) {
      if (derivedIndex > 1) {
        onSelectApplication(applications[derivedIndex - 2])
      }
    }
  }), [canLeaveReview, onNavigatePrevious, applications, onSelectApplication, derivedIndex])

  useEffect(() => {
    const firstFocusable = drawerRef.current?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )
    firstFocusable?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      // Nested confirmation owns Escape, navigation and focus while open.
      if (drawerRef.current?.querySelector('.recruiter-application-confirm-modal')) return
      const target = event.target as HTMLElement | null
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)

      if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
        if (!isTyping) {
          event.preventDefault()
          setShowShortcuts((prev) => !prev)
          return
        }
      }

      if (event.key === 'Escape') {
        if (showShortcuts) {
          setShowShortcuts(false)
          return
        }
        onClose()
        return
      }

      if (isTyping || event.ctrlKey || event.metaKey || event.altKey) {
        return
      }

      if (event.key === 'j' || event.key === 'J' || event.key === 'ArrowDown') {
        event.preventDefault()
        if (canGoNext) {
          handleNext()
        }
        return
      }

      if (event.key === 'k' || event.key === 'K' || event.key === 'ArrowUp') {
        event.preventDefault()
        if (canGoPrevious) {
          handlePrevious()
        }
        return
      }

      if (event.key === 'o' || event.key === 'O') {
        event.preventDefault()
        onDecision?.('OFFERED')
        decisionFormRef.current?.openDecisionDialog('OFFERED')
        return
      }

      if (event.key === 'r' || event.key === 'R') {
        event.preventDefault()
        onDecision?.('REJECTED')
        decisionFormRef.current?.openDecisionDialog('REJECTED')
        return
      }

      if (event.key === 'v' || event.key === 'V') {
        event.preventDefault()
        if (typeof window !== 'undefined' && window.innerWidth < 1080) {
          setMobileActiveTab((prev) => (prev === 'evaluation' ? 'workspace' : 'evaluation'))
        } else {
          setIsExpanded((prev) => !prev)
        }
        return
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [canGoNext, canGoPrevious, handleNext, handlePrevious, onClose, onDecision, showShortcuts])

  return (
    <div className="recruiter-application-detail-backdrop" onMouseDown={onClose} role="presentation">
      <aside
        aria-label={`${translations.title}: ${candidateDisplayName}`}
        aria-modal="true"
        className={`recruiter-application-detail-drawer recruiter-application-detail-drawer--hr-review ${
          isExpanded ? 'is-expanded recruiter-application-detail-drawer--split' : ''
        }`}
        role="dialog"
        ref={drawerRef}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="recruiter-application-detail-drawer__header">
          <div>
            <p className="recruiter-eyebrow">{translations.title}</p>
            <h2>{candidateDisplayName}</h2>
            <p>{application.candidateHeadline}</p>
          </div>
          <div className="recruiter-application-detail-drawer__header-actions">
            <ApplicationDecisionForm compact application={application} isSubmitting={isStatusUpdating} onSubmit={(status, feedback) => onStatusChange(application.id, status, feedback)} ref={decisionFormRef} translations={translations.decision} />
            <button
              aria-label={isExpanded ? text.collapseSpace : text.expandSpace}
              className={`recruiter-drawer-header-btn ${isExpanded ? 'is-active' : ''}`}
              onClick={() => setIsExpanded((prev) => !prev)}
              title={
                isExpanded
                  ? text.collapseTitle
                  : text.expandTitle
              }
              type="button"
            >
              {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              <span>{isExpanded ? text.collapse : text.expand}</span>
            </button>

            {derivedTotal !== undefined && derivedTotal > 0 ? (
              <div className="recruiter-drawer-header-pagination">
                <button
                  aria-label={text.previousCandidate}
                  className="recruiter-drawer-header-arrow"
                  disabled={!canGoPrevious}
                  onClick={handlePrevious}
                  title={text.previousTitle}
                  type="button"
                >
                  <ChevronLeft size={15} />
                </button>
                <span className="recruiter-drawer-header-counter">
                  {derivedIndex !== undefined
                    ? `${derivedIndex} / ${derivedTotal}`
                    : derivedTotal}
                </span>
                <button
                  aria-label={text.nextCandidate}
                  className="recruiter-drawer-header-arrow"
                  disabled={!canGoNext}
                  onClick={handleNext}
                  title={text.nextTitle}
                  type="button"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            ) : null}

            <button
              aria-label={text.shortcutHelp}
              className="recruiter-drawer-header-icon-btn"
              onClick={() => setShowShortcuts(true)}
              title={text.shortcutHelpTitle}
              type="button"
            >
              <Keyboard size={16} />
            </button>

            <button
              aria-label={translations.close}
              className="recruiter-drawer-header-icon-btn recruiter-drawer-header-icon-btn--close"
              onClick={onClose}
              title={text.closeDetail}
              type="button"
            >
              <X size={17} />
            </button>
          </div>
        </header>

        {/* Mobile Tab Switcher */}
        {isExpanded && (
          <div className="recruiter-application-detail-drawer__mobile-tabs">
            <button
              className={`recruiter-application-detail-drawer__mobile-tab ${
                mobileActiveTab === 'evaluation' ? 'is-active' : ''
              }`}
              onClick={() => setMobileActiveTab('evaluation')}
              type="button"
            >
              <UserCheck size={16} />
              <span>{text.evaluateCandidate}</span>
            </button>
            <button
              className={`recruiter-application-detail-drawer__mobile-tab ${
                mobileActiveTab === 'workspace' ? 'is-active' : ''
              }`}
              onClick={() => setMobileActiveTab('workspace')}
              type="button"
            >
              <FileText size={16} />
              <span>{text.cvAndCriteria}</span>
            </button>
          </div>
        )}

        <div
          className={`recruiter-application-detail-drawer__body ${
            isExpanded ? 'recruiter-drawer-split-grid recruiter-application-detail-drawer__body--split' : ''
          }`}
        >
          {/* Left Column: Review Workspace (CV preview / Job criteria) */}
          {isExpanded && (
            <div
              className={`recruiter-application-detail-pane recruiter-application-detail-pane--workspace ${
                mobileActiveTab !== 'workspace' ? 'is-hidden-mobile' : ''
              }`}
            >
              <ApplicationReviewWorkspace
                application={application}
                hrReview={hrReview}
                jumpTarget={jumpTarget}
                onOpenResumeExternal={() => onOpenResume(application)}
              />
            </div>
          )}

          {/* Right Column: Candidate Evaluation (Identity, AI Match, Decision form, Contact, Timeline) */}
          <div
            className={`recruiter-application-detail-pane recruiter-application-detail-pane--evaluation ${
              isExpanded && mobileActiveTab !== 'evaluation' ? 'is-hidden-mobile' : ''
            }`}
          >
            <nav className="recruiter-review-tabs" aria-label={text.reviewTools}>
              {([['evidence', text.jobRequirements], ['interview', text.interviewTab], ['profile', text.profileTab]] as const).map(([tab, label]) => (
                <button key={tab} type="button" aria-pressed={reviewTab === tab} onClick={() => setReviewTab(tab)}>{label}</button>
              ))}
            </nav>
            <div hidden={reviewTab !== 'evidence' && reviewTab !== 'interview'}><JobSourceReference key={application.jobId} jobId={application.jobId} /></div>
            <div className="recruiter-review-tab-content" hidden={reviewTab !== 'evidence'}>
            {hrReview?.assessmentStatus === 'PENDING_REVIEW' && (
              <div className="recruiter-review-handoff">
                <span>{text.reviewHandoff}</span>
                <button type="button" onClick={() => setReviewTab('interview')}>
                  {text.openReviewSheet}
                </button>
              </div>
            )}
            <Ai1EvidencePanel
              key={application.id}
              applicationId={application.id}
              jobId={application.jobId}
              updatedAt={application.updatedAt}
              isMatching={isMatching}
              onReviewLoaded={review => {
                const available = review?.assessmentStatus === 'PENDING_REVIEW'
                setReviewAvailable(available)
                if (available) setHrReview(review)
              }}
              onJumpToPdf={handleJumpToPdf}
            />

            </div>
            <div className="recruiter-review-tab-content" hidden={reviewTab !== 'interview'}>
              {hrReview?.assessmentStatus === 'PENDING_REVIEW' ? (
                <HrReviewNotebook key={application.id} applicationId={application.id} candidateName={application.candidateName || undefined} jobTitle={application.jobTitle} review={hrReview} reviewAvailable={reviewAvailable && !isMatching} onLocate={handleJumpToPdf} />
              ) : <p className="ai1-evidence__notice">{text.sheetPending}</p>}
            </div>
            <div className="recruiter-review-tab-content" hidden={reviewTab !== 'profile'}>
            {reviewTab === 'profile' && (
              <details>
                <summary>{text.experimentalOrder}</summary>
                <Ai2DemoPanel
                  key={`ai2:${application.id}`}
                  applicationId={application.id}
                  jobId={application.jobId}
                  updatedAt={application.updatedAt}
                  isMatching={isMatching}
                />
              </details>
            )}
            <section className="recruiter-application-detail-card recruiter-application-detail-card--identity">
              <div className="recruiter-application-detail-card__candidate">
                <span aria-hidden="true" className="recruiter-applications-avatar">
                  {getInitials(application.candidateName)}
                </span>
                <div>
                  <h3>{translations.candidateTitle}</h3>
                  <p>{candidateDisplayName}</p>
                </div>
              </div>
              <div className="recruiter-application-detail-actions">
                <button
                  onClick={() => {
                    setIsExpanded(true)
                    setMobileActiveTab('workspace')
                    onOpenResume(application)
                  }}
                  type="button"
                >
                  <ExternalLinkIcon />
                  {translations.resumeAction}
                </button>
                <button onClick={() => onEmail(application)} type="button">
                  <MailIcon />
                  {translations.emailAction}
                </button>
                {application.portfolioUrl ? (
                  <a href={application.portfolioUrl} rel="noreferrer" target="_blank">
                    <ExternalLinkIcon />
                    {translations.portfolioAction}
                  </a>
                ) : null}
              </div>
            </section>

            <section className="recruiter-application-detail-card">
              <div className="recruiter-application-detail-card__heading">
                <h3>{translations.applicationTitle}</h3>
                <AiMatchBadge application={application} labels={matchLabels} />
              </div>

              <div className="recruiter-application-status-actions" aria-label={translations.statusLabel}>
                <span className={`recruiter-application-status recruiter-application-status--${application.status}`}>
                  {statusLabels[application.status]}
                </span>
              </div>

              <dl className="recruiter-application-detail-list">
                <div>
                  <dt>{translations.appliedJobLabel}</dt>
                  <dd>{application.jobTitle}</dd>
                </div>
                <div>
                  <dt>{translations.submittedLabel}</dt>
                  <dd>{application.submittedAt}</dd>
                </div>
                <div>
                  <dt>{translations.updatedLabel}</dt>
                  <dd>{application.updatedAt}</dd>
                </div>
                <div>
                  <dt>{matchLabels.cvParseStatusLabel}</dt>
                  <dd>{matchLabels.cvParseStatus[application.cvParseStatus]}</dd>
                </div>
              </dl>
            </section>







            <section className="recruiter-application-detail-card recruiter-ai-match-panel">
              {matchingMessage ? <p role="status">{matchingMessage}</p> : null}
              <div className="recruiter-ai-match-panel__header">
                <div>
                  <h3>{matchLabels.title}</h3>
                  <p>{matchLabels.description}</p>
                </div>
                <button disabled={isMatchActionDisabled} onClick={() => onRunMatch(application)} type="button">
                  {getMatchActionLabel(application, isMatching, matchLabels)}
                </button>
              </div>
            </section>

            <section className="recruiter-application-detail-card">
              <h3>{translations.contactTitle}</h3>
              <dl className="recruiter-application-detail-list">
                <div>
                  <dt>{translations.emailLabel}</dt>
                  <dd>{application.candidateEmail}</dd>
                </div>
                <div>
                  <dt>{translations.phoneLabel}</dt>
                  <dd>{application.candidatePhone}</dd>
                </div>
                <div>
                  <dt>{translations.locationLabel}</dt>
                  <dd>{application.candidateLocation}</dd>
                </div>
                <div>
                  <dt>{translations.experienceLabel}</dt>
                  <dd>{application.experience}</dd>
                </div>
                <div>
                  <dt>{translations.expectedSalaryLabel}</dt>
                  <dd>{application.expectedSalary}</dd>
                </div>
                <div>
                  <dt>{meta.cvFile}</dt>
                  <dd>{application.cvFileName}</dd>
                </div>
              </dl>
            </section>

            <section className="recruiter-application-detail-card">
              <h3>{translations.skillsTitle}</h3>
              <div className="recruiter-application-skill-list">
                {application.skills.length > 0 ? (
                  application.skills.map((skill) => <span key={skill}>{skill}</span>)
                ) : candidateCvSkills.length > 0 ? (
                  candidateCvSkills.map((skill) => <span key={skill}>{skill}</span>)
                ) : (
                  <p className="recruiter-ai-match-empty">{matchLabels.emptyList}</p>
                )}
              </div>
            </section>

            <section className="recruiter-application-detail-card">
              <h3>{translations.coverLetterTitle}</h3>
              <p className="recruiter-application-cover-letter">{application.coverLetter}</p>
            </section>

            <section className="recruiter-application-detail-card">
              <h3>{translations.activityTitle}</h3>
              <ol className="recruiter-application-timeline">
                {application.timeline.map((item) => (
                  <li key={item.id}>
                    <span aria-hidden="true" />
                    <div>
                      <strong>{item.label}</strong>
                      <p>{item.description}</p>
                      <time>{item.date}</time>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
            </div>
          </div>
        </div>

        <footer className="recruiter-drawer-shortcut-bar">
          <div className="recruiter-drawer-shortcut-bar__inner">
            <div className="recruiter-drawer-shortcut-bar__hint-cluster">
              <span className="recruiter-drawer-shortcut-bar__tag">
                <Keyboard size={13} />{' '}{text.shortcutsFooter}
              </span>
              <span className="recruiter-drawer-shortcut-bar__item">
                <kbd>J</kbd>/<kbd>K</kbd>{' '}{text.switchCandidate}
              </span>
              <span className="recruiter-drawer-shortcut-bar__item">
                <kbd>V</kbd>{' '}{text.switchView}
              </span>
              <span className="recruiter-drawer-shortcut-bar__item">
                <kbd>O</kbd>{' '}{text.offerShort}
              </span>
              <span className="recruiter-drawer-shortcut-bar__item">
                <kbd>R</kbd>{' '}{text.rejectShort}
              </span>
            </div>
            <button
              className="recruiter-drawer-shortcut-bar__trigger"
              onClick={() => setShowShortcuts(true)}
              title={text.fullShortcutHelp}
              type="button"
            >
              <span>{text.helpShort}</span>
              <kbd>?</kbd>
            </button>
          </div>
        </footer>
      </aside>

      <ApplicationKeyboardShortcutsModal
        isOpen={showShortcuts}
        onClose={() => setShowShortcuts(false)}
      />
    </div>
  )
}
