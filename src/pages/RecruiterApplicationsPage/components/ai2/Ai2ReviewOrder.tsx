import { useEffect, useRef, useState } from 'react'
import { applicationService } from '../../../../services/application.service'
import type { ApplicationResponse } from '../../../../types/application.types'
import type { Ai2FeatureSummary } from '../../../../types/ai-summary.types'
import { ai2FreshnessNotice, ai2UnavailableReason, type Ai2SourceMetadata } from '../../../../types/ai2-demo.types'
import { parseAi2Pool } from '../../../../types/ai2-pool.types'
import './ai2-review-order.css'

// The order uses two pool reads and paginated application reads within one deadline.
const AI2_ORDER_TIMEOUT_MS = 65_000
const SYNCABLE_POOL_REASONS = new Set([
  'INCOMPATIBLE_PLAN_BINDINGS',
  'STALE_JOB_SNAPSHOT',
  'STALE_PLAN_BINDING',
  'RESULTS_NOT_READY',
])

function waitWithSignal(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('Aborted'))
      return
    }
    const id = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      window.clearTimeout(id)
      reject(new Error('Aborted'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export type Ai2TableOrder = {
  applications: ApplicationResponse[]
  ranks: Record<string, number>
  featureSummaries?: Record<string, Ai2FeatureSummary>
}
type Props = {
  jobId: string
  jobTitle?: string
  locale: string
  applied: boolean
  disabled: boolean
  onApply: (order: Ai2TableOrder) => void
  onReset: () => void
}

type PoolItemPayload = {
  applicationId: string
  candidateId: string
  candidateCvId: string
  rankingPosition: number
  featureSummary?: Ai2FeatureSummary
}

export function Ai2ReviewOrder({ jobId, jobTitle, locale, applied, disabled, onApply, onReset }: Props) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'syncing' | 'unavailable'>('idle')
  const [freshness, setFreshness] = useState<Ai2SourceMetadata | null>(null)
  const [comparedCount, setComparedCount] = useState<number>(0)
  const [reason, setReason] = useState<string | undefined>()
  const request = useRef<AbortController | null>(null)
  const vi = locale === 'vi'
  const ja = locale === 'ja'

  useEffect(() => {
    request.current?.abort()
    request.current = null
    setStatus('idle')
    setReason(undefined)
    setComparedCount(0)
    setFreshness(null)
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [jobId])

  function reset() {
    request.current?.abort()
    request.current = null
    setStatus('idle')
    setReason(undefined)
    setComparedCount(0)
    setFreshness(null)
    onReset()
  }

  async function load() {
    reset()
    const controller = new AbortController()
    request.current = controller
    setStatus('loading')
    const timer = window.setTimeout(() => {
      controller.abort()
      if (request.current === controller) {
        request.current = null
        onReset()
        setStatus('unavailable')
      }
    }, AI2_ORDER_TIMEOUT_MS)
    try {
      let payload = await applicationService.getRecruiterJobApplicationRankings(jobId, controller.signal)
      let pool = parseAi2Pool(payload, null, jobId)
      if (request.current === controller) {
        setFreshness(pool)
        setComparedCount(pool.count)
      }
      if (
        pool.status === 'UNAVAILABLE' &&
        pool.reason &&
        SYNCABLE_POOL_REASONS.has(pool.reason) &&
        typeof applicationService.syncRecruiterJobMatching === 'function'
      ) {
        if (request.current === controller) setStatus('syncing')
        await applicationService.syncRecruiterJobMatching(jobId, controller.signal)
        for (let attempt = 0; attempt < 10; attempt++) {
          await waitWithSignal(3_000, controller.signal)
          payload = await applicationService.getRecruiterJobApplicationRankings(jobId, controller.signal)
          pool = parseAi2Pool(payload, null, jobId)
          if (request.current === controller) {
            setFreshness(pool)
            setComparedCount(pool.count)
          }
          if (pool.status === 'READY') break
          if (pool.status !== 'UNAVAILABLE' || !pool.reason || !SYNCABLE_POOL_REASONS.has(pool.reason)) {
            break
          }
        }
      }
      if (pool.status !== 'READY') {
        if (request.current === controller) setReason(pool.reason)
        throw new Error('Pool not comparable')
      }
      const data = (payload as { data: { items: PoolItemPayload[] } }).data
      // Load the complete authorized job list, never reorder just the current server page.
      // Bound reads; a larger or changing list fails closed rather than displaying a partial order.
      const first = await applicationService.getRecruiterApplications(
        { jobId, limit: 100, page: 1, sortBy: 'submittedAt', sortOrder: 'desc' },
        controller.signal,
      )
      if (
        first.meta.page !== 1 ||
        !Number.isInteger(first.meta.total) ||
        first.meta.total < 0 ||
        !Number.isInteger(first.meta.limit) ||
        first.meta.limit < 1 ||
        !Number.isInteger(first.meta.totalPages) ||
        first.meta.totalPages < 1 ||
        first.meta.totalPages > 10
      ) {
        throw new Error('Scope too large')
      }
      const applications = [...first.data]
      for (let page = 2; page <= first.meta.totalPages; page++) {
        controller.signal.throwIfAborted()
        const next = await applicationService.getRecruiterApplications(
          { jobId, limit: 100, page, sortBy: 'submittedAt', sortOrder: 'desc' },
          controller.signal,
        )
        if (next.meta.total !== first.meta.total || next.meta.totalPages !== first.meta.totalPages || next.meta.page !== page) {
          throw new Error('Scope changed')
        }
        applications.push(...next.data)
      }
      controller.signal.throwIfAborted()
      const byId = new Map(applications.map(app => [app.id, app]))
      if (applications.length !== first.meta.total || byId.size !== applications.length || applications.some(app => app.jobId !== jobId)) {
        throw new Error('Incomplete job scope')
      }
      const active = applications.filter(app => app.status === 'SUBMITTED' || app.status === 'OFFERED')
      if (active.length !== pool.count) throw new Error('Active scope changed')
      const ranks: Record<string, number> = {}
      const featureSummaries: Record<string, Ai2FeatureSummary> = {}
      for (const item of data.items) {
        const app = byId.get(item.applicationId)
        if (
          !app ||
          app.candidateId !== item.candidateId ||
          app.candidateCvId !== item.candidateCvId ||
          !['SUBMITTED', 'OFFERED'].includes(app.status)
        ) {
          throw new Error('Pool identity changed')
        }
        ranks[app.id] = item.rankingPosition
        if (item.featureSummary) {
          featureSummaries[app.id] = item.featureSummary
        }
      }
      const latest = await applicationService.getRecruiterJobApplicationRankings(jobId, controller.signal)
      const latestPool = parseAi2Pool(latest, null, jobId)
      if (latestPool.status !== 'READY' || latestPool.currentCvRevalidated !== true) {
        if (request.current === controller) {
          setReason(latestPool.reason)
          setFreshness(latestPool)
        }
        throw new Error('Current CV revalidation failed during loading')
      }
      const initialBinding = { ...(payload as { data: Record<string, unknown> }).data }
      const latestBinding = { ...(latest as { data: Record<string, unknown> }).data }
      // Every identity/model/plan/rank field remains compared; only independent check time may advance.
      delete initialBinding.sourceCheckedAt
      delete latestBinding.sourceCheckedAt
      if (JSON.stringify(latestBinding) !== JSON.stringify(initialBinding)) {
        throw new Error('Pool changed during loading')
      }
      controller.signal.throwIfAborted()
      // Equal positions preserve the normal newest-first order, not an invented tie-break score.
      applications.sort(
        (a, b) =>
          (ranks[a.id] ?? Infinity) - (ranks[b.id] ?? Infinity) ||
          Date.parse(b.submittedAt) - Date.parse(a.submittedAt) ||
          a.id.localeCompare(b.id),
      )
      if (request.current === controller) {
        setFreshness(latestPool)
        setComparedCount(latestPool.count)
        onApply({ applications, ranks, featureSummaries })
        setStatus('idle')
      }
    } catch {
      if (request.current === controller) {
        onReset()
        setStatus('unavailable')
      }
    } finally {
      window.clearTimeout(timer)
      if (request.current === controller) request.current = null
    }
  }

  const titleText = vi
    ? 'Ưu tiên sàng lọc bằng AI'
    : ja
      ? 'AIによる選考優先順位'
      : 'AI Priority Screening'
  const subtitleText = applied
    ? vi
      ? `Đang sắp xếp ${comparedCount > 0 ? `${comparedCount} hồ sơ hoạt động` : 'toàn bộ hồ sơ'} ${jobTitle ? `cho "${jobTitle}"` : ''} theo độ phủ bằng chứng AI1 và kinh nghiệm ghi nhận. Khuyến nghị xem trước nhóm đứng đầu.`
      : ja
        ? `${comparedCount > 0 ? `${comparedCount}件の応募` : '対象応募'}をAI1の根拠と経歴に基づき優先順に表示しています。上位から確認することをおすすめします。`
        : `Ordering ${comparedCount > 0 ? `${comparedCount} active applications` : 'applications'}${jobTitle ? ` for "${jobTitle}"` : ''} by AI1 evidence coverage and recorded experience. Review top-ranked profiles first.`
    : vi
      ? 'Gợi ý thứ tự ưu tiên xem hồ sơ dựa trên bằng chứng từng yêu cầu JD và kinh nghiệm thực tế — giúp HR tiếp cận ứng viên sáng giá nhanh hơn.'
      : ja
        ? '求人要件ごとの根拠と経歴から確認すべき優先順位を提案し、採用担当者の書類選考を支援します。'
        : 'Suggests which applications to review first based on JD evidence coverage and recorded experience — helping HR spot strong profiles faster.'

  const isBusy = status === 'loading' || status === 'syncing'

  return (
    <section
      className={`ai2-review-order${applied ? ' ai2-review-order--active' : ''}`}
      aria-label={titleText}
      aria-busy={isBusy}
    >
      <div className="ai2-review-order__controls">
        <div className="ai2-review-order__lead">
          <span className="ai2-review-order__icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
            </svg>
          </span>
          <div className="ai2-review-order__copy">
            <div className="ai2-review-order__title-row">
              <strong>{titleText}</strong>
              <span className={`ai2-review-order__badge${applied ? ' ai2-review-order__badge--active' : ''}`}>
                {applied
                  ? vi ? 'Đang áp dụng' : ja ? '適用中' : 'Active'
                  : 'AI Ranking'}
              </span>
            </div>
            <p className="ai2-review-order__subtitle">{subtitleText}</p>
          </div>
        </div>
        <button
          type="button"
          className="ai2-review-order__btn ai2-review-order__btn--primary"
          disabled={disabled || isBusy}
          aria-pressed={applied}
          onClick={() => void load()}
        >
          {status === 'syncing'
            ? vi ? 'Đang đồng bộ yêu cầu…' : ja ? '要件を同期中…' : 'Syncing evidence…'
            : status === 'loading'
              ? vi ? 'Đang xếp hạng…' : ja ? '分析中…' : 'Ranking…'
              : applied
                ? vi ? 'Cập nhật thứ tự AI' : ja ? '優先順を更新' : 'Refresh AI order'
                : vi ? 'Sắp xếp ưu tiên bằng AI' : ja ? 'AI優先順を適用' : 'Prioritize with AI'}
        </button>
        {(applied || isBusy) && (
          <button
            type="button"
            className="ai2-review-order__btn ai2-review-order__btn--ghost"
            onClick={reset}
          >
            {vi ? 'Về thứ tự mặc định' : ja ? '通常順に戻す' : 'Restore default'}
          </button>
        )}
      </div>

      {status === 'syncing' ? (
        <p className="ai2-review-order__hint" role="status">
          {vi
            ? 'Đang tự động cập nhật đối chiếu bằng chứng theo yêu cầu mới nhất của tin tuyển dụng, bảng xếp hạng sẽ hiển thị ngay khi hoàn tất…'
            : ja
              ? '最新の求人要件に合わせて応募書類の照合を自動更新しています。完了後すぐに優先順位を表示します…'
              : 'Automatically refreshing evidence against the latest job requirements; ranking will apply once ready…'}
        </p>
      ) : null}

      {disabled ? (
        <p className="ai2-review-order__hint">
          {vi
            ? 'Xóa từ khóa tìm kiếm, đặt bộ lọc trạng thái về "Tất cả" và chờ quá trình đối chiếu hoàn tất để xếp hạng toàn bộ nhóm hồ sơ của tin này.'
            : ja
              ? '検索語とステータス絞り込みを解除し、照合完了後に全応募者を比較できます。'
              : 'Clear search and status filters and wait for matching to finish to prioritize the full applicant group.'}
        </p>
      ) : null}

      {status === 'unavailable' ? (
        <p className="ai2-review-order__alert" role="status">
          {ai2UnavailableReason(reason, locale) ??
            (vi
              ? 'Chưa đủ điều kiện so sánh toàn bộ nhóm hồ sơ (cần ít nhất 2 hồ sơ đang hoạt động đã hoàn tất đối chiếu AI1). Đã giữ thứ tự mặc định.'
              : ja
                ? 'グループ全体を比較できる条件を満たしていないため、通常の順序を維持します。'
                : 'Not enough eligible applications to compare yet (requires at least 2 active applications with AI1 evidence). Default order kept.')}
        </p>
      ) : null}

      {applied ? (
        <div className="ai2-review-order__meta" role="status">
          <span>
            {vi
              ? 'Thứ hạng mang tính tương đối trong cùng tin tuyển dụng để ưu tiên đọc hồ sơ — quyết định cuối cùng luôn thuộc về HR.'
              : ja
                ? '順位は同一求人内での確認優先度であり、最終判断は採用担当者が行います。'
                : 'Ranks are relative within this job to guide review priority — final hiring decisions always belong to HR.'}
          </span>
          {freshness?.sourceCheckedAt ? (
            <span className="ai2-review-order__freshness">{ai2FreshnessNotice(freshness, locale)}</span>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
