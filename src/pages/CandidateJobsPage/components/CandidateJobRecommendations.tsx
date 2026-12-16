import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthContext } from '../../../context/authContextValue'
import { useLocale, useTranslations } from '../../../i18n'
import type { CandidateJobsTranslations } from '../../../i18n/types'
import { getApiErrorCode } from '../../../lib/api/apiError'
import { applicationService } from '../../../services/application.service'
import {
  candidateService,
  type CandidateJobRecommendations as Recommendations,
  type RecommendationCv,
} from '../../../services/candidate.service'
import { Button } from '../../_components'
import { createJobDetailHrefById } from '../../_utils/jobRoutes'
import './candidate-job-recommendations.css'

type QuickFilter = 'all' | 'unapplied' | 'highMatch' | 'remoteOrHybrid'

const PAGE_SIZE = 8

const localeDateMap = {
  vi: 'vi-VN',
  en: 'en-US',
  ja: 'ja-JP',
} as const

function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in values ? String(values[key]) : `{${key}}`,
  )
}

function getCompanyInitials(name: string | null | undefined): string {
  const cleaned = (name ?? '').trim()
  if (!cleaned) return 'NH'
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
}

function readError(cause: unknown, errors: CandidateJobsTranslations['recommendations']['errors']): string {
  const status = (cause as { response?: { status?: number } }).response?.status
  if (status === 409) {
    const code = getApiErrorCode(cause)
    return code === 'RECOMMENDATIONS_PARSE_REQUIRED' || code === 'RECOMMENDATIONS_PARSE_MISSING'
      ? errors.parseRequired
      : errors.conflict
  }
  if (status === 404) return errors.notFound
  if (status === 401 || status === 403) return errors.unauthorized
  if (status === 503) return errors.serviceUnavailable
  return errors.fallback
}

const cvBinding = (cv: RecommendationCv) => `${cv.id}:${cv.parsedAt ?? ''}:${cv.updatedAt}`

export function CandidateJobRecommendations() {
  const auth = useContext(AuthContext)
  const { pages } = useTranslations()
  const copy = pages.candidateJobs.recommendations
  const identity = `${auth?.user?.id ?? ''}:${auth?.user?.companyId ?? ''}:${auth?.user?.role ?? ''}:${auth?.isHydratingUser ?? true}`
  const liveIdentity = useRef(identity)
  liveIdentity.current = identity

  if (!auth || auth.isHydratingUser) {
    return (
      <section className="candidate-recommendations">
        <p role="status" className="candidate-recommendations__status-note">
          {copy.loadingAccount}
        </p>
      </section>
    )
  }

  if (auth.user?.role !== 'CANDIDATE') return null

  return (
    <RecommendationSelector
      key={identity}
      userId={auth.user.id}
      isCurrent={() => liveIdentity.current === identity}
    />
  )
}

function RecommendationSelector({ userId, isCurrent }: { userId: string; isCurrent: () => boolean }) {
  const { locale } = useLocale()
  const { pages } = useTranslations()
  const copy = pages.candidateJobs.recommendations
  const dateLocale = localeDateMap[locale]

  const [searchParams] = useSearchParams()
  const initialCvId = searchParams.get('cvId')?.trim() || ''
  const [cvs, setCvs] = useState<RecommendationCv[]>([])
  const [selectedId, setSelectedId] = useState(initialCvId)
  const [appliedJobIds, setAppliedJobIds] = useState<ReadonlySet<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [startingCvId, setStartingCvId] = useState('')
  const [parseFeedback, setParseFeedback] = useState<{ cvId: string; message: string } | null>(null)
  const [fetchTrigger, setFetchTrigger] = useState(0)

  const generation = useRef(0)
  const parseRequest = useRef<AbortController | null>(null)
  const currentIdentity = useRef(isCurrent)
  currentIdentity.current = isCurrent
  const currentSelection = useRef(selectedId)
  currentSelection.current = selectedId
  const errorsRef = useRef(copy.errors)
  errorsRef.current = copy.errors
  const timeoutMessageRef = useRef(copy.parseActions.pollTimeout)
  timeoutMessageRef.current = copy.parseActions.pollTimeout

  const selected = cvs.find(cv => cv.id === selectedId)
  const readyCv = !loading && !error && selected?.parseStatus === 'PARSED' ? selected : null
  const parsingCvId = !loading && !error && selected?.parseStatus === 'PARSING' ? selected.id : ''
  const binding = readyCv ? cvBinding(readyCv) : ''
  const liveBinding = useRef(binding)
  liveBinding.current = binding

  useEffect(() => {
    const run = ++generation.current
    const controller = new AbortController()
    setLoading(true)
    setError('')

    candidateService
      .getRecommendationCvs(userId, controller.signal)
      .then(data => {
        if (controller.signal.aborted || !currentIdentity.current() || generation.current !== run) return
        setCvs(data)
        setSelectedId(id =>
          data.some(cv => cv.id === id)
            ? id
            : initialCvId && data.some(cv => cv.id === initialCvId)
              ? initialCvId
              : '',
        )
      })
      .catch(cause => {
        if (!controller.signal.aborted && currentIdentity.current() && generation.current === run) {
          setCvs([])
          setError(readError(cause, errorsRef.current))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && currentIdentity.current() && generation.current === run) {
          setLoading(false)
        }
      })

    applicationService
      .getMyApplications({ limit: 100, page: 1 })
      .then(res => {
        if (controller.signal.aborted || !currentIdentity.current()) return
        setAppliedJobIds(new Set(res.data.map(app => app.jobId)))
      })
      .catch(() => {
        /* optional badge */
      })

    return () => controller.abort()
  }, [userId, attempt, initialCvId])

  useEffect(() => () => parseRequest.current?.abort(), [])

  useEffect(() => {
    if (!parsingCvId) return
    const controller = new AbortController()
    const run = generation.current
    const active = () =>
      !controller.signal.aborted &&
      currentIdentity.current() &&
      currentSelection.current === parsingCvId &&
      generation.current === run
    let timer: number | undefined

    const deadline = window.setTimeout(() => {
      if (active()) {
        setParseFeedback({ cvId: parsingCvId, message: timeoutMessageRef.current })
      }
      controller.abort()
    }, 90_000)

    async function poll() {
      if (!active()) return
      try {
        const list = await candidateService.getRecommendationCvs(userId, controller.signal)
        if (!active()) return
        const updated = list.find(cv => cv.id === parsingCvId)
        if (!updated) {
          setCvs(list)
          setSelectedId(id => (id === parsingCvId ? '' : id))
          return
        }
        if (updated.parseStatus !== 'PARSING') {
          setCvs(rows => rows.map(cv => (cv.id === parsingCvId ? updated : cv)))
          return
        }
      } catch (cause) {
        if (!active()) return
        const status = (cause as { response?: { status?: number } }).response?.status
        if (status === 401 || status === 403) {
          setParseFeedback({ cvId: parsingCvId, message: readError(cause, errorsRef.current) })
          window.clearTimeout(deadline)
          controller.abort()
          return
        }
      }
      if (active()) timer = window.setTimeout(poll, 2500)
    }

    timer = window.setTimeout(poll, 2500)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      window.clearTimeout(deadline)
    }
  }, [parsingCvId, userId])

  function refreshCvs() {
    generation.current += 1
    liveBinding.current = ''
    setParseFeedback(null)
    setLoading(true)
    setAttempt(value => value + 1)
  }

  function selectCv(id: string) {
    currentSelection.current = id
    liveBinding.current = ''
    setParseFeedback(null)
    setFetchTrigger(0)
    setSelectedId(id)
  }

  async function startCvParse() {
    if (
      !selected ||
      !currentIdentity.current() ||
      parseRequest.current ||
      (selected.parseStatus !== 'NOT_PARSED' && selected.parseStatus !== 'FAILED')
    ) {
      return
    }
    const cvId = selected.id
    const controller = new AbortController()
    parseRequest.current = controller
    setParseFeedback(null)
    setStartingCvId(cvId)

    try {
      const cv = await candidateService.parseCvForRecommendations(cvId, controller.signal)
      if (!controller.signal.aborted && currentIdentity.current()) {
        setCvs(rows => rows.map(row => (row.id === cvId ? cv : row)))
      }
    } catch (cause) {
      if (!controller.signal.aborted && currentIdentity.current()) {
        const status = (cause as { response?: { status?: number } }).response?.status
        const message =
          status === 401 || status === 403 || status === 404
            ? readError(cause, copy.errors)
            : copy.parseActions.startFailed
        setParseFeedback({ cvId, message })
      }
    } finally {
      if (parseRequest.current === controller) parseRequest.current = null
      if (!controller.signal.aborted && currentIdentity.current()) setStartingCvId('')
    }
  }

  const starting = selectedId !== '' && startingCvId === selectedId
  const canStart = selected?.parseStatus === 'NOT_PARSED' || selected?.parseStatus === 'FAILED'
  const feedback = parseFeedback?.cvId === selectedId ? parseFeedback.message : ''

  return (
    <section className="candidate-recommendations" aria-label={copy.ariaLabel}>
      <div className="candidate-recommendations__top-panel">
        <header className="candidate-recommendations__header">
          <div className="candidate-recommendations__title-group">
            <h2>{copy.title}</h2>
            <p className="candidate-recommendations__subtitle">{copy.subtitle}</p>
            <p className="candidate-recommendations__disclaimer">{copy.poolDisclaimer}</p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={loading || Boolean(startingCvId)}
            onClick={refreshCvs}
          >
            {copy.refreshCvs}
          </Button>
        </header>

        {loading && (
          <p role="status" className="candidate-recommendations__status-note">
            {copy.loadingCvs}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {!loading && !error && !cvs.length && (
          <p className="candidate-recommendations__empty-cvs">
            {copy.emptyCvsPrefix} <Link to="/profile/cvs">{copy.emptyCvsLink}</Link>{' '}
            {copy.emptyCvsSuffix}
          </p>
        )}

        {!loading && !error && cvs.length > 0 && (
          <div className="candidate-recommendations__toolbar">
            <label className="candidate-recommendations__selector">
              <span className="candidate-recommendations__selector-label">{copy.selectorLabel}</span>
              <select
                aria-label={copy.selectorLabel}
                value={selectedId}
                onChange={event => selectCv(event.target.value)}
              >
                <option value="">{copy.selectorPlaceholder}</option>
                {cvs.map((cv, index) => {
                  const baseTitle =
                    cv.title?.trim() || interpolate(copy.cvUntitled, { index: index + 1 })
                  const updatedLabel = cv.updatedAt
                    ? new Date(cv.updatedAt).toLocaleDateString(dateLocale)
                    : ''
                  const hasDuplicateTitle =
                    cvs.filter(item => (item.title?.trim() || '') === (cv.title?.trim() || '')).length > 1
                  const suffix = hasDuplicateTitle
                    ? ` (#${index + 1}${updatedLabel ? ` · ${updatedLabel}` : ''})`
                    : updatedLabel
                      ? ` (${updatedLabel})`
                      : ''
                  return (
                    <option key={cv.id} value={cv.id}>
                      {baseTitle}
                      {suffix} — {copy.parseStatuses[cv.parseStatus]}
                    </option>
                  )
                })}
              </select>
            </label>

            {selected && canStart && (
              <div className="candidate-recommendations__toolbar-action">
                <Button size="sm" disabled={Boolean(startingCvId)} onClick={() => void startCvParse()}>
                  {starting
                    ? copy.parseActions.starting
                    : selected.parseStatus === 'FAILED'
                      ? copy.parseActions.retry
                      : copy.parseActions.start}
                </Button>
              </div>
            )}

            {binding && readyCv && (
              <div className="candidate-recommendations__toolbar-action">
                <Button
                  size="sm"
                  onClick={() => setFetchTrigger(count => count + 1)}
                >
                  {fetchTrigger > 0 ? copy.results.ctaRefresh : copy.results.ctaInitial}
                </Button>
              </div>
            )}
          </div>
        )}

        {!loading && !error && selected && (
          <>
            {Boolean(parsingCvId) && (
              <p role="status" className="candidate-recommendations__status-note">
                {copy.parseActions.parsingStatus}
              </p>
            )}
            {selected.parseStatus === 'FAILED' && !starting && !feedback && (
              <p role="alert">{copy.parseActions.failedAlert}</p>
            )}
            {feedback && (
              <p
                role={parsingCvId ? 'status' : 'alert'}
                className={parsingCvId ? 'candidate-recommendations__status-note' : undefined}
              >
                {feedback}
              </p>
            )}
          </>
        )}
      </div>

      {binding && readyCv && (
        <RecommendationResults
          key={binding}
          cv={readyCv}
          fetchTrigger={fetchTrigger}
          appliedJobIds={appliedJobIds}
          isCurrent={() => currentIdentity.current() && liveBinding.current === binding}
        />
      )}
    </section>
  )
}

function getScoreTone(score: number): 'high' | 'medium' | 'low' {
  if (score >= 0.7) return 'high'
  if (score >= 0.5) return 'medium'
  return 'low'
}

function RecommendationResults({
  cv,
  fetchTrigger,
  appliedJobIds,
  isCurrent,
}: {
  cv: RecommendationCv
  fetchTrigger: number
  appliedJobIds: ReadonlySet<string>
  isCurrent: () => boolean
}) {
  const { locale } = useLocale()
  const { pages } = useTranslations()
  const copy = pages.candidateJobs.recommendations
  const dateLocale = localeDateMap[locale]

  const [data, setData] = useState<Recommendations | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [checkedAt, setCheckedAt] = useState('')
  const [activeFilter, setActiveFilter] = useState<QuickFilter>('all')
  const [currentPage, setCurrentPage] = useState(1)

  const resultsRef = useRef<HTMLDivElement | null>(null)
  const request = useRef<{ id: number; busy: boolean; controller: AbortController | null }>({
    id: 0,
    busy: false,
    controller: null,
  })
  const mounted = useRef(true)
  const current = useRef(isCurrent)
  current.current = isCurrent
  const errorsRef = useRef(copy.errors)
  errorsRef.current = copy.errors

  useEffect(() => {
    mounted.current = true
    const pending = request.current
    return () => {
      mounted.current = false
      pending.controller?.abort()
    }
  }, [])

  useEffect(() => {
    if (fetchTrigger <= 0) return
    if (!current.current() || request.current.busy) return

    const pending = request.current
    pending.controller?.abort()
    const controller = new AbortController()
    const run = ++pending.id
    pending.controller = controller
    pending.busy = true

    setLoading(true)
    setData(null)
    setError('')
    setCheckedAt('')
    setActiveFilter('all')
    setCurrentPage(1)

    const active = () =>
      mounted.current &&
      current.current() &&
      !controller.signal.aborted &&
      request.current.id === run

    candidateService
      .getJobRecommendations(cv.id, controller.signal)
      .then(response => {
        if (active()) {
          setData(response)
          setCheckedAt(new Date(response.sourceCheckedAt ?? Date.now()).toLocaleString(dateLocale))
        }
      })
      .catch(cause => {
        if (active()) {
          setError(readError(cause, errorsRef.current))
        }
      })
      .finally(() => {
        if (request.current.id === run) request.current.busy = false
        if (active()) setLoading(false)
      })
  }, [cv.id, dateLocale, fetchTrigger])

  const items = data?.items ?? []

  const filterCounts = useMemo(() => {
    let unapplied = 0
    let highMatch = 0
    let remoteOrHybrid = 0
    for (const item of items) {
      if (!appliedJobIds.has(item.job.id)) unapplied += 1
      if ('semanticScore' in item && item.semanticScore >= 0.6) highMatch += 1
      if (item.job.workingType === 'REMOTE' || item.job.workingType === 'HYBRID') remoteOrHybrid += 1
    }
    return {
      all: items.length,
      unapplied,
      highMatch,
      remoteOrHybrid,
    }
  }, [items, appliedJobIds])

  const filteredItems = useMemo(() => {
    return items.filter(item => {
      if (activeFilter === 'unapplied') return !appliedJobIds.has(item.job.id)
      if (activeFilter === 'highMatch') return 'semanticScore' in item && item.semanticScore >= 0.6
      if (activeFilter === 'remoteOrHybrid') {
        return item.job.workingType === 'REMOTE' || item.job.workingType === 'HYBRID'
      }
      return true
    })
  }, [items, activeFilter, appliedJobIds])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, safePage])

  function handleFilterChange(nextFilter: QuickFilter) {
    setActiveFilter(nextFilter)
    setCurrentPage(1)
  }

  function handlePageChange(nextPage: number) {
    setCurrentPage(nextPage)
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  if (fetchTrigger === 0 && !loading && !data && !error) return null

  const hasSemanticResults = data?.schemaVersion === 'candidate-job-recommendations-v2'

  return (
    <div ref={resultsRef} className="candidate-recommendations__results">
      {loading && (
        <p role="status" className="candidate-recommendations__status-note">
          {copy.results.matchingStatus}
        </p>
      )}
      {error && <p role="alert">{error}</p>}

      {data && (
        <>
          <div className="candidate-recommendations__meta-bar">
            <p role="status" className="candidate-recommendations__pool-summary">
              {hasSemanticResults
                ? interpolate(copy.results.indexedSummary, {
                    indexed: data.pool.indexed,
                    considered: data.pool.considered,
                    time: checkedAt,
                  })
                : interpolate(copy.results.consideredSummary, {
                    considered: data.pool.considered,
                    time: checkedAt,
                  })}
            </p>

            {items.length > 0 && (
              <div
                className="candidate-recommendations__filters"
                role="group"
                aria-label={copy.filters.ariaLabel}
              >
                {(
                  [
                    ['all', interpolate(copy.filters.all, { count: filterCounts.all })],
                    ['unapplied', interpolate(copy.filters.unapplied, { count: filterCounts.unapplied })],
                    ['highMatch', interpolate(copy.filters.highMatch, { count: filterCounts.highMatch })],
                    [
                      'remoteOrHybrid',
                      interpolate(copy.filters.remoteOrHybrid, { count: filterCounts.remoteOrHybrid }),
                    ],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={activeFilter === key}
                    className={`candidate-recommendations__filter-chip${
                      activeFilter === key ? ' is-active' : ''
                    }`}
                    onClick={() => handleFilterChange(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {data.status === 'INDEX_WARMING' && (
            <p className="candidate-recommendations__notice">{copy.results.warmingNotice}</p>
          )}
          {data.status === 'READY_PARTIAL' && (
            <p className="candidate-recommendations__notice">{copy.results.partialNotice}</p>
          )}
          {data.warnings?.includes('SHORTLIST_CHANGED_DURING_READ') && (
            <p className="candidate-recommendations__notice">{copy.results.shortlistChangedWarning}</p>
          )}
          {data.status === 'EMPTY' && data.reason && data.reason !== 'JD_INDEX_PENDING' && (
            <p className="candidate-recommendations__empty-state">
              {copy.emptyReasons[data.reason]} {copy.results.searchFallbackPrefix}{' '}
              <Link to="/search">{copy.results.searchFallbackLink}</Link>{' '}
              {copy.results.searchFallbackSuffix}
            </p>
          )}

          {items.length > 0 && filteredItems.length === 0 && (
            <div className="candidate-recommendations__filtered-empty">
              <p>{copy.filters.emptyFiltered}</p>
              <Button size="sm" variant="secondary" onClick={() => handleFilterChange('all')}>
                {copy.filters.resetFilter}
              </Button>
            </div>
          )}

          {paginatedItems.length > 0 && (
            <ol className="candidate-recommendations__grid">
              {paginatedItems.map(item => {
                const isApplied = appliedJobIds.has(item.job.id)
                const jobHref = createJobDetailHrefById(item.job.id)
                const companyName = item.job.companyName || copy.card.companyFallback
                const workingTypeLabel = item.job.workingType
                  ? copy.workingTypes[item.job.workingType] || item.job.workingType
                  : null
                const levelLabel = item.job.experienceLevel
                  ? copy.experienceLevels[item.job.experienceLevel] || item.job.experienceLevel
                  : null

                return (
                  <li key={item.job.id} className="candidate-recommendations__grid-item">
                    <article className="candidate-recommendations__home-card">
                      <div className="candidate-recommendations__home-card-top">
                        <div className="candidate-recommendations__logo-box" aria-hidden="true">
                          {getCompanyInitials(companyName)}
                        </div>

                        <div className="candidate-recommendations__home-card-main">
                          <div className="candidate-recommendations__title-row">
                            <h3 className="candidate-recommendations__job-title">
                              <Link to={jobHref}>{item.job.title}</Link>
                            </h3>
                            {workingTypeLabel && (
                              <span className="candidate-recommendations__workmode-pill">
                                {workingTypeLabel}
                              </span>
                            )}
                          </div>

                          <p className="candidate-recommendations__company">
                            <span>{companyName}</span>
                            <svg
                              className="candidate-recommendations__verified-icon"
                              viewBox="0 0 16 16"
                              fill="none"
                              aria-hidden="true"
                            >
                              <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.4" />
                              <path
                                d="M5.2 8.2L7.1 10L10.9 6.2"
                                stroke="currentColor"
                                strokeWidth="1.4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </p>
                        </div>
                      </div>

                      <div className="candidate-recommendations__home-card-bottom">
                        <div className="candidate-recommendations__meta-inline">
                          {levelLabel && (
                            <span className="candidate-recommendations__level-text">
                              {levelLabel}
                            </span>
                          )}
                          {levelLabel && item.job.location && (
                            <span className="candidate-recommendations__dot" aria-hidden="true">
                              •
                            </span>
                          )}
                          {item.job.location ? (
                            <span className="candidate-recommendations__location-text">
                              <svg
                                viewBox="0 0 16 16"
                                fill="none"
                                aria-hidden="true"
                                className="candidate-recommendations__pin-icon"
                              >
                                <path
                                  d="M8 14.2C8 14.2 12.5 10.2 12.5 6.5C12.5 4.01472 10.4853 2 8 2C5.51472 2 3.5 4.01472 3.5 6.5C3.5 10.2 8 14.2 8 14.2Z"
                                  stroke="currentColor"
                                  strokeWidth="1.3"
                                />
                                <circle
                                  cx="8"
                                  cy="6.5"
                                  r="1.6"
                                  stroke="currentColor"
                                  strokeWidth="1.3"
                                />
                              </svg>
                              {item.job.location}
                            </span>
                          ) : (
                            !levelLabel && (
                              <span className="candidate-recommendations__meta-fallback">
                                {copy.card.metaFallback}
                              </span>
                            )
                          )}
                        </div>

                        <div className="candidate-recommendations__card-right-meta">
                          {isApplied && (
                            <span className="candidate-recommendations__applied-badge">
                              {copy.card.appliedBadge}
                            </span>
                          )}

                          {'semanticScore' in item ? (
                            <span
                              className={`candidate-recommendations__score-badge candidate-recommendations__score-badge--${getScoreTone(item.semanticScore)}`}
                              title={interpolate(copy.card.semanticRawTooltip, {
                                score: item.semanticScore.toFixed(3),
                              })}
                            >
                              {interpolate(copy.card.matchPercentLabel, {
                                percent: Math.round(item.semanticScore * 100),
                              })}
                            </span>
                          ) : (
                            <span className="candidate-recommendations__score-badge candidate-recommendations__score-badge--medium">
                              {interpolate(copy.card.keywordScoreLabel, { score: item.keywordScore })}
                            </span>
                          )}

                          <Link
                            to={jobHref}
                            className="candidate-recommendations__detail-link"
                            aria-label={`${copy.card.viewJob}: ${item.job.title}`}
                          >
                            {copy.card.viewJob} →
                          </Link>
                        </div>
                      </div>
                    </article>
                  </li>
                )
              })}
            </ol>
          )}

          {totalPages > 1 && (
            <nav
              className="candidate-recommendations__pagination"
              aria-label={interpolate(copy.pagination.pageOf, {
                current: safePage,
                total: totalPages,
              })}
            >
              <Button
                size="sm"
                variant="secondary"
                disabled={safePage <= 1}
                onClick={() => handlePageChange(safePage - 1)}
              >
                {copy.pagination.prev}
              </Button>
              <span className="candidate-recommendations__page-indicator">
                {interpolate(copy.pagination.pageOf, {
                  current: safePage,
                  total: totalPages,
                })}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={safePage >= totalPages}
                onClick={() => handlePageChange(safePage + 1)}
              >
                {copy.pagination.next}
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}