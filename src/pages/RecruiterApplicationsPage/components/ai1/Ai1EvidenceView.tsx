import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  MinusCircle,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react'
import type {
  HrEvidence,
  HrReview,
} from '../../../../types/hr-review.types'

type HrRequirement = HrReview['requirements'][number]
type HrRequirementComponent = NonNullable<HrRequirement['components']>[number]
type HrReviewStatus = HrReview['assessmentStatus']
import type { Ai1Copy } from './ai1Copy'
import { isListedSkillMatch, selectEvidencePreview } from './evidenceDisplay'
import './ai1-evidence-panel.css'

export type Ai1ViewState =
  | { status: 'loading' }
  | { status: 'error'; kind: 'error' | 'forbidden' | 'invalid' }
  | { status: 'loaded'; review: HrReview | null }

export type JumpToPdfPayload = {
  phrase: string
  snippetText?: string
  source?: string
  sourceSection?: string
  pageNumber?: number | null
  occurrence?: number | null
}

type FilterKey = 'all' | 'matched' | 'warning' | 'missing'
type RequirementStatus = 'matched' | 'warning' | 'missing'

type RenderCopilot = (review: HrReview, selectRequirementById: (id: string) => void) => React.ReactNode

type Props = {
  renderCopilot?: RenderCopilot
  state: Ai1ViewState
  copy: Ai1Copy
  isMatching: boolean
  onRefresh: () => void
  onJumpToPdf?: (payload: JumpToPdfPayload) => void
}

const BENIGN_REASON_CODES = new Set(['EXACT_KEYWORD_MATCH', 'EXACT_TERM_MATCH', 'LEXICAL_ABSENT_PENALTY'])

// Model-wide retrieval notices stay visible in the detail, but do not block a requirement.
const INFORMATIONAL_REASON_CODES = new Set([
  'RETRIEVAL_IS_NOT_ENTAILMENT',
  'PAIR_THRESHOLD_NOT_RETRIEVAL_CALIBRATED',
])

function isBlockingReasonCode(code: string): boolean {
  return !BENIGN_REASON_CODES.has(code) && !INFORMATIONAL_REASON_CODES.has(code)
}

function sourceLabel(evidenceId: string, source: string, copy: Ai1Copy): string {
  const path = evidenceId.toLowerCase()
  const section = source.toLowerCase()
  if (path.startsWith('profile/summary') || section === 'summary') return copy.sources.summary
  if (path.startsWith('profile/headline') || section === 'headline') return copy.sources.headline
  if (path.startsWith('profile')) return copy.sources.profile
  if (path.startsWith('skills/') || section === 'skill') return copy.sources.skill
  if (path.startsWith('experiences/') || section === 'experience') return copy.sources.experience
  if (path.includes('/technologies/') || section === 'technology') return copy.sources.technology
  if (path.startsWith('projects/') || section === 'project') return copy.sources.project
  if (path.startsWith('educations/') || section === 'education') return copy.sources.education
  if (path.startsWith('certifications/') || section === 'certification') return copy.sources.certification
  return copy.sources.unknown
}

function isSkillRequirement(q: HrRequirement): boolean {
  return /^(?:v2\/)?skills\//.test(q.requirementId)
}

function hasLexicalPenalty(hit: HrEvidence): boolean {
  return hit.reasonCodes?.includes('LEXICAL_ABSENT_PENALTY') ?? false
}

function highlightSpan(text: string, span: string | null | undefined) {
  if (!span) return text
  const index = text.indexOf(span)
  if (index < 0) return text
  return (
    <>
      {text.slice(0, index)}
      <mark className="ai1-evidence__span-highlight">{span}</mark>
      {text.slice(index + span.length)}
    </>
  )
}

function extractMatchingKeywords(reqText: string, passages: HrEvidence[]): string[] {
  const stopWords = new Set([
    'with', 'and', 'for', 'the', 'from', 'that', 'this', 'have', 'has', 'are', 'was',
    'kinh', 'nghiem', 'lam', 'viec', 'voi', 'trong', 'cac', 'duoc', 'cua', 'cho', 'khi',
    'can', 'biet', 'hieu', 'su', 'dung', 'phat', 'trien', 'xay', 'yeu', 'cau',
    'nam', 'tu', 'den', 'hoac', 'va', 'nhu', 've', 'mot', 'nhung', 'nhieu', 'tot',
  ])
  const reqTokens = reqText
    .split(/[\s,;()/]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !stopWords.has(t.toLowerCase()))

  const matched = new Set<string>()
  const corpus = passages.map((p) => p.text.toLowerCase()).join(' ')
  for (const token of reqTokens) {
    const clean = token.replace(/^[^a-zA-Z0-9\u00C0-\u1EF9]+|[^a-zA-Z0-9\u00C0-\u1EF9+#.]+$/g, '')
    if (clean.length >= 2 && corpus.includes(clean.toLowerCase())) {
      matched.add(clean)
    }
  }
  return Array.from(matched).slice(0, 5)
}

function filterUsableEvidence(items: HrEvidence[]): HrEvidence[] {
  return items.filter((h) => !hasLexicalPenalty(h))
}

function getAllUsableEvidence(q: HrRequirement): HrEvidence[] {
  const top = filterUsableEvidence(q.evidence)
  if (top.length > 0) return top
  return filterUsableEvidence((q.components ?? []).flatMap((c) => c.evidence))
}

function classifyRequirement(q: HrRequirement): {
  status: RequirementStatus
  selectedEvidence?: HrEvidence
  needsContext: boolean
  hasNegation: boolean
} {
  const usableEvidence = getAllUsableEvidence(q)
  const directEvidence = filterUsableEvidence(q.evidence)
  const preview = selectEvidencePreview(directEvidence, q.text, isSkillRequirement(q))
  const activeHit = preview.index !== null ? directEvidence[preview.index] : usableEvidence[0]
  const reqWarnings = (q.reasonCodes ?? []).filter(isBlockingReasonCode)
  const hitWarnings = (activeHit?.reasonCodes ?? []).filter(isBlockingReasonCode)
  const hasNegation =
    reqWarnings.includes('EXPLICIT_NEGATION_CUE') ||
    reqWarnings.includes('TOOL_MENTION_WITH_NEGATION_REQUIRES_REVIEW') ||
    hitWarnings.includes('EXPLICIT_NEGATION_CUE') ||
    hitWarnings.includes('TOOL_MENTION_WITH_NEGATION_REQUIRES_REVIEW')

  if (
    usableEvidence.length === 0 ||
    q.retrievalStatus === 'NO_EVIDENCE'
  ) {
    return { status: 'missing', needsContext: false, hasNegation: false }
  }

  if (
    q.retrievalStatus === 'INSUFFICIENT_SIGNAL' ||
    q.retrievalStatus === 'REVIEW_REQUIRED' ||
    q.retrievalStatus === 'SCORER_UNAVAILABLE' ||
    preview.needsContext ||
    q.jointContextRequired ||
    reqWarnings.length > 0 ||
    hitWarnings.length > 0
  ) {
    return { status: 'warning', selectedEvidence: activeHit, needsContext: preview.needsContext, hasNegation }
  }

  return { status: 'matched', selectedEvidence: activeHit, needsContext: false, hasNegation: false }
}

function buildOneLineSummary(
  classification: ReturnType<typeof classifyRequirement>,
  q: HrRequirement,
  copy: Ai1Copy,
): string {
  if (classification.status === 'missing') {
    return copy.summaryMissing
  }
  if (classification.hasNegation) {
    return copy.summaryNegation
  }
  if (classification.needsContext) {
    return copy.summaryContextNeeded
  }
  const best = classification.selectedEvidence
  if (!best) return copy.summaryMissing
  if (isSkillRequirement(q) && isListedSkillMatch(best, q.text)) {
    return copy.summaryFoundInSkills
  }
  const compact = best.text.replace(/\s+/g, ' ').trim()
  return compact.length > 150 ? `${compact.slice(0, 147)}…` : compact
}

function getLeadingImportance(q: HrRequirement, copy: Ai1Copy): string | null {
  const importance = q.components?.[0]?.importance
  if (!importance) return null
  return copy.importance[importance as keyof typeof copy.importance] ?? copy.importance.unknown
}

export function getBestSearchPhrase(hit: HrEvidence): string {
  const span = hit.relevantSpan?.trim()
  if (span && span.length >= 2 && hit.text.includes(span)) {
    return span
  }
  return hit.text
}

function Warnings({ codes, copy }: { codes?: string[]; copy: Ai1Copy }) {
  const visibleCodes = (codes ?? []).filter((code) => !BENIGN_REASON_CODES.has(code))
  if (visibleCodes.length === 0) return null
  return (
    <ul className="ai1-evidence__warnings">
      {visibleCodes.map((code) => (
        <li key={code}>
          {copy.warningText[code as keyof typeof copy.warningText] ?? copy.unknownNotice}
        </li>
      ))}
    </ul>
  )
}

function Evidence({
  items,
  requirementText,
  listedSkill = false,
  emptyText,
  copy,
  onJumpToPdf,
}: {
  items: HrEvidence[]
  requirementText: string
  listedSkill?: boolean
  emptyText: string
  copy: Ai1Copy
  onJumpToPdf?: (payload: JumpToPdfPayload) => void
}) {
  const validItems = filterUsableEvidence(items)
  const preview = selectEvidencePreview(validItems, requirementText, listedSkill)
  const [manualIndex, setManualIndex] = useState<number | null>(null)
  useEffect(() => {
    setManualIndex(null)
  }, [items, requirementText])

  if (validItems.length === 0) return <p className="ai1-evidence__muted">{emptyText}</p>

  const activeIndex =
    manualIndex !== null && validItems[manualIndex]
      ? manualIndex
      : (preview.index ?? 0)
  const showQuote = !(preview.needsContext && manualIndex === null)

  const groups = new Map<string, { item: HrEvidence; rank: number }[]>()
  validItems.forEach((item, index) => {
    const entries = groups.get(item.text) ?? []
    entries.push({ item, rank: index + 1 })
    groups.set(item.text, entries)
  })

  const selected = validItems[activeIndex] ?? validItems[0]
  const sameText = groups.get(selected.text) ?? [{ item: selected, rank: activeIndex + 1 }]
  const sources = [...new Set(sameText.map((entry) => sourceLabel(entry.item.evidenceId, entry.item.source, copy)))]
  const exactSkill = listedSkill && isListedSkillMatch(selected, requirementText)
  const matchedKeywords = extractMatchingKeywords(requirementText, validItems)
  const truncated = selected.text.length > 480

  return (
    <div className="ai1-evidence__passages">
      {preview.needsContext && manualIndex === null ? (
        <p className="ai1-evidence__notice ai1-evidence__notice--warning">{copy.contextNeeded}</p>
      ) : null}

      <div className="ai1-evidence__passage-toolbar">
        {validItems.length > 1 || preview.needsContext ? (
          <div className="ai1-evidence__passage-nav" role="group" aria-label={copy.evidence}>
            {validItems.map((hit, index) => (
              <button
                key={`${hit.evidenceId}:${index}`}
                type="button"
                className={index === activeIndex && showQuote ? 'is-active' : undefined}
                aria-pressed={index === activeIndex && showQuote}
                onClick={() => setManualIndex(index)}
              >
                {copy.passage} {index + 1}
              </button>
            ))}
          </div>
        ) : <span />}

        {onJumpToPdf ? (
          <button
            type="button"
            className="ai1-evidence__jump-pdf-btn"
            onClick={() =>
              onJumpToPdf({
                phrase: getBestSearchPhrase(selected),
                snippetText: selected.text,
                source: sources.join(' · '),
                sourceSection: selected.source,
              })
            }
          >
            <Search size={14} aria-hidden="true" />
            <span>{copy.jumpToPdf}</span>
          </button>
        ) : null}
      </div>

      <div className="ai1-evidence__quote" hidden={!showQuote}>
        <div className="ai1-evidence__meta">
          <span className="ai1-evidence__source">{sources.join(' · ')}</span>
          {exactSkill ? (
            <span className="ai1-evidence__badge ai1-evidence__badge--matched">
              {copy.foundInSkills}
            </span>
          ) : null}
        </div>

        {matchedKeywords.length > 0 ? (
          <div className="ai1-evidence__keywords">
            <span className="ai1-evidence__keywords-label">{copy.matchedKeywordsLabel}:</span>
            {matchedKeywords.map((kw) => (
              <span key={kw} className="ai1-evidence__keyword-tag">{kw}</span>
            ))}
          </div>
        ) : null}

        {sameText.length > 1 ? (
          <p className="ai1-evidence__muted">
            {copy.duplicate} {sameText.length} {copy.positions}
          </p>
        ) : null}

        <blockquote>
          {highlightSpan(
            truncated ? `${selected.text.slice(0, 480)}…` : selected.text,
            truncated ? null : selected.relevantSpan,
          )}
        </blockquote>

        {truncated ? (
          <details className="ai1-evidence__full">
            <summary>{copy.fullQuote}</summary>
            <blockquote>{highlightSpan(selected.text, selected.relevantSpan)}</blockquote>
          </details>
        ) : null}

        <Warnings
          codes={[...new Set(sameText.flatMap((entry) => entry.item.reasonCodes ?? []))]}
          copy={copy}
        />

        {sameText.length > 0 ? (
          <details className="ai1-evidence__sources" open={sameText.length > 1}>
            <summary>{copy.cvSources}</summary>
            <ul>
              {sameText.map(({ item, rank }) => (
                <li key={`${item.evidenceId}:${rank}`}>
                  <span>{sourceLabel(item.evidenceId, item.source, copy)}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </div>
  )
}

function RetrievalState({ status, copy }: { status?: string | null; copy: Ai1Copy }) {
  if (!status || status === 'CANDIDATE_EVIDENCE') return null
  return (
    <p className="ai1-evidence__muted">
      {copy.retrieval[status as keyof typeof copy.retrieval] ?? copy.unknown}
    </p>
  )
}

function RequirementDetail({
  q,
  copy,
  onJumpToPdf,
}: {
  q: HrRequirement
  copy: Ai1Copy
  onJumpToPdf?: (payload: JumpToPdfPayload) => void
}) {
  const byId = new Map<string, HrRequirementComponent>(
    (q.components ?? []).map((c) => [c.componentId, c]),
  )
  const parentQuotes = new Set(filterUsableEvidence(q.evidence).map((h) => h.text))
  const sameQuotes = (items: HrEvidence[]) => {
    const valid = filterUsableEvidence(items)
    return valid.length > 0 && valid.length === parentQuotes.size && valid.every((h) => parentQuotes.has(h.text))
  }
  const sameCodes = (a?: string[], b?: string[]) =>
    JSON.stringify([...new Set(a ?? [])].sort()) === JSON.stringify([...new Set(b ?? [])].sort())
  const singleComponent = q.components?.length === 1 && (!q.allOf || q.allOf.length <= 1) ? q.components[0] : null
  const hideSingle =
    singleComponent !== null &&
    singleComponent.text.trim() === q.text.trim() &&
    (filterUsableEvidence(singleComponent.evidence).length === 0 || sameQuotes(singleComponent.evidence)) &&
    sameCodes(singleComponent.reasonCodes, q.reasonCodes)

  return (
    <div className="ai1-evidence__detail-body">
      <RetrievalState status={q.retrievalStatus} copy={copy} />
      {q.jointContextRequired ? <p className="ai1-evidence__notice">{copy.joint}</p> : null}
      <Warnings codes={q.reasonCodes} copy={copy} />
      <Evidence
        items={q.evidence}
        requirementText={q.text}
        listedSkill={isSkillRequirement(q)}
        emptyText={copy.noEvidence}
        copy={copy}
        onJumpToPdf={onJumpToPdf}
      />
      {q.components && q.components.length > 0 && !hideSingle ? (
        <details className="ai1-evidence__components">
          <summary>{copy.components} ({q.components.length})</summary>
          <p className="ai1-evidence__logic">
            <strong>{copy.rule}:</strong> {copy.allGroups}.
          </p>
          {(q.allOf ?? q.components.map((c) => [c.componentId])).map((group, index) => (
            <div key={index} className="ai1-evidence__group">
              {group.length > 1 ? <p className="ai1-evidence__or">{copy.oneOf}:</p> : null}
              {group.map((id) => {
                const c = byId.get(id)
                if (!c) return null
                const shared = sameQuotes(c.evidence)
                return (
                  <div key={c.componentId} className="ai1-evidence__component">
                    <div className="ai1-evidence__component-header">
                      <strong>{c.text}</strong>
                      <span className="ai1-evidence__tag">
                        {copy.importance[c.importance as keyof typeof copy.importance] ?? copy.importance.unknown}
                      </span>
                    </div>
                    <RetrievalState status={c.retrievalStatus} copy={copy} />
                    <Warnings codes={c.reasonCodes} copy={copy} />
                    {shared ? (
                      <p className="ai1-evidence__muted">{copy.sharedEvidence}</p>
                    ) : (
                      <Evidence
                        items={c.evidence}
                        requirementText={c.text}
                        emptyText={copy.noEvidence}
                        copy={copy}
                        onJumpToPdf={onJumpToPdf}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </details>
      ) : null}
    </div>
  )
}

function RequirementCard({
  q,
  classification,
  isExpanded,
  onToggle,
  copy,
  onJumpToPdf,
}: {
  q: HrRequirement
  classification: ReturnType<typeof classifyRequirement>
  isExpanded: boolean
  onToggle: () => void
  copy: Ai1Copy
  onJumpToPdf?: (payload: JumpToPdfPayload) => void
}) {
  const importance = getLeadingImportance(q, copy)
  const leadHit = classification.selectedEvidence
  const leadSource = leadHit ? sourceLabel(leadHit.evidenceId, leadHit.source, copy) : null
  const isSkillHit = Boolean(leadHit && isSkillRequirement(q) && isListedSkillMatch(leadHit, q.text))
  const summaryText = buildOneLineSummary(classification, q, copy)

  const StatusIcon =
    classification.status === 'matched'
      ? CheckCircle2
      : classification.status === 'warning'
        ? AlertTriangle
        : MinusCircle

  return (
    <article data-requirement-id={q.requirementId} className={`ai1-evidence__card ai1-evidence__card--${classification.status}${isExpanded ? ' is-expanded' : ''}`}>
      <button
        type="button"
        className="ai1-evidence__card-trigger"
        aria-expanded={isExpanded}
        onClick={onToggle}
      >
        <span className={`ai1-evidence__card-icon is-${classification.status}`} aria-hidden="true">
          <StatusIcon size={18} />
        </span>

        <span className="ai1-evidence__card-main">
          <span className="ai1-evidence__card-title">{q.text}</span>
          <span className="ai1-evidence__card-badges">
            {importance ? (
              <span className="ai1-evidence__tag ai1-evidence__tag--importance">{importance}</span>
            ) : null}
            {leadSource ? (
              <span className="ai1-evidence__tag">{leadSource}</span>
            ) : null}
            {isSkillHit ? (
              <span className="ai1-evidence__tag ai1-evidence__tag--skill">
                <Sparkles size={11} aria-hidden="true" />
                {copy.foundInSkills}
              </span>
            ) : null}
          </span>
          <span className="ai1-evidence__card-summary">{summaryText}</span>
        </span>

        <span className="ai1-evidence__card-chevron" aria-hidden="true">
          <span className="ai1-evidence__card-action-label">
            {isExpanded ? copy.hideDetails : copy.showDetails}
          </span>
          <ChevronDown size={16} className={isExpanded ? 'is-rotated' : undefined} />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isExpanded ? (
          <motion.div
            key="detail"
            className="ai1-evidence__card-drawer"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="ai1-evidence__card-drawer-inner">
              <RequirementDetail q={q} copy={copy} onJumpToPdf={onJumpToPdf} />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </article>
  )
}

const STATUS_KEYS: Record<Exclude<HrReviewStatus, 'PENDING_REVIEW'>, 'unavailable' | 'notPerformed'> = {
  UNAVAILABLE: 'unavailable',
  NOT_PERFORMED: 'notPerformed',
}

function Review({
  renderCopilot,
  review,
  copy,
  onJumpToPdf,
}: {
  review: HrReview
  copy: Ai1Copy
  onJumpToPdf?: (payload: JumpToPdfPayload) => void
  renderCopilot?: RenderCopilot
}) {
  const workspaceRef = useRef<HTMLDivElement>(null)
  const requestScroll = useRef<string | null>(null)
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all')

  const classified = useMemo(
    () =>
      review.requirements.map((q) => ({
        requirement: q,
        classification: classifyRequirement(q),
      })),
    [review.requirements],
  )

  const counts = useMemo(() => {
    let matched = 0
    let warning = 0
    let missing = 0
    for (const item of classified) {
      if (item.classification.status === 'matched') matched++
      else if (item.classification.status === 'warning') warning++
      else missing++
    }
    return { all: classified.length, matched, warning, missing }
  }, [classified])

  const filtered = useMemo(() => {
    if (activeFilter === 'all') return classified
    return classified.filter((item) => item.classification.status === activeFilter)
  }, [classified, activeFilter])

  const needReviewItems = useMemo(
    () => filtered.filter((item) => item.classification.status !== 'matched'),
    [filtered],
  )
  const matchedItems = useMemo(
    () => filtered.filter((item) => item.classification.status === 'matched'),
    [filtered],
  )

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    if (classified.length <= 2) {
      return Object.fromEntries(classified.map((c) => [c.requirement.requirementId, true]))
    }
    const first = needReviewItems[0] ?? matchedItems[0]
    return first ? { [first.requirement.requirementId]: true } : {}
  })

  useEffect(() => {
    setActiveFilter('all')
    if (classified.length <= 2) {
      setExpandedIds(Object.fromEntries(classified.map((c) => [c.requirement.requirementId, true])))
    } else {
      const first = classified.find((c) => c.classification.status !== 'matched') ?? classified[0]
      setExpandedIds(first ? { [first.requirement.requirementId]: true } : {})
    }
  }, [classified])

  useEffect(() => {
    if (!requestScroll.current) return
    const cards = workspaceRef.current?.querySelectorAll<HTMLElement>('[data-requirement-id]')
    const target = cards && Array.from(cards).find((card) => card.dataset.requirementId === requestScroll.current)
    target?.scrollIntoView({ block: 'nearest' })
    requestScroll.current = null
  }, [activeFilter, expandedIds])

  function selectRequirementById(id: string) {
    if (!review.requirements.some((requirement) => requirement.requirementId === id)) return
    requestScroll.current = id
    setActiveFilter('all')
    setExpandedIds((previous) => ({ ...previous, [id]: true }))
  }

  if (review.assessmentStatus && review.assessmentStatus !== 'PENDING_REVIEW') {
    const key = STATUS_KEYS[review.assessmentStatus as Exclude<HrReviewStatus, 'PENDING_REVIEW'>]
    if (key) {
      return <p className="ai1-evidence__notice">{copy[key]}</p>
    }
  }

  const toggleCard = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const filterTabs: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: 'all', label: copy.filterAll, count: counts.all },
    { key: 'matched', label: copy.filterMatched, count: counts.matched },
    { key: 'warning', label: copy.filterWarning, count: counts.warning },
    { key: 'missing', label: copy.filterMissing, count: counts.missing },
  ]

  return (
    <Fragment>
      {renderCopilot?.(review, selectRequirementById)}
      {review.planStatus === 'UNAVAILABLE' ? (
        <p className="ai1-evidence__notice">{copy.planUnavailable}</p>
      ) : null}

      <Warnings codes={review.retrievalWarnings} copy={copy} />

      {classified.length === 0 ? (
        <p className="ai1-evidence__muted">{copy.noRequirements}</p>
      ) : (
        <div ref={workspaceRef} className="ai1-evidence__workspace">
          <div className="ai1-evidence__filter-bar" role="tablist" aria-label={copy.navigation}>
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeFilter === tab.key}
                className={`ai1-evidence__filter-pill is-${tab.key}${activeFilter === tab.key ? ' is-active' : ''}`}
                onClick={() => setActiveFilter(tab.key)}
              >
                <span>{tab.label}</span>
                <span className="ai1-evidence__filter-count">{tab.count}</span>
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <p className="ai1-evidence__empty-filter">{copy.emptyFilterResult}</p>
          ) : (
            <div className="ai1-evidence__groups">
              {needReviewItems.length > 0 ? (
                <section className="ai1-evidence__section">
                  <header className="ai1-evidence__section-head is-warning">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <h4>{copy.needReviewGroup}</h4>
                    <span className="ai1-evidence__section-count">{needReviewItems.length}</span>
                  </header>
                  <div className="ai1-evidence__cards">
                    {needReviewItems.map(({ requirement, classification }) => (
                      <RequirementCard
                        key={requirement.requirementId}
                        q={requirement}
                        classification={classification}
                        isExpanded={Boolean(expandedIds[requirement.requirementId])}
                        onToggle={() => toggleCard(requirement.requirementId)}
                        copy={copy}
                        onJumpToPdf={onJumpToPdf}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {matchedItems.length > 0 ? (
                <section className="ai1-evidence__section">
                  <header className="ai1-evidence__section-head is-matched">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <h4>{copy.hasEvidenceGroup}</h4>
                    <span className="ai1-evidence__section-count">{matchedItems.length}</span>
                  </header>
                  <div className="ai1-evidence__cards">
                    {matchedItems.map(({ requirement, classification }) => (
                      <RequirementCard
                        key={requirement.requirementId}
                        q={requirement}
                        classification={classification}
                        isExpanded={Boolean(expandedIds[requirement.requirementId])}
                        onToggle={() => toggleCard(requirement.requirementId)}
                        copy={copy}
                        onJumpToPdf={onJumpToPdf}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </div>
      )}
    </Fragment>
  )
}

export function Ai1EvidenceView({
  renderCopilot,
  state,
  copy,
  isMatching,
  onRefresh,
  onJumpToPdf,
}: Props) {
  return (
    <MotionConfig reducedMotion="user">
      <section className="ai1-evidence" aria-busy={state.status === 'loading'}>
        <header className="ai1-evidence__header">
          <div className="ai1-evidence__title-wrap">
            <h3>{copy.title}</h3>
            {state.status === 'loaded' && state.review && state.review.assessmentStatus === 'PENDING_REVIEW' ? (
              <span className="ai1-evidence__status-pill">
                {copy.pending}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            className="ai1-evidence__refresh-btn"
            onClick={onRefresh}
            disabled={state.status === 'loading'}
          >
            <RefreshCw size={14} className={state.status === 'loading' ? 'is-spinning' : undefined} aria-hidden="true" />
            <span>{copy.refresh}</span>
          </button>
        </header>

        {isMatching ? (
          <p className="ai1-evidence__notice ai1-evidence__notice--busy">{copy.busy}</p>
        ) : null}

        {state.status === 'loading' ? (
          <p className="ai1-evidence__muted">{copy.loading}</p>
        ) : null}
        {state.status === 'error' ? (
          <p className="ai1-evidence__error">{copy[state.kind]}</p>
        ) : null}
        {state.status === 'loaded' && !state.review ? (
          <p className="ai1-evidence__muted">{copy.empty}</p>
        ) : null}
        {state.status === 'loaded' && state.review ? (
          <Review review={state.review} copy={copy} onJumpToPdf={onJumpToPdf} renderCopilot={renderCopilot} />
        ) : null}
      </section>
    </MotionConfig>
  )
}
