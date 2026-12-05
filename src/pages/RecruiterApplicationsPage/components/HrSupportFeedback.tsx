import { useState } from 'react'
import { z } from 'zod'
import './hr-support-feedback.css'

const hash = z.string().regex(/^[a-f0-9]{64}$/)
export const supportTarget = 'requirement-textual-support-v1' as const
export const supportLabels = {
  SUPPORTED: 'Có bằng chứng hỗ trợ',
  PARTIAL: 'Hỗ trợ một phần',
  CONTRADICTED: 'Có bằng chứng trái ngược',
  INSUFFICIENT_CONTEXT: 'Chưa đủ ngữ cảnh',
} as const

export const supportJudgmentSchema = z.object({
  targetVersion: z.literal(supportTarget),
  label: z.enum([
    'SUPPORTED',
    'PARTIAL',
    'CONTRADICTED',
    'INSUFFICIENT_CONTEXT',
  ]),
  evidenceIds: z.array(z.string()).max(3),
  rationale: z.string(),
  uncertain: z.boolean(),
  binding: z.object({
    resultId: z.string(),
    jobSnapshotSha256: hash,
    candidateSnapshotSha256: hash,
    planContentSha256: hash.nullable(),
    retrievalModelVersion: z.string(),
    verifierModelVersion: z.string().nullable(),
    assessmentSource: z.string().nullable(),
    requirementTextSha256: hash,
    evidenceTextSha256: hash,
    sourceScope: z.literal('RETRIEVED_EVIDENCE_ONLY'),
    planStateScope: z.literal('AT_MATCHING_TIME'),
    currentPlanRevalidated: z.literal(false),
    freshness: z.literal('SNAPSHOT_AT_CHECK_TIME'),
  }),
  submission: z.object({
    submittedBy: z.string().min(1),
    submittedAt: z.string(),
    submittedRevision: z.number().int().positive(),
    contentSha256: hash,
  }),
  workflow: z.object({
    state: z.enum(['SUBMITTED', 'HOLD', 'REVIEWED']),
    holdReasons: z.array(z.string()),
    checkedAt: z.string(),
    approvalResetReason: z.literal('WORKSPACE_REVISION_CHANGED').optional(),
    review: z
      .object({
        reviewedBy: z.string(),
        reviewedAt: z.string(),
        reviewedRevision: z.number().int(),
        submittedRevision: z.number().int(),
        submittedContentSha256: hash,
        decision: z.enum(['APPROVE', 'HOLD']),
        reason: z.string(),
      })
      .optional(),
  }),
})

export const readinessSchema = z.object({
  success: z.literal(true),
  data: z.object({
    schemaVersion: z.literal('support-export-readiness-v1'),
    targetVersion: z.literal(supportTarget),
    workspaceRevision: z.number().int(),
    checkedAt: z.string(),
    optIn: z.literal(true),
    exportAllowed: z.literal(false),
    rows: z.array(z.never()).length(0),
    isTrainingLabel: z.literal(false),
    hiringDecision: z.null(),
    bindingScope: z.literal('LATEST_MATCHING_RESULT'),
    planStateScope: z.literal('AT_MATCHING_TIME'),
    currentPlanRevalidated: z.literal(false),
    freshness: z.literal('SNAPSHOT_AT_CHECK_TIME'),
    stale: z.boolean(),
    freshnessUnavailable: z.boolean(),
    counts: z.object({
      judgments: z.number(),
      reviewed: z.number(),
      reviewExcluded: z.number(),
      sourceExcluded: z.number(),
      excluded: z.number(),
      eligible: z.literal(0),
      exported: z.literal(0),
    }),
    reasons: z.array(z.string()),
  }),
})

export type SupportJudgment = z.infer<typeof supportJudgmentSchema>
export type SupportDraft = Pick<
  SupportJudgment,
  'label' | 'evidenceIds' | 'rationale' | 'uncertain'
> & { requirementId: string }
export type SupportAction =
  | { route: 'support-judgments'; judgments: SupportDraft[] }
  | { route: 'support-review'; decision: 'APPROVE' | 'HOLD'; reason: string }
  | { route: 'support-export-readiness' }
export type SupportReadiness = z.infer<typeof readinessSchema>['data']
type Source = {
  requirementId: string
  text: string
  evidence: { evidenceId: string; text: string; source: string }[]
}

export function HrSupportFeedback({
  sources,
  rows,
  userId,
  revision,
  disabled,
  onDirty,
  onSubmit,
  readiness,
}: {
  sources: Source[]
  rows: { requirementId: string; supportJudgment?: SupportJudgment }[]
  userId?: string
  revision: number
  disabled: boolean
  onDirty: (dirty: boolean) => void
  onSubmit: (action: SupportAction) => Promise<void>
  readiness: SupportReadiness | null
}) {
  const [drafts, setDrafts] = useState<SupportDraft[]>([])
  const [reason, setReason] = useState('')
  const [optIn, setOptIn] = useState(false)
  const [error, setError] = useState('')
  const saved = rows.filter((row) => row.supportJudgment)
  const selfReview = saved.some(
    (row) => row.supportJudgment!.submission.submittedBy === userId,
  )
  const reviewBlocked =
    disabled || !userId || !saved.length || selfReview || drafts.length > 0
  const approveBlocked =
    reviewBlocked ||
    saved.some(
      (row) =>
        row.supportJudgment!.workflow.state !== 'SUBMITTED' ||
        row.supportJudgment!.uncertain ||
        row.supportJudgment!.label === 'INSUFFICIENT_CONTEXT',
    )

  function edit(requirementId: string, update: Partial<SupportDraft>) {
    setDrafts((current) => {
      const existing = current.find(
        (row) => row.requirementId === requirementId,
      )
      const stored = rows.find(
        (row) => row.requirementId === requirementId,
      )?.supportJudgment
      const draft: SupportDraft = existing ?? {
        requirementId,
        label: stored?.label ?? 'INSUFFICIENT_CONTEXT',
        evidenceIds: stored?.evidenceIds ?? [],
        rationale: stored?.rationale ?? '',
        uncertain: stored?.uncertain ?? true,
      }
      return [
        ...current.filter((row) => row.requirementId !== requirementId),
        { ...draft, ...update },
      ]
    })
    onDirty(true)
    setError('')
  }

  function submitDrafts() {
    if (
      drafts.some(
        (row) =>
          !row.rationale.trim() ||
          (row.label !== 'INSUFFICIENT_CONTEXT' && !row.evidenceIds.length),
      )
    ) {
      setError(
        'Mỗi phản hồi cần lý do. Chọn ít nhất một đoạn bằng chứng cho nhãn hỗ trợ, một phần hoặc trái ngược.',
      )
      return
    }
    void onSubmit({ route: 'support-judgments', judgments: drafts })
  }

  return (
    <section className="hr-support" aria-label="Phản hồi bằng chứng">
      <div className="hr-support__intro">
        <h4>Phản hồi bằng chứng từng yêu cầu</h4>
        <p>
          Ghi nhận mức độ CV thể hiện từng yêu cầu (không phải quyết định tuyển
          dụng). Hãy lưu phiếu câu hỏi trước khi gửi phản hồi.
        </p>
      </div>

      {error && (
        <p className="hr-support__alert" role="alert">
          {error}
        </p>
      )}

      {/* Bước 1 */}
      <fieldset
        className="hr-support__step-card"
        disabled={disabled || !!reason.trim()}
      >
        <legend className="hr-support__step-legend">
          <span className="hr-support__step-badge">Bước 1</span>
          <span>Gửi phản hồi theo từng tiêu chí JD</span>
        </legend>

        <div className="hr-support__req-list">
          {sources.map((source) => {
            const stored = rows.find(
              (row) => row.requirementId === source.requirementId,
            )?.supportJudgment
            const draft = drafts.find(
              (row) => row.requirementId === source.requirementId,
            )
            const value = draft ?? stored
            const statusText = stored
              ? stored.workflow.state === 'HOLD'
                ? 'Tạm giữ'
                : stored.workflow.state === 'REVIEWED' &&
                  stored.workflow.review?.reviewedRevision === revision
                  ? 'Đã được HR khác duyệt'
                  : 'Chờ HR khác xem lại'
              : 'Chưa gửi phản hồi'

            return (
              <details
                className="hr-support__requirement"
                key={source.requirementId}
              >
                <summary>
                  <span className="hr-support__req-name">{source.text}</span>
                  <span
                    className={`hr-support__req-status ${stored ? 'is-submitted' : ''
                      }`}
                  >
                    {statusText}
                  </span>
                </summary>

                <div className="hr-support__requirement-body">
                  {stored && (
                    <div className="hr-support__saved">
                      <p>
                        <strong>Đã lưu:</strong> {supportLabels[stored.label]}
                        {stored.uncertain ? ' · Còn băn khoăn' : ''}
                      </p>
                      <p>
                        <strong>Lý do:</strong> {stored.rationale}
                      </p>
                      <p className="hr-support__meta">
                        Người gửi:{' '}
                        {stored.submission.submittedBy === userId
                          ? 'Bạn'
                          : 'HR khác'}{' '}
                        · Phiên bản {stored.submission.submittedRevision} ·{' '}
                        {new Date(
                          stored.submission.submittedAt,
                        ).toLocaleString('vi-VN')}
                      </p>
                      {stored.workflow.approvalResetReason && (
                        <p className="hr-support__meta">
                          Ghi chú đã thay đổi; cần HR khác xem lại ở phiên bản
                          mới.
                        </p>
                      )}
                      {stored.workflow.review && (
                        <p className="hr-support__meta">
                          HR xem lại:{' '}
                          {stored.workflow.review.reviewedBy === userId
                            ? 'Bạn'
                            : 'HR khác'}{' '}
                          · {stored.workflow.review.reason}
                        </p>
                      )}
                    </div>
                  )}

                  <label className="hr-support__field">
                    <span>Mức hỗ trợ: {source.text}</span>
                    <select
                      aria-label={`Mức hỗ trợ: ${source.text}`}
                      onChange={(e) =>
                        edit(source.requirementId, {
                          label: e.target.value as SupportDraft['label'],
                        })
                      }
                      value={value?.label ?? ''}
                    >
                      <option disabled value="">
                        Chọn mức hỗ trợ
                      </option>
                      {Object.entries(supportLabels).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="hr-support__evidence">
                    <p className="hr-support__field-title">
                      Chọn đoạn làm căn cứ (tối đa 3):
                    </p>
                    {source.evidence
                      .filter(
                        (hit, i, all) =>
                          all.findIndex(
                            (item) => item.evidenceId === hit.evidenceId,
                          ) === i,
                      )
                      .map((hit) => (
                        <label
                          className="hr-support__evidence-item"
                          key={hit.evidenceId}
                        >
                          <input
                            checked={
                              value?.evidenceIds.includes(hit.evidenceId) ??
                              false
                            }
                            disabled={
                              !value?.evidenceIds.includes(hit.evidenceId) &&
                              (value?.evidenceIds.length ?? 0) >= 3
                            }
                            onChange={(e) =>
                              edit(source.requirementId, {
                                evidenceIds: e.target.checked
                                  ? [
                                    ...(value?.evidenceIds ?? []),
                                    hit.evidenceId,
                                  ]
                                  : (value?.evidenceIds ?? []).filter(
                                    (id) => id !== hit.evidenceId,
                                  ),
                              })
                            }
                            type="checkbox"
                          />
                          <span>
                            {hit.text} <small>({hit.source})</small>
                          </span>
                        </label>
                      ))}
                    {!source.evidence.length && (
                      <p className="hr-support__empty-hint">
                        Chưa có đoạn bằng chứng cho yêu cầu này. Bạn có thể ghi
                        nhận chưa đủ ngữ cảnh.
                      </p>
                    )}
                  </div>

                  <label className="hr-support__field">
                    <span>Lý do phản hồi: {source.text}</span>
                    <textarea
                      aria-label={`Lý do phản hồi: ${source.text}`}
                      maxLength={2000}
                      onChange={(e) =>
                        edit(source.requirementId, {
                          rationale: e.target.value,
                        })
                      }
                      placeholder="Giải thích ngắn gọn căn cứ đánh giá…"
                      rows={2}
                      value={value?.rationale ?? ''}
                    />
                  </label>

                  <label className="hr-support__check">
                    <input
                      checked={value?.uncertain ?? true}
                      onChange={(e) =>
                        edit(source.requirementId, {
                          uncertain: e.target.checked,
                        })
                      }
                      type="checkbox"
                    />
                    <span>Tôi còn băn khoăn về phản hồi này</span>
                  </label>

                  {(value?.uncertain ||
                    value?.label === 'INSUFFICIENT_CONTEXT') && (
                      <p className="hr-support__hint">
                        Phản hồi này sẽ được tạm giữ để làm rõ thêm.
                      </p>
                    )}
                </div>
              </details>
            )
          })}
        </div>

        <div className="hr-support__btn-row">
          <button
            className="hr-support__btn hr-support__btn--primary"
            disabled={!drafts.length}
            onClick={submitDrafts}
            type="button"
          >
            Gửi phản hồi bằng chứng
          </button>
          <button
            className="hr-support__btn hr-support__btn--ghost"
            disabled={!drafts.length}
            onClick={() => {
              setDrafts([])
              onDirty(false)
              setError('')
            }}
            type="button"
          >
            Bỏ thay đổi phản hồi
          </button>
        </div>
      </fieldset>

      {/* Bước 2 */}
      <fieldset className="hr-support__step-card" disabled={reviewBlocked}>
        <legend className="hr-support__step-legend">
          <span className="hr-support__step-badge">Bước 2</span>
          <span>HR khác xem lại (Duyệt chéo)</span>
        </legend>

        <p className="hr-support__step-desc">
          Xem lại toàn bộ phản hồi đã gửi ở phiên bản {revision}. Người duyệt
          phải khác người gửi phản hồi.
        </p>

        <label className="hr-support__field">
          <span>Lý do xem lại</span>
          <textarea
            maxLength={2000}
            onChange={(e) => {
              setReason(e.target.value)
              onDirty(!!e.target.value.trim())
              setError('')
            }}
            placeholder="Nhập nhận xét duyệt chéo…"
            rows={2}
            value={reason}
          />
        </label>

        <div className="hr-support__btn-row">
          <button
            className="hr-support__btn hr-support__btn--primary"
            disabled={approveBlocked || !reason.trim()}
            onClick={() =>
              void onSubmit({
                route: 'support-review',
                decision: 'APPROVE',
                reason,
              })
            }
            type="button"
          >
            Duyệt phản hồi
          </button>
          <button
            className="hr-support__btn hr-support__btn--secondary"
            disabled={!reason.trim()}
            onClick={() =>
              void onSubmit({
                route: 'support-review',
                decision: 'HOLD',
                reason,
              })
            }
            type="button"
          >
            Tạm giữ phản hồi
          </button>
          <button
            className="hr-support__btn hr-support__btn--ghost"
            disabled={!reason}
            onClick={() => {
              setReason('')
              onDirty(false)
            }}
            type="button"
          >
            Bỏ lý do xem lại
          </button>
        </div>
      </fieldset>

      {selfReview && (
        <p className="hr-support__hint">
          Bạn đã gửi ít nhất một phản hồi trong phiếu này. Một HR khác cần xem
          lại.
        </p>
      )}
      {!selfReview &&
        saved.some(
          (row) => row.supportJudgment!.workflow.state === 'HOLD',
        ) && (
          <p className="hr-support__hint">
            Phản hồi đang tạm giữ cần được gửi lại sau khi làm rõ trước khi
            duyệt.
          </p>
        )}

      {/* Bước 3 */}
      <fieldset
        className="hr-support__step-card"
        disabled={
          disabled || !saved.length || drafts.length > 0 || !!reason.trim()
        }
      >
        <legend className="hr-support__step-legend">
          <span className="hr-support__step-badge">Bước 3</span>
          <span>Kiểm tra điều kiện sử dụng phản hồi</span>
        </legend>

        <label className="hr-support__check">
          <input
            checked={optIn}
            onChange={(e) => setOptIn(e.target.checked)}
            type="checkbox"
          />
          <span>Tôi đồng ý yêu cầu kiểm tra điều kiện sử dụng phản hồi.</span>
        </label>

        <div className="hr-support__btn-row">
          <button
            className="hr-support__btn hr-support__btn--secondary"
            disabled={!optIn}
            onClick={() => void onSubmit({ route: 'support-export-readiness' })}
            type="button"
          >
            Kiểm tra điều kiện
          </button>
        </div>
      </fieldset>

      {readiness && (
        <div className="hr-support__readiness-box" role="status">
          <p>
            Chưa được phép xuất hoặc dùng làm dữ liệu huấn luyện. Không có dòng
            dữ liệu nào được xuất.
          </p>
          <p>
            Đã xem lại: {readiness.counts.reviewed}/{readiness.counts.judgments}{' '}
            phản hồi. Quyền sử dụng nguồn, thời hạn lưu và tình trạng CV chưa
            được xác minh đầy đủ.
          </p>
          {(readiness.stale || readiness.freshnessUnavailable) && (
            <p>Nguồn đã thay đổi hoặc chưa xác minh được; cần tải lại.</p>
          )}
          <p>
            Kết quả kiểm tra tại thời điểm{' '}
            {new Date(readiness.checkedAt).toLocaleString('vi-VN')}; chưa kiểm tra
            lại JD hiện tại.
          </p>
        </div>
      )}
    </section>
  )
}