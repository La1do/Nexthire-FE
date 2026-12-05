import { useApplicationDetailCopy } from './applicationDetailCopy'
import { useContext, useEffect, useRef, useState, type FormEvent } from 'react'
import type { AxiosRequestConfig } from 'axios'
import { AuthContext } from '../../../context/authContextValue'
import {
  HrSupportFeedback,
  supportJudgmentSchema,
  supportTarget,
  readinessSchema,
  type SupportAction,
  type SupportReadiness,
} from './HrSupportFeedback'
import { z } from 'zod'
import { apiClient } from '../../../lib/api'
import type { HrReview } from '../../../types/hr-review.types'
import { InterviewConfirmDialog } from './InterviewConfirmDialog'
import { usePlanNavigationGuard } from '../../RecruiterJobsPage/components/requirement-plan/usePlanNavigationGuard'
import type { JumpToPdfPayload } from './ai1/Ai1EvidenceView'
import './hr-review-notebook.css'

const rowSchema = z.object({
  requirementId: z.string(),
  status: z.enum(['UNREVIEWED', 'REVIEWED', 'CLARIFY', 'NOT_FOUND']),
  note: z.string(),
  evidenceIds: z.array(z.string()),
  supportJudgment: supportJudgmentSchema.optional(),
})

const questionSchema = z.object({
  id: z.string(),
  requirementId: z.string().nullable().optional(),
  question: z.string(),
  answer: z.string(),
  note: z.string(),
})

const documentSchema = z
  .object({
    sourceRequirements: z.array(
      z.object({
        requirementId: z.string(),
        text: z.string(),
        evidence: z.array(
          z.object({
            evidenceId: z.string(),
            text: z.string(),
            source: z.string(),
          }),
        ),
      }),
    ),
    applicationId: z.string(),
    revision: z.number().int(),
    resultId: z.string(),
    jobSnapshotSha256: z.string(),
    candidateSnapshotSha256: z.string(),
    requirements: z.array(rowSchema),
    questions: z.array(questionSchema),
    interviewStatus: z.enum(['DRAFT', 'COMPLETED']),
    reviewerId: z.string(),
    updatedAt: z.string(),
  })
  .superRefine((doc, context) => {
    for (const row of doc.requirements) {
      const judgment = row.supportJudgment
      if (!judgment) continue
      const binding = judgment.binding
      if (
        binding.resultId !== doc.resultId ||
        binding.jobSnapshotSha256 !== doc.jobSnapshotSha256 ||
        binding.candidateSnapshotSha256 !== doc.candidateSnapshotSha256 ||
        judgment.submission.submittedRevision > doc.revision ||
        !doc.sourceRequirements.some(
          (source) =>
            source.requirementId === row.requirementId &&
            judgment.evidenceIds.every((id) =>
              source.evidence.some((hit) => hit.evidenceId === id),
            ),
        )
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Feedback does not belong to the saved workspace',
        })
      }
      const decision = judgment.workflow.review
      if (
        judgment.workflow.state === 'REVIEWED' &&
        (!decision ||
          decision.decision !== 'APPROVE' ||
          decision.reviewedRevision !== doc.revision ||
          decision.reviewedBy === judgment.submission.submittedBy ||
          decision.submittedRevision !== judgment.submission.submittedRevision ||
          decision.submittedContentSha256 !== judgment.submission.contentSha256 ||
          judgment.uncertain ||
          judgment.label === 'INSUFFICIENT_CONTEXT')
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Feedback approval does not belong to this revision',
        })
      }
    }
  })

const envelopeSchema = z.object({
  success: z.literal(true),
  data: z.object({
    schemaVersion: z.literal('hr-workspace-v1'),
    document: documentSchema.nullable(),
    stale: z.boolean(),
    freshnessUnavailable: z.boolean().optional(),
    bindingScope: z.literal('LATEST_MATCHING_RESULT'),
    isTrainingLabel: z.literal(false),
    hiringDecision: z.null(),
  }),
})

type Row = z.infer<typeof rowSchema>
type Question = z.infer<typeof questionSchema>

export function HrReviewNotebook({
  applicationId,
  review,
  onLocate,
  reviewAvailable = true,
  candidateName,
  jobTitle,
}: {
  applicationId: string
  review: HrReview
  onLocate: (target: JumpToPdfPayload) => void
  reviewAvailable?: boolean
  candidateName?: string
  jobTitle?: string
}) {
  const text = useApplicationDetailCopy()
  const templates = [
    [
      text.roleAndProjects,
      text.rolePrompt,
    ],
    [
      text.practicalSituation,
      text.practicalPrompt,
    ],
    [
      text.workingStyle,
      text.workingPrompt,
    ],
  ] as const
  const auth = useContext(AuthContext)
  const userId = auth?.isHydratingUser ? undefined : auth?.user?.id
  const identity = `${userId ?? ''}:${auth?.user?.companyId ?? ''}:${auth?.user?.role ?? ''}:${applicationId}`
  const [loadedIdentity, setLoadedIdentity] = useState(identity)
  const [feedbackEpoch, setFeedbackEpoch] = useState(0)
  const [supportDirty, setSupportDirty] = useState(false)
  const [readiness, setReadiness] = useState<SupportReadiness | null>(null)
  const [writeConflict, setWriteConflict] = useState(false)
  const mutationLock = useRef(false)
  const [rows, setRows] = useState<Row[]>([])
  const [questions, setQuestions] = useState<Question[]>([])
  const [revision, setRevision] = useState(0)
  const [status, setStatus] = useState<'DRAFT' | 'COMPLETED'>('DRAFT')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [stale, setStale] = useState(false)
  const [freshnessUnavailable, setFreshnessUnavailable] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [oldSources, setOldSources] = useState<
    z.infer<typeof documentSchema>['sourceRequirements']
  >([])
  const [loaded, setLoaded] = useState(false)
  const [draftQuestion, setDraftQuestion] = useState('')
  const [requirementSearch, setRequirementSearch] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({})
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [supportOpen, setSupportOpen] = useState(false)
  const [confirmation, setConfirmation] = useState<{
    message: string
    action: () => void
  } | null>(null)

  function confirmAction(message: string, action: () => void) {
    setConfirmation({ message, action })
  }

  const generation = useRef(0)
  const editVersion = useRef(0)
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty || supportDirty
  const binding = `${review.resultId}:${review.jobSnapshotSha256}:${review.candidateSnapshotSha256}`
  const previousBinding = useRef(binding)
  const previousIdentity = useRef(identity)
  const scope = `${identity}:${binding}`
  const liveScope = useRef(scope)
  liveScope.current = scope

  useEffect(() => {
    const run = ++generation.current
    const identityChanged = previousIdentity.current !== identity
    previousIdentity.current = identity
    const bindingChanged = previousBinding.current !== binding
    previousBinding.current = binding
    mutationLock.current = false
    setSaving(false)
    setReadiness(null)
    if (identityChanged) {
      setRows([])
      setQuestions([])
      setOldSources([])
      setDirty(false)
      setSupportDirty(false)
      setConfirmation(null)
      setPickerOpen(false)
      setRequirementSearch('')
      setDraftQuestion('')
      setExpandedNotes({})
      setSelectedIds([])
    }
    setLoadedIdentity(identity)
    if (!identityChanged && bindingChanged && dirtyRef.current) {
      setLoading(false)
      setStale(true)
      setError(
        text.interviewResultChanged,
      )
      return () => {
        generation.current++
      }
    }
    setLoading(true)
    setLoaded(false)
    setError('')
    setDirty(false)
    setSupportDirty(false)
    setWriteConflict(false)
    apiClient
      .get(`/recruiter/applications/${applicationId}/review-workspace`)
      .then((response) => {
        const data = envelopeSchema.parse(response.data).data
        if (generation.current !== run || liveScope.current !== scope) return
        if (data.document && data.document.applicationId !== applicationId)
          throw new Error('Wrong application')
        const doc = data.document
        const outdated =
          data.stale ||
          (!!doc &&
            (doc.resultId !== review.resultId ||
              doc.jobSnapshotSha256 !== review.jobSnapshotSha256 ||
              doc.candidateSnapshotSha256 !== review.candidateSnapshotSha256))
        setRevision(doc?.revision ?? 0)
        setRows(doc?.requirements ?? [])
        setQuestions(doc?.questions ?? [])
        setStatus(doc?.interviewStatus ?? 'DRAFT')
        setSavedAt(doc?.updatedAt ?? '')
        setStale(outdated)
        setFreshnessUnavailable(data.freshnessUnavailable === true)
        setOldSources(
          doc?.sourceRequirements ?? structuredClone(review.requirements),
        )
        setLoaded(true)
      })
      .catch(() => {
        if (generation.current === run && liveScope.current === scope)
          setError(
            text.interviewLoadFailed,
          )
      })
      .finally(() => {
        if (generation.current === run && liveScope.current === scope)
          setLoading(false)
      })
    return () => {
      generation.current = run + 1
    }
  }, [
    applicationId,
    review.resultId,
    review.jobSnapshotSha256,
    review.candidateSnapshotSha256,
    binding,
    attempt,
    identity,
    scope,
  ])

  usePlanNavigationGuard(
    dirty || supportDirty || saving,
    text.interviewLeave,
    (proceed) => {
      window.dispatchEvent(new Event('hr-workspace-reveal'))
      confirmAction(
        text.interviewLeave,
        proceed,
      )
    },
  )

  function printSheet() {
    const popup = window.open('', '_blank', 'width=900,height=700')
    if (!popup) {
      setError(text.printBlocked)
      return
    }
    popup.opener = null
    const escape = (text: string) =>
      text.replace(
        /[&<>"']/g,
        (value) =>
          ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
          })[value]!,
      )
    const sources = oldSources
    popup.document.write(
      `<html lang="${text.langCode}"><head><meta charset="utf-8"><title>${escape(text.interviewSheet)} — ${escape(candidateName ?? text.missingCandidate)}</title><style>
      @page{size:A4;margin:18mm 17mm}*{box-sizing:border-box}body{font:11pt/1.6 Arial,sans-serif;color:#182230;margin:0;min-height:250mm;display:flex;flex-direction:column}header,article,footer{flex-shrink:0}h1{text-align:center;font-size:20pt;letter-spacing:1px;margin:0 0 8mm}.identity{padding:5mm;border:1px solid #cbd5e1;border-radius:2mm;margin-bottom:7mm}.identity p{margin:1mm 0}article{margin:0 0 6mm;break-inside:avoid}h2{font-size:12pt;margin:0 0 3mm}p{white-space:pre-wrap;overflow-wrap:anywhere}.context{font-size:10pt;color:#475569}.field{margin:2mm 0}.field strong{font-size:10pt}.writing-space{height:22mm;border-bottom:1px solid #cbd5e1;background:repeating-linear-gradient(transparent,transparent 7mm,#e2e8f0 7.2mm)}footer{margin-top:auto;border-top:1px solid #cbd5e1;padding-top:3mm;text-align:right;font-size:9pt;color:#64748b}footer p{margin:0}header,footer{break-inside:avoid}
      </style></head><body><header><h1>${escape(text.interviewSheet.toLocaleUpperCase(text.localeTag))}</h1><div class="identity"><p><strong>${escape(text.printCandidate)}</strong> ${escape(candidateName ?? text.missingCandidate)}</p><p><strong>${escape(text.printJob)}</strong> ${escape(jobTitle ?? text.missingJob)}</p><p><strong>${escape(text.printDate)}</strong> …… / …… / ………… &nbsp; <strong>${escape(text.printInterviewer)}</strong> …………………………</p></div></header>${questions
        .map(
          (q, i) =>
            `<article><h2>${i + 1}. ${escape(q.question)}</h2>${q.requirementId
              ? `<p class="context">${escape(text.printRequirement)} ${escape(sources.find((s) => s.requirementId === q.requirementId)?.text ?? '')}</p>`
              : ''
            }<div class="field"><strong>${escape(text.printAnswer)}</strong>${q.answer.trim()
              ? `<p>${escape(q.answer)}</p>`
              : '<div class="writing-space"></div>'
            }</div><div class="field"><strong>${escape(text.printNotes)}</strong>${q.note.trim()
              ? `<p>${escape(q.note)}</p>`
              : '<div class="writing-space"></div>'
            }</div></article>`,
        )
        .join('')}<footer><p>${dirty || !savedAt
        ? escape(text.printUnsaved)
        : status === 'DRAFT'
          ? escape(text.printDraft)
          : escape(text.printCompleted)
      }${stale ? ' · ' + escape(text.printOldResult) : ''}</p><p>${escape(text.printRevision)} ${revision} · ${escape(new Date().toLocaleDateString(text.localeTag))}</p></footer></body></html>`,
    )

    popup.document.close()
    popup.focus()
    popup.print()
  }

  useEffect(() => {
    const guard = (event: Event) => {
      if (dirty || supportDirty || saving) {
        event.preventDefault()
        window.dispatchEvent(new Event('hr-workspace-reveal'))
        const proceed = (event as CustomEvent<{ proceed?: () => void }>).detail
          ?.proceed
        confirmAction(
          text.interviewLeave,
          () => proceed?.(),
        )
      }
    }
    window.addEventListener('hr-workspace-before-leave', guard)
    return () => window.removeEventListener('hr-workspace-before-leave', guard)
  }, [dirty, supportDirty, saving, text.interviewLeave])

  useEffect(() => {
    let questionCount = questions.length
    const knownQuestions = new Set(questions.map(({ question }) => question.trim().toLowerCase()))
    function addSuggestedQuestion(event: Event) {
      const detail = (event as CustomEvent<{
        question?: string
        requirementId?: string | null
        focus?: string
        reveal?: boolean
      }>).detail
      const question = detail?.question?.trim()
      if (!question || loading || !loaded || loadedIdentity !== identity || !userId ||
          supportDirty || stale || freshnessUnavailable || !reviewAvailable || writeConflict ||
          saving || mutationLock.current || questionCount >= 30) {
        event.preventDefault()
        return
      }
      const normalized = question.toLowerCase()
      if (!knownQuestions.has(normalized)) {
        knownQuestions.add(normalized)
        questionCount++
        const id = typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : 'ai-question-' + Date.now() + '-' + questionCount
        const requirementId = detail.requirementId ?? null
        const focus = detail.focus
        setQuestions((current) => [...current, {
          id, requirementId, question, answer: '',
          note: focus ? text.focusNote.replace('{focus}', () => focus) : '',
        }])
        editVersion.current++
        setDirty(true)
        setError('')
      }
      if (detail.reveal) window.dispatchEvent(new Event('hr-workspace-reveal'))
    }
    window.addEventListener('hr-workspace-add-question', addSuggestedQuestion)
    return () => window.removeEventListener('hr-workspace-add-question', addSuggestedQuestion)
  }, [questions, loading, loaded, loadedIdentity, identity, userId, supportDirty, stale,
    freshnessUnavailable, reviewAvailable, writeConflict, saving, text.focusNote])

  function changed() {
    editVersion.current++
    setDirty(true)
    setError('')
  }

  function updateQuestion(id: string, update: Partial<Question>) {
    setQuestions((current) =>
      current.map((q) => (q.id === id ? { ...q, ...update } : q)),
    )
    changed()
  }

  async function save() {
    if (
      mutationLock.current ||
      supportDirty ||
      writeConflict ||
      stale ||
      freshnessUnavailable ||
      !reviewAvailable ||
      !loaded ||
      loading ||
      loadedIdentity !== identity ||
      !userId
    )
      return
    if (questions.some((q) => !q.question.trim())) {
      setError(
        text.emptyQuestionValidation,
      )
      return
    }
    if (
      status === 'COMPLETED' &&
      (!questions.length || questions.some((q) => !q.answer.trim()))
    ) {
      setError(
        text.completeValidation,
      )
      return
    }
    const run = generation.current,
      edits = editVersion.current
    mutationLock.current = true
    setSaving(true)
    setError('')
    setReadiness(null)
    try {
      const response = await apiClient.post(
        `/recruiter/applications/${applicationId}/review-workspace`,
        {
          expectedRevision: revision,
          resultId: review.resultId,
          jobSnapshotSha256: review.jobSnapshotSha256,
          candidateSnapshotSha256: review.candidateSnapshotSha256,
          requirements: rows.map(
            ({ requirementId, status, note, evidenceIds }) => ({
              requirementId,
              status,
              note,
              evidenceIds,
            }),
          ),
          questions,
          interviewStatus: status,
        },
        { _retry: true } as AxiosRequestConfig,
      )
      const data = envelopeSchema.parse(response.data).data
      if (generation.current !== run || liveScope.current !== scope) return
      if (
        !data.document ||
        data.document.applicationId !== applicationId ||
        data.document.resultId !== review.resultId ||
        data.document.jobSnapshotSha256 !== review.jobSnapshotSha256 ||
        data.document.candidateSnapshotSha256 !==
        review.candidateSnapshotSha256 ||
        data.document.revision !== revision + 1 ||
        data.stale ||
        data.freshnessUnavailable
      )
        throw new Error('Wrong saved binding')
      setRevision(data.document.revision)
      setSavedAt(data.document.updatedAt)
      setRows(data.document.requirements)
      if (editVersion.current === edits) setDirty(false)
    } catch (cause: unknown) {
      if (generation.current !== run || liveScope.current !== scope) return
      const code = (cause as { response?: { status?: number } }).response
        ?.status
      setWriteConflict(true)
      setError(
        code === 409
          ? text.interviewConflict
          : text.interviewSaveUnknown,
      )
    } finally {
      if (generation.current === run && liveScope.current === scope) {
        mutationLock.current = false
        setSaving(false)
      }
    }
  }

  async function supportAction(action: SupportAction) {
    if (
      mutationLock.current ||
      dirty ||
      writeConflict ||
      stale ||
      freshnessUnavailable ||
      !reviewAvailable ||
      !loaded ||
      loading ||
      loadedIdentity !== identity ||
      !userId
    )
      return
    const run = generation.current
    mutationLock.current = true
    setSaving(true)
    setError('')
    setReadiness(null)
    try {
      const body =
        action.route === 'support-judgments'
          ? {
            expectedRevision: revision,
            resultId: review.resultId,
            jobSnapshotSha256: review.jobSnapshotSha256,
            candidateSnapshotSha256: review.candidateSnapshotSha256,
            targetVersion: supportTarget,
            judgments: action.judgments.map(
              ({
                requirementId,
                label,
                evidenceIds,
                rationale,
                uncertain,
              }) => ({
                requirementId,
                label,
                evidenceIds,
                rationale,
                uncertain,
              }),
            ),
          }
          : action.route === 'support-review'
            ? {
              expectedRevision: revision,
              decision: action.decision,
              reason: action.reason,
            }
            : { expectedRevision: revision, optIn: true }
      const response = await apiClient.post(
        `/recruiter/applications/${applicationId}/review-workspace/${action.route}`,
        body,
        { _retry: true } as AxiosRequestConfig,
      )
      if (generation.current !== run || liveScope.current !== scope) return
      if (action.route === 'support-export-readiness') {
        const data = readinessSchema.parse(response.data).data
        if (data.workspaceRevision !== revision)
          throw new Error('Wrong readiness revision')
        setReadiness(data)
      } else {
        const data = envelopeSchema.parse(response.data).data
        const doc = data.document
        if (
          !doc ||
          doc.applicationId !== applicationId ||
          doc.resultId !== review.resultId ||
          doc.jobSnapshotSha256 !== review.jobSnapshotSha256 ||
          doc.candidateSnapshotSha256 !== review.candidateSnapshotSha256 ||
          doc.revision !== revision + 1 ||
          data.stale ||
          data.freshnessUnavailable
        )
          throw new Error('Wrong feedback binding')
        setRevision(doc.revision)
        setRows(doc.requirements)
        setQuestions(doc.questions)
        setStatus(doc.interviewStatus)
        setSavedAt(doc.updatedAt)
        setOldSources(doc.sourceRequirements)
        setSupportDirty(false)
      }
    } catch (cause: unknown) {
      if (generation.current !== run || liveScope.current !== scope) return
      const code = (cause as { response?: { status?: number } }).response
        ?.status
      setWriteConflict(true)
      setError(
        code === 409
          ? text.feedbackConflict
          : code === 403
            ? text.feedbackForbidden
            : text.feedbackSaveUnknown,
      )
    } finally {
      if (generation.current === run && liveScope.current === scope) {
        mutationLock.current = false
        setSaving(false)
      }
    }
  }

  function addQuestion(requirementId?: string, text?: string) {
    if (questions.length >= 30) return
    setQuestions((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        requirementId: requirementId ?? null,
        question: text ?? '',
        answer: '',
        note: '',
      },
    ])
    changed()
  }

  function handleQuickAddSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = draftQuestion.trim()
    if (!trimmed || questions.length >= 30) return
    addQuestion(undefined, trimmed)
    setDraftQuestion('')
  }

  const activeSelectedIds = selectedIds.filter((id) =>
    questions.some((q) => q.id === id),
  )
  const allSelected =
    questions.length > 0 && activeSelectedIds.length === questions.length

  function toggleSelectQuestion(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(questions.map((q) => q.id))
    }
  }

  function handleBulkDelete() {
    if (activeSelectedIds.length === 0) return
    const count = activeSelectedIds.length
    const targetSet = new Set(activeSelectedIds)
    confirmAction(
      text.bulkDeleteConfirm.replace('{count}', String(count)),
      () => {
        setQuestions((current) => current.filter((q) => !targetSet.has(q.id)))
        setSelectedIds([])
        changed()
      },
    )
  }

  function handleDeleteAll() {
    if (questions.length === 0) return
    confirmAction(
      text.deleteAllConfirm.replace('{count}', String(questions.length)),
      () => {
        setQuestions([])
        setSelectedIds([])
        changed()
      },
    )
  }

  if (loading || loadedIdentity !== identity || !userId) {
    return (
      <p className="hr-notebook__loading" role="status">
        {text.interviewLoading}
      </p>
    )
  }

  const blocked =
    stale ||
    freshnessUnavailable ||
    !reviewAvailable ||
    !loaded ||
    writeConflict ||
    !userId

  const submittedFeedbackCount = rows.filter((r) => r.supportJudgment).length
  const filteredRequirements = review.requirements.filter((req) =>
    req.text
      .toLocaleLowerCase()
      .includes(requirementSearch.trim().toLocaleLowerCase()),
  )

  return (
    <section className="hr-notebook" aria-label={text.interviewSheet}>
      {/* 1. Header & Thanh công cụ thống nhất */}
      <header className="hr-notebook__header">
        <div className="hr-notebook__heading">
          <div className="hr-notebook__title-row">
            <h3>{text.prepareInterviewQuestions}</h3>
            <span className="hr-notebook__count-pill">
              {text.interviewQuestionCount.replace('{count}', String(questions.length))}
            </span>
          </div>
          <p>
            {text.interviewQuestionIntro}
          </p>
        </div>

        <div className="hr-notebook__savebar">
          <div className="hr-notebook__status-group">
            <select
              aria-label={text.sheetStatus}
              className="hr-notebook__status-select"
              disabled={blocked || saving || supportDirty}
              onChange={(e) => {
                setStatus(e.target.value as typeof status)
                changed()
              }}
              value={status}
            >
              <option value="DRAFT">{text.draftStatus}</option>
              <option value="COMPLETED">{text.completedStatus}</option>
            </select>

            <span
              className={`hr-notebook__save-badge ${dirty || supportDirty
                  ? 'is-dirty'
                  : savedAt
                    ? 'is-saved'
                    : 'is-empty'
                }`}
              role="status"
            >
              {saving
                ? text.savingSheet
                : dirty || supportDirty
                  ? text.interviewUnsaved
                  : savedAt
                    ? text.interviewSavedTime.replace('{time}', new Date(savedAt).toLocaleTimeString(text.localeTag, { hour: '2-digit', minute: '2-digit' }))
                    : text.noSavedSheet}
            </span>
          </div>

          <div className="hr-notebook__actions">
            <button
              className="hr-notebook__btn hr-notebook__btn--secondary"
              disabled={!loaded}
              onClick={printSheet}
              type="button"
            >
              {text.printPdf}
            </button>
            <button
              className="hr-notebook__btn hr-notebook__btn--primary"
              disabled={saving || blocked || supportDirty || !dirty}
              onClick={() => void save()}
              type="button"
            >
              {text.saveSheet}
            </button>
          </div>
        </div>
      </header>

      {/* Cảnh báo & Xác nhận */}
      {(freshnessUnavailable || !reviewAvailable) && (
        <div className="hr-notebook__alert is-warning" role="alert">
          {text.interviewFreshnessUnknown}
        </div>
      )}

      {error && (
        <div className="hr-notebook__alert is-error" role="alert">
          <span>{error}</span>
          <button
            className="hr-notebook__alert-btn"
            onClick={() => {
              if (!dirty && !supportDirty) setAttempt((v) => v + 1)
              else
                confirmAction(
                  text.discardOnReload,
                  () => setAttempt((v) => v + 1),
                )
            }}
            type="button"
          >
            {text.reloadSavedSheet}
          </button>
        </div>
      )}

      {stale && (
        <div className="hr-notebook__alert is-warning" role="alert">
          <span>
            {text.olderInterviewSheet}
          </span>
          <button
            className="hr-notebook__alert-btn"
            onClick={() => {
              confirmAction(
                text.newSheetConfirmation,
                () => {
                  setRows([])
                  setQuestions([])
                  setSelectedIds([])
                  setStatus('DRAFT')
                  setOldSources(structuredClone(review.requirements))
                  setSaving(false)
                  setStale(false)
                  setReadiness(null)
                  setSupportDirty(false)
                  setFeedbackEpoch((value) => value + 1)
                  changed()
                },
              )
            }}
            type="button"
          >
            {text.newSheet}
          </button>
        </div>
      )}

      {confirmation && (
        <InterviewConfirmDialog
          message={confirmation.message}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => {
            const action = confirmation.action
            setConfirmation(null)
            action()
          }}
        />
      )}

      {/* 2. Khu vực thêm câu hỏi & chọn từ mẫu */}
      <fieldset
        className="hr-notebook__fields"
        disabled={blocked || saving || supportDirty}
      >
        <legend className="sr-only">{text.editQuestions}</legend>

        <div className="hr-notebook__composer">
          <form
            className="hr-notebook__quick-add"
            onSubmit={handleQuickAddSubmit}
          >
            <input
              aria-label={text.newInterviewQuestion}
              className="hr-notebook__quick-input"
              maxLength={1000}
              onChange={(e) => setDraftQuestion(e.target.value)}
              placeholder={text.newQuestionPlaceholder}
              type="text"
              value={draftQuestion}
            />
            <button
              className="hr-notebook__btn hr-notebook__btn--add"
              disabled={!draftQuestion.trim() || questions.length >= 30}
              type="submit"
            >
              {text.addInterviewQuestion}
            </button>
          </form>

          <div className="hr-notebook__templates">
            <span className="hr-notebook__templates-label">
              {text.quickSuggestions}
            </span>
            <div className="hr-notebook__template-chips">
              {templates.map(([label, text]) => (
                <button
                  className="hr-notebook__chip"
                  disabled={questions.length >= 30}
                  key={label}
                  onClick={() => addQuestion(undefined, text)}
                  type="button"
                >
                  + {label}
                </button>
              ))}
              <button
                aria-expanded={pickerOpen}
                className={`hr-notebook__chip hr-notebook__chip--jd ${pickerOpen ? 'is-active' : ''
                  }`}
                onClick={() => setPickerOpen((value) => !value)}
                type="button"
              >
                {text.askRequirementButton}{' '}{pickerOpen ? '▴' : '▾'}
              </button>
            </div>

            {pickerOpen && (
              <div className="hr-notebook__requirement-picker">
                <div className="hr-notebook__picker-header">
                  <input
                    aria-label={text.findRequirement}
                    className="hr-notebook__picker-search"
                    onChange={(e) => setRequirementSearch(e.target.value)}
                    placeholder={text.filterRequirements}
                    type="search"
                    value={requirementSearch}
                  />
                </div>
                <div
                  aria-label={text.requirementsForQuestion}
                  className="hr-notebook__requirement-results"
                  role="region"
                  tabIndex={0}
                >
                  {filteredRequirements.map((req) => {
                    const hasEvidence = (req.evidence?.length ?? 0) > 0
                    return (
                      <div
                        className="hr-notebook__req-option"
                        key={req.requirementId}
                      >
                        <div className="hr-notebook__req-option-info">
                          <p>{req.text}</p>
                          <span
                            className={`hr-notebook__req-tag ${hasEvidence ? 'has-evidence' : 'no-evidence'
                              }`}
                          >
                            {hasEvidence
                              ? text.cvEvidenceCount.replace('{count}', String(req.evidence.length))
                              : text.clarifyEvidence}
                          </span>
                        </div>
                        <button
                          aria-label={text.addRequirementQuestion.replace('{requirement}', () => req.text)}
                          className="hr-notebook__req-add-btn"
                          disabled={questions.length >= 30}
                          onClick={() => {
                            addQuestion(
                              req.requirementId,
                              text.requirementPrompt.replace('{requirement}', () => req.text.slice(0, 400)),
                            )
                            setPickerOpen(false)
                          }}
                          type="button"
                        >
                          {text.createQuestion}
                        </button>
                      </div>
                    )
                  })}
                  {filteredRequirements.length === 0 && (
                    <p className="hr-notebook__picker-empty">
                      {text.noRequirementsMatch}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3. Danh sách câu hỏi đã soạn */}
        {questions.length === 0 ? (
          <div className="hr-notebook__empty">
            <strong>{text.emptySheetTitle}</strong>
            <p>
              {text.emptySheetBody}
            </p>
            <button
              className="hr-notebook__btn hr-notebook__btn--secondary"
              disabled={questions.length >= 30}
              onClick={() => addQuestion()}
              type="button"
            >
              {text.addBlankQuestion}
            </button>
          </div>
        ) : (
          <div className="hr-notebook__question-list">
            <div className="hr-notebook__bulk-bar">
              <label className="hr-notebook__bulk-select-all">
                <input
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  type="checkbox"
                />
                <span>
                  {activeSelectedIds.length > 0
                    ? text.selectedQuestions.replace('{count}', `${activeSelectedIds.length}/${questions.length}`)
                    : text.selectAllQuestions.replace('{count}', String(questions.length))}
                </span>
              </label>

              <div className="hr-notebook__bulk-actions">
                {activeSelectedIds.length > 0 ? (
                  <>
                    <button
                      className="hr-notebook__bulk-clear-btn"
                      onClick={() => setSelectedIds([])}
                      type="button"
                    >
                      {text.clearQuestions}
                    </button>
                    <button
                      className="hr-notebook__bulk-delete-btn"
                      onClick={handleBulkDelete}
                      type="button"
                    >
                      {text.deleteSelected.replace('{count}', String(activeSelectedIds.length))}
                    </button>
                  </>
                ) : (
                  questions.length > 1 && (
                    <button
                      className="hr-notebook__bulk-clear-btn"
                      onClick={handleDeleteAll}
                      type="button"
                    >
                      {text.deleteAllQuestions}
                    </button>
                  )
                )}
              </div>
            </div>

            {questions.map((q, index) => {
              const linkedReq = q.requirementId
                ? oldSources.find((r) => r.requirementId === q.requirementId)
                : undefined
              const isSelected = activeSelectedIds.includes(q.id)
              const showNotes =
                status === 'COMPLETED' ||
                !!expandedNotes[q.id] ||
                !!q.answer.trim() ||
                !!q.note.trim()

              return (
                <article
                  className={`hr-notebook__question-card ${isSelected ? 'is-selected' : ''
                    }`}
                  key={q.id}
                >
                  <div className="hr-notebook__question-heading">
                    <div className="hr-notebook__question-badge-group">
                      <input
                        aria-label={text.selectQuestion.replace('{n}', String(index + 1))}
                        checked={isSelected}
                        className="hr-notebook__q-checkbox"
                        onChange={() => toggleSelectQuestion(q.id)}
                        type="checkbox"
                      />
                      <span className="hr-notebook__q-number">
                        {text.questionNumber.replace('{n}', String(index + 1))}
                      </span>
                      {linkedReq && (
                        <span className="hr-notebook__q-source-badge">
                          {text.jobRequirementTag}
                        </span>
                      )}
                    </div>

                    <div className="hr-notebook__question-controls">
                      <button
                        aria-label={text.moveQuestionUp.replace('{n}', String(index + 1))}
                        className="hr-notebook__icon-btn"
                        disabled={index === 0}
                        onClick={() => {
                          setQuestions((current) => {
                            const copy = [...current]
                              ;[copy[index - 1], copy[index]] = [
                                copy[index],
                                copy[index - 1],
                              ]
                            return copy
                          })
                          changed()
                        }}
                        title={text.moveUp}
                        type="button"
                      >
                        ↑
                      </button>
                      <button
                        aria-label={text.moveQuestionDown.replace('{n}', String(index + 1))}
                        className="hr-notebook__icon-btn"
                        disabled={index === questions.length - 1}
                        onClick={() => {
                          setQuestions((current) => {
                            const copy = [...current]
                              ;[copy[index], copy[index + 1]] = [
                                copy[index + 1],
                                copy[index],
                              ]
                            return copy
                          })
                          changed()
                        }}
                        title={text.moveDown}
                        type="button"
                      >
                        ↓
                      </button>
                      <button
                        className="hr-notebook__delete-btn"
                        onClick={() => {
                          const removeCurrent = () => {
                            setQuestions((current) =>
                              current.filter((x) => x.id !== q.id),
                            )
                            setSelectedIds((current) =>
                              current.filter((id) => id !== q.id),
                            )
                            changed()
                          }
                          if (
                            !q.question.trim() &&
                            !q.answer.trim() &&
                            !q.note.trim()
                          ) {
                            removeCurrent()
                            return
                          }
                          confirmAction(
                            text.removeQuestionConfirmation.replace('{n}', String(index + 1)),
                            removeCurrent,
                          )
                        }}
                        type="button"
                      >
                        {text.deleteQuestionAction}
                      </button>
                    </div>
                  </div>

                  {linkedReq && (
                    <div className="hr-notebook__context">
                      <p className="hr-notebook__context-text">
                        {linkedReq.text}
                      </p>
                      {!stale &&
                        reviewAvailable &&
                        !freshnessUnavailable &&
                        linkedReq.evidence.length > 0 && (
                          <div className="hr-notebook__context-links">
                            {linkedReq.evidence.map((hit, hitIndex) => (
                              <button
                                className="hr-notebook__pdf-btn"
                                key={`${hit.evidenceId}:${hitIndex}`}
                                onClick={() =>
                                  onLocate({
                                    phrase: hit.text,
                                    snippetText: hit.text,
                                    source: hit.source,
                                    sourceSection: hit.source,
                                  })
                                }
                                type="button"
                              >
                                {text.locatePassage.replace('{n}', String(hitIndex + 1))}
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  )}

                  <label className="hr-notebook__field">
                    <span className="hr-notebook__field-label">
                      {text.questionContent}
                    </span>
                    <textarea
                      aria-label={text.question}
                      className="hr-notebook__textarea"
                      maxLength={1000}
                      onChange={(e) =>
                        updateQuestion(q.id, { question: e.target.value })
                      }
                      placeholder={text.questionPlaceholder}
                      rows={2}
                      value={q.question}
                    />
                  </label>

                  {!showNotes ? (
                    <div className="hr-notebook__card-footer">
                      <button
                        className="hr-notebook__toggle-notes-btn"
                        onClick={() =>
                          setExpandedNotes((prev) => ({
                            ...prev,
                            [q.id]: true,
                          }))
                        }
                        type="button"
                      >
                        {text.expandAnswerAndNotes}
                      </button>
                    </div>
                  ) : (
                    <div className="hr-notebook__notes-panel">
                      <label className="hr-notebook__field">
                        <span className="hr-notebook__field-label">
                          {text.answer}
                        </span>
                        <textarea
                          aria-label={text.answer}
                          className="hr-notebook__textarea"
                          maxLength={4000}
                          onChange={(e) =>
                            updateQuestion(q.id, { answer: e.target.value })
                          }
                          placeholder={text.captureAnswer}
                          rows={2}
                          value={q.answer}
                        />
                      </label>

                      <label className="hr-notebook__field">
                        <span className="hr-notebook__field-label">
                          {text.optionalInterviewerNote}
                        </span>
                        <textarea
                          aria-label={text.interviewerNotes}
                          className="hr-notebook__textarea"
                          maxLength={2000}
                          onChange={(e) =>
                            updateQuestion(q.id, { note: e.target.value })
                          }
                          placeholder={text.interviewerNotePlaceholder}
                          rows={2}
                          value={q.note}
                        />
                      </label>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </fieldset>

      {/* 4. Khối phụ: Đánh giá gợi ý AI (thu gọn mặc định để tránh rối) */}
      <details
        className="hr-notebook__support-drawer"
        onToggle={(e) => setSupportOpen(e.currentTarget.open)}
        open={supportOpen || supportDirty || !!readiness}
      >
        <summary className="hr-notebook__support-summary">
          <div>
            <strong>
              {text.reviewAiSuggestions}
            </strong>
            <span>
              {text.reviewAiSuggestionsHelp}
            </span>
          </div>
          <span className="hr-notebook__support-pill">
            {submittedFeedbackCount > 0
              ? text.reviewedSuggestionsCount.replace('{count}', `${submittedFeedbackCount}/${oldSources.length}`)
              : text.expandSection}
          </span>
        </summary>

        <div className="hr-notebook__support-body">
          <HrSupportFeedback
            disabled={blocked || saving || dirty}
            key={`${identity}:${revision}:${feedbackEpoch}`}
            onDirty={setSupportDirty}
            onSubmit={supportAction}
            readiness={readiness}
            revision={revision}
            rows={rows}
            sources={oldSources}
            userId={userId}
          />
        </div>
      </details>

      {stale && questions.length > 0 && (
        <div className="hr-notebook__stale-preview">
          <h4>{text.oldSavedSheet}</h4>
          {questions.map((q) => (
            <article key={q.id}>
              <h5>{q.question}</h5>
              {q.answer && <p>{q.answer}</p>}
              {q.note && <p>{q.note}</p>}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}