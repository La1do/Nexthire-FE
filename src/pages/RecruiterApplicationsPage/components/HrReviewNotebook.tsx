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

const templates = [
  [
    'Vai trò & dự án',
    'Hãy mô tả một dự án gần đây, vai trò trực tiếp của bạn và kết quả đạt được.',
  ],
  [
    'Tình huống thực tế',
    'Một vấn đề khó bạn từng xử lý là gì? Bạn đã tìm nguyên nhân và giải quyết như thế nào?',
  ],
  [
    'Cách làm việc',
    'Bạn phối hợp với đồng đội và xử lý bất đồng trong công việc như thế nào?',
  ],
] as const

export function HrReviewNotebook({
  applicationId,
  review,
  onLocate,
  reviewAvailable = true,
  candidateName = 'Chưa có tên ứng viên',
  jobTitle = 'Chưa có tên vị trí',
}: {
  applicationId: string
  review: HrReview
  onLocate: (target: JumpToPdfPayload) => void
  reviewAvailable?: boolean
  candidateName?: string
  jobTitle?: string
}) {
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
        'Kết quả đối chiếu đã thay đổi. Bản nháp được giữ nguyên; bạn có thể in hoặc sao chép trước khi tạo phiếu mới.',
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
            'Không tải được phiếu phỏng vấn. Thử lại; không ghi đè dữ liệu đã lưu.',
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
    'Phiếu có nội dung chưa lưu. Rời đi và bỏ thay đổi?',
    (proceed) => {
      window.dispatchEvent(new Event('hr-workspace-reveal'))
      confirmAction(
        'Phiếu có nội dung chưa lưu. Rời đi và bỏ thay đổi?',
        proceed,
      )
    },
  )

  function printSheet() {
    const popup = window.open('', '_blank', 'width=900,height=700')
    if (!popup) {
      setError('Trình duyệt chặn cửa sổ in. Cho phép popup để in phiếu.')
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
      `<html lang="vi"><head><meta charset="utf-8"><title>Phiếu phỏng vấn — ${escape(candidateName)}</title><style>
      @page{size:A4;margin:18mm 17mm}*{box-sizing:border-box}body{font:11pt/1.6 Arial,sans-serif;color:#182230;margin:0;min-height:250mm;display:flex;flex-direction:column}header,article,footer{flex-shrink:0}h1{text-align:center;font-size:20pt;letter-spacing:1px;margin:0 0 8mm}.identity{padding:5mm;border:1px solid #cbd5e1;border-radius:2mm;margin-bottom:7mm}.identity p{margin:1mm 0}article{margin:0 0 6mm;break-inside:avoid}h2{font-size:12pt;margin:0 0 3mm}p{white-space:pre-wrap;overflow-wrap:anywhere}.context{font-size:10pt;color:#475569}.field{margin:2mm 0}.field strong{font-size:10pt}.writing-space{height:22mm;border-bottom:1px solid #cbd5e1;background:repeating-linear-gradient(transparent,transparent 7mm,#e2e8f0 7.2mm)}footer{margin-top:auto;border-top:1px solid #cbd5e1;padding-top:3mm;text-align:right;font-size:9pt;color:#64748b}footer p{margin:0}header,footer{break-inside:avoid}
      </style></head><body><header><h1>PHIẾU PHỎNG VẤN</h1><div class="identity"><p><strong>Ứng viên:</strong> ${escape(candidateName)}</p><p><strong>Vị trí / JD:</strong> ${escape(jobTitle)}</p><p><strong>Ngày phỏng vấn:</strong> …… / …… / ………… &nbsp; <strong>Người phỏng vấn:</strong> …………………………</p></div></header>${questions
        .map(
          (q, i) =>
            `<article><h2>${i + 1}. ${escape(q.question)}</h2>${q.requirementId
              ? `<p class="context">Yêu cầu liên quan: ${escape(sources.find((s) => s.requirementId === q.requirementId)?.text ?? '')}</p>`
              : ''
            }<div class="field"><strong>Câu trả lời / ghi nhận</strong>${q.answer.trim()
              ? `<p>${escape(q.answer)}</p>`
              : '<div class="writing-space"></div>'
            }</div><div class="field"><strong>Nhận xét</strong>${q.note.trim()
              ? `<p>${escape(q.note)}</p>`
              : '<div class="writing-space"></div>'
            }</div></article>`,
        )
        .join('')}<footer><p>${dirty || !savedAt
        ? 'BẢN NHÁP CHƯA LƯU'
        : status === 'DRAFT'
          ? 'BẢN NHÁP'
          : 'ĐÃ HOÀN TẤT'
      }${stale ? ' · Theo kết quả đối chiếu cũ' : ''}</p><p>Phiên bản ${revision} · ${escape(new Date().toLocaleDateString('vi-VN'))}</p></footer></body></html>`,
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
          'Phiếu có nội dung chưa lưu. Rời đi và bỏ thay đổi?',
          () => proceed?.(),
        )
      }
    }
    window.addEventListener('hr-workspace-before-leave', guard)
    return () => window.removeEventListener('hr-workspace-before-leave', guard)
  }, [dirty, supportDirty, saving])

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
        'Hãy nhập nội dung cho các câu hỏi còn trống hoặc xóa câu không sử dụng.',
      )
      return
    }
    if (
      status === 'COMPLETED' &&
      (!questions.length || questions.some((q) => !q.answer.trim()))
    ) {
      setError(
        'Để hoàn tất phiếu, hãy ghi câu trả lời cho từng câu hỏi. Bạn vẫn có thể lưu bản nháp.',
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
          ? 'Dữ liệu đã thay đổi hoặc người khác vừa lưu. Nội dung của bạn vẫn ở đây; sao chép trước khi tải lại.'
          : 'Chưa xác nhận được kết quả lưu. Nội dung vẫn ở đây; tải lại trước khi tiếp tục.',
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
          ? 'Dữ liệu đã thay đổi hoặc người khác vừa lưu. Bản nháp vẫn ở đây; sao chép trước khi tải lại.'
          : code === 403
            ? 'Bạn chưa có quyền thực hiện hoặc cần một HR khác xem lại. Tải lại trước khi tiếp tục.'
            : 'Không xác nhận được kết quả lưu hoặc kiểm tra. Bản nháp vẫn ở đây; tải lại trước khi tiếp tục.',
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
      `Xóa ${count} câu hỏi đã chọn? Nội dung câu hỏi, câu trả lời và nhận xét tương ứng sẽ bị xóa khỏi phiếu khi bạn lưu.`,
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
      `Xóa toàn bộ ${questions.length} câu hỏi trong phiếu? Hành động này sẽ xóa hết câu hỏi khi bạn lưu phiếu.`,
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
        Đang tải phiếu phỏng vấn…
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
    <section className="hr-notebook" aria-label="Phiếu phỏng vấn">
      {/* 1. Header & Thanh công cụ thống nhất */}
      <header className="hr-notebook__header">
        <div className="hr-notebook__heading">
          <div className="hr-notebook__title-row">
            <h3>Chuẩn bị câu hỏi phỏng vấn</h3>
            <span className="hr-notebook__count-pill">
              {questions.length}/30 câu
            </span>
          </div>
          <p>
            Soạn nhanh câu hỏi từ CV và yêu cầu JD để dùng trực tiếp trong buổi
            phỏng vấn.
          </p>
        </div>

        <div className="hr-notebook__savebar">
          <div className="hr-notebook__status-group">
            <select
              aria-label="Trạng thái phiếu"
              className="hr-notebook__status-select"
              disabled={blocked || saving || supportDirty}
              onChange={(e) => {
                setStatus(e.target.value as typeof status)
                changed()
              }}
              value={status}
            >
              <option value="DRAFT">Đang chuẩn bị / bản nháp</option>
              <option value="COMPLETED">Hoàn tất ghi nhận</option>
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
                ? 'Đang lưu…'
                : dirty || supportDirty
                  ? 'Chưa lưu thay đổi'
                  : savedAt
                    ? `Đã lưu · ${new Date(savedAt).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                    : 'Chưa có bản lưu'}
            </span>
          </div>

          <div className="hr-notebook__actions">
            <button
              className="hr-notebook__btn hr-notebook__btn--secondary"
              disabled={!loaded}
              onClick={printSheet}
              type="button"
            >
              In / lưu PDF
            </button>
            <button
              className="hr-notebook__btn hr-notebook__btn--primary"
              disabled={saving || blocked || supportDirty || !dirty}
              onClick={() => void save()}
              type="button"
            >
              Lưu phiếu
            </button>
          </div>
        </div>
      </header>

      {/* Cảnh báo & Xác nhận */}
      {(freshnessUnavailable || !reviewAvailable) && (
        <div className="hr-notebook__alert is-warning" role="alert">
          Chưa xác minh được độ mới của kết quả đối chiếu. Nội dung được giữ để
          đọc/in; tạm khóa chỉnh sửa và lưu.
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
                  'Tải lại sẽ bỏ nội dung chưa lưu. Tiếp tục?',
                  () => setAttempt((v) => v + 1),
                )
            }}
            type="button"
          >
            Tải lại bản đã lưu
          </button>
        </div>
      )}

      {stale && (
        <div className="hr-notebook__alert is-warning" role="alert">
          <span>
            Phiếu thuộc kết quả đối chiếu cũ. Nội dung vẫn được giữ để tham
            khảo.
          </span>
          <button
            className="hr-notebook__alert-btn"
            onClick={() => {
              confirmAction(
                'Tạo phiếu cho kết quả mới? Bản cũ vẫn được giữ trong lịch sử.',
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
            Tạo phiếu cho kết quả mới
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
        <legend className="sr-only">Soạn câu hỏi phỏng vấn</legend>

        <div className="hr-notebook__composer">
          <form
            className="hr-notebook__quick-add"
            onSubmit={handleQuickAddSubmit}
          >
            <input
              aria-label="Nhập câu hỏi phỏng vấn mới"
              className="hr-notebook__quick-input"
              maxLength={1000}
              onChange={(e) => setDraftQuestion(e.target.value)}
              placeholder="Nhập câu hỏi phỏng vấn riêng của bạn rồi nhấn Enter…"
              type="text"
              value={draftQuestion}
            />
            <button
              className="hr-notebook__btn hr-notebook__btn--add"
              disabled={!draftQuestion.trim() || questions.length >= 30}
              type="submit"
            >
              + Thêm câu hỏi
            </button>
          </form>

          <div className="hr-notebook__templates">
            <span className="hr-notebook__templates-label">
              Gợi ý nhanh từ mẫu:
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
                + Hỏi theo yêu cầu JD {pickerOpen ? '▴' : '▾'}
              </button>
            </div>

            {pickerOpen && (
              <div className="hr-notebook__requirement-picker">
                <div className="hr-notebook__picker-header">
                  <input
                    aria-label="Tìm yêu cầu JD"
                    className="hr-notebook__picker-search"
                    onChange={(e) => setRequirementSearch(e.target.value)}
                    placeholder="Lọc yêu cầu JD (ví dụ: React, Node.js, Design System…)"
                    type="search"
                    value={requirementSearch}
                  />
                </div>
                <div
                  aria-label="Yêu cầu để thêm câu hỏi"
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
                              ? `Có ${req.evidence.length} bằng chứng trong CV`
                              : 'Chưa thấy rõ trong CV · Nên hỏi'}
                          </span>
                        </div>
                        <button
                          aria-label={`Thêm câu hỏi: ${req.text}`}
                          className="hr-notebook__req-add-btn"
                          disabled={questions.length >= 30}
                          onClick={() => {
                            addQuestion(
                              req.requirementId,
                              `Bạn có thể mô tả kinh nghiệm thực tế với “${req.text.slice(0, 400)}”, vai trò và kết quả của bạn?`,
                            )
                            setPickerOpen(false)
                          }}
                          type="button"
                        >
                          + Tạo câu hỏi
                        </button>
                      </div>
                    )
                  })}
                  {filteredRequirements.length === 0 && (
                    <p className="hr-notebook__picker-empty">
                      Không tìm thấy yêu cầu phù hợp với từ khóa.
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
            <strong>Chưa có câu hỏi nào trong phiếu</strong>
            <p>
              Nhập câu hỏi ở ô phía trên hoặc chọn nhanh một mẫu gợi ý / yêu cầu
              từ JD để bắt đầu.
            </p>
            <button
              className="hr-notebook__btn hr-notebook__btn--secondary"
              disabled={questions.length >= 30}
              onClick={() => addQuestion()}
              type="button"
            >
              + Thêm khung câu hỏi trống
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
                    ? `Đã chọn ${activeSelectedIds.length}/${questions.length} câu`
                    : `Chọn tất cả (${questions.length} câu)`}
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
                      Bỏ chọn
                    </button>
                    <button
                      className="hr-notebook__bulk-delete-btn"
                      onClick={handleBulkDelete}
                      type="button"
                    >
                      Xóa đã chọn ({activeSelectedIds.length})
                    </button>
                  </>
                ) : (
                  questions.length > 1 && (
                    <button
                      className="hr-notebook__bulk-clear-btn"
                      onClick={handleDeleteAll}
                      type="button"
                    >
                      Xóa tất cả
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
                        aria-label={`Chọn câu ${index + 1}`}
                        checked={isSelected}
                        className="hr-notebook__q-checkbox"
                        onChange={() => toggleSelectQuestion(q.id)}
                        type="checkbox"
                      />
                      <span className="hr-notebook__q-number">
                        Câu {index + 1}
                      </span>
                      {linkedReq && (
                        <span className="hr-notebook__q-source-badge">
                          Theo yêu cầu JD
                        </span>
                      )}
                    </div>

                    <div className="hr-notebook__question-controls">
                      <button
                        aria-label={`Đưa câu ${index + 1} lên`}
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
                        title="Di chuyển lên"
                        type="button"
                      >
                        ↑
                      </button>
                      <button
                        aria-label={`Đưa câu ${index + 1} xuống`}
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
                        title="Di chuyển xuống"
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
                            `Xóa câu ${index + 1}? Câu hỏi, câu trả lời và nhận xét của câu này sẽ bị xóa khỏi phiếu khi bạn lưu.`,
                            removeCurrent,
                          )
                        }}
                        type="button"
                      >
                        Xóa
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
                                Soi đoạn {hitIndex + 1} trên PDF
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  )}

                  <label className="hr-notebook__field">
                    <span className="hr-notebook__field-label">
                      Nội dung câu hỏi
                    </span>
                    <textarea
                      aria-label="Câu hỏi"
                      className="hr-notebook__textarea"
                      maxLength={1000}
                      onChange={(e) =>
                        updateQuestion(q.id, { question: e.target.value })
                      }
                      placeholder="Nhập nội dung câu hỏi…"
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
                        + Ghi nhận câu trả lời & nhận xét trong buổi phỏng vấn
                      </button>
                    </div>
                  ) : (
                    <div className="hr-notebook__notes-panel">
                      <label className="hr-notebook__field">
                        <span className="hr-notebook__field-label">
                          Câu trả lời / ghi nhận phỏng vấn
                        </span>
                        <textarea
                          aria-label="Câu trả lời / ghi nhận phỏng vấn"
                          className="hr-notebook__textarea"
                          maxLength={4000}
                          onChange={(e) =>
                            updateQuestion(q.id, { answer: e.target.value })
                          }
                          placeholder="Ghi nhanh ý chính ứng viên trả lời…"
                          rows={2}
                          value={q.answer}
                        />
                      </label>

                      <label className="hr-notebook__field">
                        <span className="hr-notebook__field-label">
                          Nhận xét người phỏng vấn (tùy chọn)
                        </span>
                        <textarea
                          aria-label="Nhận xét người phỏng vấn"
                          className="hr-notebook__textarea"
                          maxLength={2000}
                          onChange={(e) =>
                            updateQuestion(q.id, { note: e.target.value })
                          }
                          placeholder="Đánh giá mức độ nắm vững, điểm cộng hoặc điểm cần lưu ý…"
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
              Đánh giá độ chính xác của gợi ý AI (Tùy chọn · Dành cho nội bộ HR)
            </strong>
            <span>
              Không bắt buộc để chuẩn bị phỏng vấn. Chỉ mở khi cần góp ý bằng
              chứng AI hoặc duyệt chéo.
            </span>
          </div>
          <span className="hr-notebook__support-pill">
            {submittedFeedbackCount > 0
              ? `Đã góp ý ${submittedFeedbackCount}/${oldSources.length}`
              : 'Mở rộng'}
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
          <h4>Bản lưu từ kết quả đối chiếu trước đó</h4>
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