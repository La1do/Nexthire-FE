import { useEffect, useRef, useState } from 'react'
import { Check, Plus, RefreshCw, Sparkles } from 'lucide-react'
import { applicationService } from '../../../../services/application.service'
import type { HrEvidenceSummary, HrEvidenceInterviewQuestion } from '../../../../types/ai-summary.types'
import type { HrReview } from '../../../../types/hr-review.types'
import './ai1-copilot-summary.css'

type Props = {
  applicationId: string
  locale: 'vi' | 'en' | 'ja'
  review: HrReview
  onJumpToRequirement?: (requirementId: string) => void
}

const copyByLocale = {
  vi: {
    eyebrow: 'Tóm tắt nhận định AI',
    title: 'Tóm tắt nhận định AI & Gợi ý phỏng vấn',
    regenerate: 'Đánh giá lại',
    loading: 'Đang tổng hợp nhận định từ các đoạn bằng chứng AI1…',
    error: 'Chưa thể tải tóm tắt AI lúc này. Bạn vẫn có thể đối chiếu trực tiếp từng yêu cầu bên dưới.',
    retry: 'Thử lại',
    strengths: 'Điểm có bằng chứng',
    gaps: 'Cần xác minh thêm',
    questions: 'Gợi ý câu hỏi phỏng vấn',
    addQuestion: 'Thêm vào phiếu',
    addedQuestion: 'Đã thêm',
    addAll: 'Thêm tất cả vào phiếu',
    cachedTag: 'Đã lưu sẵn',
    emptyStrengths: 'Chưa có yêu cầu nào đủ bằng chứng ngữ cảnh trực tiếp.',
    emptyGaps: 'Các yêu cầu chính đều đã có đoạn tham chiếu; HR cần xác nhận thêm ngữ cảnh thực tế.',
    reqPrefix: 'YC #',
  },
  en: {
    eyebrow: 'AI Evidence Summary',
    title: 'AI Evidence Summary & Interview Prompts',
    regenerate: 'Re-evaluate',
    loading: 'Synthesizing summary from AI1 evidence passages…',
    error: 'Unable to load AI summary right now. You can still inspect every requirement directly below.',
    retry: 'Retry',
    strengths: 'Evidenced Highlights',
    gaps: 'Needs Verification',
    questions: 'Suggested Interview Questions',
    addQuestion: 'Add to sheet',
    addedQuestion: 'Added',
    addAll: 'Add all to sheet',
    cachedTag: 'Saved',
    emptyStrengths: 'No requirements have direct contextual evidence yet.',
    emptyGaps: 'All key requirements have candidate passages; verify practical depth during interview.',
    reqPrefix: 'Req #',
  },
  ja: {
    eyebrow: 'AI根拠要約',
    title: 'AI根拠要約と面接質問の提案',
    regenerate: '再評価',
    loading: 'AI1の根拠から要約を作成しています…',
    error: '現在AI要約を読み込めません。下の各要件から直接確認できます。',
    retry: '再試行',
    strengths: '根拠のある強み',
    gaps: '確認が必要な点',
    questions: '面接質問の提案',
    addQuestion: 'シートに追加',
    addedQuestion: '追加済み',
    addAll: 'すべて追加',
    cachedTag: '保存済み',
    emptyStrengths: '直接的な文脈根拠のある要件はまだありません。',
    emptyGaps: '主要要件に参照箇所があります。面接で詳細を確認してください。',
    reqPrefix: '要件 #',
  },
} as const

export function Ai1CopilotSummary({ applicationId, locale, review, onJumpToRequirement }: Props) {
  const t = copyByLocale[locale] ?? copyByLocale.vi
  const [summary, setSummary] = useState<HrEvidenceSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [addedKeys, setAddedKeys] = useState<Set<string>>(() => new Set())
  const abortRef = useRef<AbortController | null>(null)

  const reqIndexById = new Map(review.requirements.map((item, idx) => [item.requirementId, idx + 1]))

  const canSummarize =
    review.requirements.length > 0 &&
    review.assessmentStatus !== 'NOT_PERFORMED' &&
    review.assessmentStatus !== 'UNAVAILABLE'

  async function requestSummary(forceRefresh = false) {
    if (!canSummarize) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(false)
    try {
      const data = await applicationService.summarizeRecruiterApplicationEvidence(
        applicationId,
        { locale, forceRefresh },
        controller.signal,
      )
      if (!controller.signal.aborted) {
        setSummary(data)
      }
    } catch {
      if (!controller.signal.aborted) {
        setError(true)
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setSummary(null)
    setError(false)
    setAddedKeys(new Set())
    if (!canSummarize) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    applicationService
      .summarizeRecruiterApplicationEvidence(
        applicationId,
        { locale, forceRefresh: false },
        controller.signal,
      )
      .then(data => {
        if (!controller.signal.aborted) {
          setSummary(data)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true)
        }
      })
      .finally(() => {
        if (abortRef.current === controller) {
          abortRef.current = null
          setLoading(false)
        }
      })
    return () => {
      controller.abort()
      if (abortRef.current === controller) {
        abortRef.current = null
      }
    }
  }, [applicationId, review.resultId, locale, canSummarize])

  function pushQuestionToNotebook(item: HrEvidenceInterviewQuestion, idx: number, reveal = false) {
    const key = `${idx}:${item.question}`
    const accepted = window.dispatchEvent(
      new CustomEvent('hr-workspace-add-question', {
        cancelable: true,
        detail: {
          question: item.question,
          requirementId: item.requirementId,
          focus: item.focus,
          reveal,
        },
      }),
    )
    if (!accepted) return
    setAddedKeys(prev => {
      const next = new Set(prev)
      next.add(key)
      return next
    })
  }

  function pushAllQuestions() {
    if (!summary) return
    summary.interviewQuestions.forEach((item, idx) => {
      pushQuestionToNotebook(item, idx, idx === summary.interviewQuestions.length - 1)
    })
  }

  if (!canSummarize) {
    return null
  }

  return (
    <section className={`ai1-copilot${summary ? ' ai1-copilot--expanded' : ''}`} aria-label={t.title}>
      <div className="ai1-copilot__header">
        <div className="ai1-copilot__heading">
          <span className="ai1-copilot__icon" aria-hidden="true">
            <Sparkles size={15} />
          </span>
          <div>
            <div className="ai1-copilot__title-row">
              <h4>{t.title}</h4>
              {summary?.cached ? <span className="ai1-copilot__chip">{t.cachedTag}</span> : null}
            </div>
          </div>
        </div>
        <div className="ai1-copilot__actions">
          {summary ? (
            <button
              type="button"
              className="ai1-copilot__btn ai1-copilot__btn--ghost"
              disabled={loading}
              onClick={() => void requestSummary(true)}
            >
              <RefreshCw size={13} />
              <span>{t.regenerate}</span>
            </button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="ai1-copilot__loading" role="status">
          <div className="ai1-copilot__skeleton ai1-copilot__skeleton--lg" />
          <div className="ai1-copilot__skeleton ai1-copilot__skeleton--md" />
          <p>{t.loading}</p>
        </div>
      ) : null}

      {error && !loading ? (
        <div className="ai1-copilot__error" role="status">
          <span>{t.error}</span>
          <button type="button" className="ai1-copilot__btn ai1-copilot__btn--ghost" onClick={() => void requestSummary(false)}>
            {t.retry}
          </button>
        </div>
      ) : null}

      {summary && !loading ? (
        <div className="ai1-copilot__body">
          <p className="ai1-copilot__summary">{summary.summary}</p>

          <div className="ai1-copilot__columns">
            <div className="ai1-copilot__box ai1-copilot__box--strengths">
              <h5>{t.strengths}</h5>
              {summary.strengths.length ? (
                <ul>
                  {summary.strengths.map((item, idx) => (
                    <li key={idx}>
                      <span>{item.text}</span>
                      {item.requirementIds.length > 0 && (
                        <span className="ai1-copilot__refs">
                          {item.requirementIds.map(reqId => {
                            const num = reqIndexById.get(reqId)
                            if (!num) return null
                            return (
                              <button
                                key={reqId}
                                type="button"
                                className="ai1-copilot__ref-chip"
                                onClick={() => onJumpToRequirement?.(reqId)}
                              >
                                {t.reqPrefix}{num}
                              </button>
                            )
                          })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ai1-copilot__empty">{t.emptyStrengths}</p>
              )}
            </div>

            <div className="ai1-copilot__box ai1-copilot__box--gaps">
              <h5>{t.gaps}</h5>
              {summary.gapsToVerify.length ? (
                <ul>
                  {summary.gapsToVerify.map((item, idx) => (
                    <li key={idx}>
                      <span>{item.text}</span>
                      {item.requirementIds.length > 0 && (
                        <span className="ai1-copilot__refs">
                          {item.requirementIds.map(reqId => {
                            const num = reqIndexById.get(reqId)
                            if (!num) return null
                            return (
                              <button
                                key={reqId}
                                type="button"
                                className="ai1-copilot__ref-chip ai1-copilot__ref-chip--amber"
                                onClick={() => onJumpToRequirement?.(reqId)}
                              >
                                {t.reqPrefix}{num}
                              </button>
                            )
                          })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ai1-copilot__empty">{t.emptyGaps}</p>
              )}
            </div>
          </div>

          {summary.interviewQuestions.length > 0 ? (
            <div className="ai1-copilot__questions">
              <div className="ai1-copilot__questions-head">
                <h5>{t.questions}</h5>
                <button
                  type="button"
                  className="ai1-copilot__btn ai1-copilot__btn--subtle"
                  onClick={pushAllQuestions}
                >
                  <Plus size={13} />
                  <span>{t.addAll}</span>
                </button>
              </div>
              <ol>
                {summary.interviewQuestions.map((item, idx) => {
                  const key = `${idx}:${item.question}`
                  const isAdded = addedKeys.has(key)
                  const reqNum = item.requirementId ? reqIndexById.get(item.requirementId) : undefined
                  return (
                    <li key={key}>
                      <div className="ai1-copilot__question-copy">
                        <p>{item.question}</p>
                        {(item.focus || reqNum) ? (
                          <div className="ai1-copilot__question-meta">
                            {reqNum ? (
                              <button
                                type="button"
                                className="ai1-copilot__ref-chip"
                                onClick={() => item.requirementId && onJumpToRequirement?.(item.requirementId)}
                              >
                                {t.reqPrefix}{reqNum}
                              </button>
                            ) : null}
                            {item.focus ? <span>{item.focus}</span> : null}
                          </div>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className={`ai1-copilot__btn ${isAdded ? 'ai1-copilot__btn--added' : 'ai1-copilot__btn--subtle'}`}
                        onClick={() => pushQuestionToNotebook(item, idx, false)}
                      >
                        {isAdded ? <Check size={13} /> : <Plus size={13} />}
                        <span>{isAdded ? t.addedQuestion : t.addQuestion}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </div>
          ) : null}

          <p className="ai1-copilot__footnote">{summary.groundingNote}</p>
        </div>
      ) : null}
    </section>
  )
}
