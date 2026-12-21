import type { RecruiterApplicationsTranslations } from '../../../i18n/types'
import type { Ai2FeatureSummary } from '../../../types/ai-summary.types'
import type { RecruiterApplicationItem } from '../types'
import { AiMatchBadge } from './AiMatchBadge'

type ApplicationTableHandlers = {
  onEmail: (application: RecruiterApplicationItem) => void
  onOpenResume: (application: RecruiterApplicationItem) => void
  onView: (application: RecruiterApplicationItem) => void
}

type ApplicationTableProps = {
  actions: RecruiterApplicationsTranslations['results']
  ai2Features?: Readonly<Record<string, Ai2FeatureSummary>>
  ai2Ranks?: Readonly<Record<string, number>>
  applications: ReadonlyArray<RecruiterApplicationItem>
  columns: RecruiterApplicationsTranslations['results']['columns']
  handlers: ApplicationTableHandlers
  locale?: string
  matchLabels: RecruiterApplicationsTranslations['match']
  onSelectApplication?: (application: RecruiterApplicationItem) => void
  statusLabels: RecruiterApplicationsTranslations['statusLabels']
}

function formatAi2SignalLine(summary: Ai2FeatureSummary, locale?: string): string {
  const vi = !locale || locale === 'vi'
  const ja = locale === 'ja'
  const parts: string[] = []
  if (summary.requirementTotalCount > 0) {
    parts.push(
      vi
        ? `${summary.evidenceCoveredCount}/${summary.requirementTotalCount} YC có bằng chứng`
        : ja
          ? `${summary.evidenceCoveredCount}/${summary.requirementTotalCount}要件に根拠あり`
          : `${summary.evidenceCoveredCount}/${summary.requirementTotalCount} reqs evidenced`,
    )
  }
  if (summary.meanSimilarityScore !== null) {
    parts.push(
      vi
        ? `TB ${summary.meanSimilarityScore.toFixed(0)}/100`
        : ja
          ? `平均 ${summary.meanSimilarityScore.toFixed(0)}/100`
          : `Avg ${summary.meanSimilarityScore.toFixed(0)}/100`,
    )
  }
  if (summary.knownExperienceMonths !== null) {
    parts.push(
      vi
        ? `${summary.knownExperienceMonths} tháng KN`
        : ja
          ? `経験 ${summary.knownExperienceMonths}ヶ月`
          : `${summary.knownExperienceMonths}m exp`,
    )
  }
  if (summary.timelineIncomplete) {
    parts.push(vi ? 'Mốc TG chưa đủ' : ja ? '期間情報不足' : 'Timeline partial')
  }
  return parts.join(' · ')
}

function getInitials(name?: string | null) {
  const parts = (name ?? '').trim().split(/\s+/)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : ''
  return `${first}${last}`.toUpperCase() || '?'
}

function ViewIcon() {
  return (
    <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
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

function ResumeIcon() {
  return (
    <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M14 3v5h5" />
      <path d="M6 3h8l5 5v13H6z" />
      <path d="M9 13h6" />
      <path d="M9 17h4" />
    </svg>
  )
}

export function ApplicationTable({
  actions,
  ai2Features,
  ai2Ranks,
  applications,
  columns,
  handlers,
  locale,
  matchLabels,
  onSelectApplication,
  statusLabels,
}: ApplicationTableProps) {
  const handleRowClick = (application: RecruiterApplicationItem) => {
    if (onSelectApplication) {
      onSelectApplication(application)
    } else {
      handlers.onView(application)
    }
  }

  return (
    <div className="recruiter-applications-table-wrap">
      <table className="recruiter-applications-table">
        <caption className="sr-only">{actions.caption}</caption>
        <thead>
          <tr>
            <th scope="col">{columns.candidate}</th>
            <th scope="col">{columns.job}</th>
            <th scope="col">{columns.status}</th>
            <th scope="col">{columns.score}</th>
            <th scope="col">{columns.submittedAt}</th>
            <th className="recruiter-applications-table__actions-col" scope="col">
              {columns.actions}
            </th>
          </tr>
        </thead>
        <tbody>
          {applications.map((application) => {
            const candidateDisplayName = application.candidateName || actions.unnamedCandidate
            const rank = ai2Ranks?.[application.id]
            const featureSummary = ai2Features?.[application.id]
            const rankTierClass =
              rank === 1
                ? ' recruiter-ai2-rank-badge--top1'
                : rank === 2
                  ? ' recruiter-ai2-rank-badge--top2'
                  : rank === 3
                    ? ' recruiter-ai2-rank-badge--top3'
                    : ''
            const rowTopClass = rank !== undefined && rank <= 3 ? ' recruiter-ai2-row--priority' : ''
            return (
            <tr
              className={`cursor-pointer hover:bg-[var(--color-surface-subtle)] transition-colors${rowTopClass}`}
              key={application.id}
              onClick={() => handleRowClick(application)}
            >
              <td>
                <div className="recruiter-applications-candidate-cell">
                  <span aria-hidden="true" className="recruiter-applications-avatar">
                    {getInitials(application.candidateName)}
                  </span>
                  <div>
                    <p className="recruiter-applications-candidate-cell__name">
                      {rank !== undefined && (
                        <span
                          className={`recruiter-ai2-rank-badge${rankTierClass}`}
                          title={
                            !locale || locale === 'vi'
                              ? `Ưu tiên xem thứ ${rank} trong tin tuyển dụng này (AI Ranking)`
                              : locale === 'ja'
                                ? `この求人でのAI確認優先順位：${rank}位`
                                : `Suggested review priority #${rank} for this job (AI Ranking)`
                          }
                        >
                          #{rank}
                          {rank === 1 ? (!locale || locale === 'vi' ? ' Ưu tiên' : locale === 'ja' ? ' 最優先' : ' Top') : ''}
                        </span>
                      )}
                      {candidateDisplayName}
                    </p>
                    <p className="recruiter-applications-candidate-cell__email">{application.candidateEmail}</p>
                    {rank !== undefined && featureSummary ? (
                      <p className="recruiter-ai2-signal-line" title={
                        !locale || locale === 'vi'
                          ? 'Tín hiệu đầu vào thực tế của AI Ranking: số yêu cầu có bằng chứng AI1, độ tương đồng trung bình thang 0–100 và số tháng kinh nghiệm xác định được.'
                          : locale === 'ja'
                            ? 'AIランキングの実入力特徴量：根拠のある要件数、平均類似度（0〜100）、確認できた経験月数。'
                            : 'Observed AI Ranking input signals: evidenced requirements, mean 0–100 similarity, and recorded experience months.'
                      }>
                        {formatAi2SignalLine(featureSummary, locale)}
                      </p>
                    ) : null}
                  </div>
                </div>
              </td>
              <td>
                <p className="recruiter-applications-table__job">{application.jobTitle}</p>
                <small>{application.candidateHeadline}</small>
              </td>
              <td>
                <span className={`recruiter-application-status recruiter-application-status--${application.status}`}>
                  {statusLabels[application.status]}
                </span>
              </td>
              <td>
                <AiMatchBadge application={application} labels={matchLabels} />
              </td>
              <td className="recruiter-applications-table__meta">{application.submittedAt}</td>
              <td>
                <div className="recruiter-applications-table__actions">
                  <button
                    aria-label={`${actions.actionView}: ${candidateDisplayName}`}
                    className="recruiter-applications-icon-button"
                    onClick={(event) => {
                      event.stopPropagation()
                      handlers.onView(application)
                    }}
                    title={actions.actionView}
                    type="button"
                  >
                    <ViewIcon />
                  </button>
                  <button
                    aria-label={`${actions.actionEmail}: ${candidateDisplayName}`}
                    className="recruiter-applications-icon-button"
                    onClick={(event) => {
                      event.stopPropagation()
                      handlers.onEmail(application)
                    }}
                    title={actions.actionEmail}
                    type="button"
                  >
                    <MailIcon />
                  </button>
                  <button
                    aria-label={`${actions.actionDownload}: ${candidateDisplayName}`}
                    className="recruiter-applications-icon-button"
                    onClick={(event) => {
                      event.stopPropagation()
                      handlers.onOpenResume(application)
                    }}
                    title={actions.actionDownload}
                    type="button"
                  >
                    <ResumeIcon />
                  </button>
                </div>
              </td>
            </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
