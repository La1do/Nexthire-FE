import { useState } from 'react'
import { Search } from 'lucide-react'
import type { HrEvidence, HrReview } from '../../../../types/hr-review.types'
import type { Ai1Copy } from './ai1Copy'
import { selectEvidencePreview } from './evidenceDisplay'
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

type Props = {
  state: Ai1ViewState
  copy: Ai1Copy
  isMatching: boolean
  onRefresh: () => void
  onJumpToPdf?: (payload: JumpToPdfPayload | string) => void
  renderCopilot?: (review: HrReview, selectRequirementById: (requirementId: string) => void) => React.ReactNode
}

function emitJumpToPdf(
  handler: ((payload: JumpToPdfPayload | string) => void) | undefined,
  phrase: string,
  snippetText?: string,
  source?: string,
  sourceSection?: string,
) {
  if (!handler) return
  handler({ phrase, snippetText, source, sourceSection })
}

const generalCodes = new Set(['RETRIEVAL_IS_NOT_ENTAILMENT', 'PAIR_THRESHOLD_NOT_RETRIEVAL_CALIBRATED'])

function Warnings({ codes, copy }: { codes: string[]; copy: Ai1Copy }) {
  const specific = [...new Set(codes)].filter(code => !generalCodes.has(code))
  if (!specific.length) return null
  return (
    <div className="ai1-evidence__warnings">
      {specific.map(code => Object.hasOwn(copy.warningText, code)
        ? <p className="ai1-evidence__notice" key={code}>{copy.warningText[code as keyof Ai1Copy['warningText']]}</p>
        : <p className="ai1-evidence__notice" key={code}>{copy.unknownNotice}</p>)}
    </div>
  )
}

function sourceLabel(hit: HrEvidence, copy: Ai1Copy) {
  const id = hit.evidenceId
  if ((hit.source.toLowerCase() === 'project' || /^projects?\//.test(id)) && /\/technologies\/\d+$/.test(id)) return copy.sources.technology
  if (id === 'profile/summary') return copy.sources.summary
  if (id === 'profile/headline') return copy.sources.headline
  const section = hit.source.toLowerCase()
  if (Object.hasOwn(copy.sources, section)) return copy.sources[section as keyof Ai1Copy['sources']]
  const pathSection = id.split('/')[0]
  const sections: Record<string, keyof Ai1Copy['sources']> = {
    profile: 'profile', skill: 'skill', skills: 'skill',
    experience: 'experience', experiences: 'experience',
    project: 'project', projects: 'project',
    education: 'education', educations: 'education',
    certification: 'certification', certifications: 'certification',
  }
  return copy.sources[sections[pathSection] ?? 'unknown']
}

function isExactSkillMatch(hit: HrEvidence): boolean {
  return (hit.reasonCodes ?? []).includes('EXACT_KEYWORD_MATCH')
}

function hasLexicalPenalty(hit: HrEvidence): boolean {
  return (hit.reasonCodes ?? []).includes('LEXICAL_ABSENT_PENALTY')
}

function highlightSpan(fullText: string, span: string | null | undefined): React.ReactNode {
  if (!span?.trim() || !fullText.includes(span)) return fullText
  const idx = fullText.indexOf(span)
  return (
    <>
      {idx > 0 && fullText.slice(0, idx)}
      <mark className="ai1-evidence__span-highlight">{span}</mark>
      {idx + span.length < fullText.length && fullText.slice(idx + span.length)}
    </>
  )
}

function getRelevanceTier(score: number): 'high' | 'medium' | 'low' {
  if (score >= 80) return 'high'
  if (score >= 60) return 'medium'
  return 'low'
}

function getRelevanceLabel(score: number, copy: Ai1Copy): string {
  if (score >= 80) return copy.relevanceHigh
  if (score >= 60) return copy.relevanceMedium
  return copy.relevanceLow
}

function extractMatchingKeywords(passageText: string, reqText: string): string[] {
  if (!passageText || !reqText) return []
  const normPassage = passageText.toLowerCase()
  const rawTerms = reqText
    .replace(/[,;!?()]/g, ' ')
    .replace(/\.(?=\s|$)/g, ' ')
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w.length >= 2)

  const stopWords = new Set([
    'hiểu', 'biết', 'về', 'có', 'kinh', 'nghiệm', 'thành', 'thạo', 'nắm', 'vững',
    'kỹ', 'năng', 'sử', 'dụng', 'làm', 'việc', 'với', 'các', 'cho', 'và', 'hoặc',
    'trong', 'được', 'tốt', 'yêu', 'cầu', 'ưu', 'tiên', 'cần', 'tham', 'gia', 'phát', 'triển',
    'the', 'a', 'an', 'and', 'or', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
    'experience', 'knowledge', 'good', 'skills', 'understanding',
  ])

  const found: string[] = []
  const commonPhrases = ['gitlab ci', 'rest api', 'ci/cd', 'docker compose', 'next.js', 'node.js', 'react native']
  const reqLower = reqText.toLowerCase()
  for (const phrase of commonPhrases) {
    if (reqLower.includes(phrase) && normPassage.includes(phrase)) {
      found.push(phrase)
    }
  }

  for (const term of rawTerms) {
    const termLower = term.toLowerCase()
    if (stopWords.has(termLower)) continue
    const regex = new RegExp(`\\b${term.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i')
    if (regex.test(passageText)) {
      found.push(term)
    }
  }

  const seen = new Set<string>()
  const result: string[] = []
  for (const item of found) {
    const lower = item.toLowerCase()
    const coveredByExisting = [...seen].some(
      existing => existing !== lower && (existing.includes(`.${lower}`) || existing.includes(`${lower}.`) || existing.includes(` ${lower}`) || existing.includes(`${lower} `)),
    )
    if (!seen.has(lower) && !coveredByExisting) {
      seen.add(lower)
      const m = passageText.match(new RegExp(`\\b${item.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i'))
      result.push(m ? m[0] : item)
    }
  }
  return result
}

function hasEvidence(q: HrReview['requirements'][number], contextual = false): boolean {
  if (q.retrievalStatus !== 'CANDIDATE_EVIDENCE' || !q.evidence || q.evidence.length === 0) {
    return false
  }
  const visibleItems = q.evidence.filter(item => !hasLexicalPenalty(item))
  if (visibleItems.length === 0) {
    return false
  }
  if (contextual && q.text) {
    return selectEvidencePreview(visibleItems, q.text).index !== null
  }
  return true
}

export function getBestSearchPhrase(hit: HrEvidence): string {
  // A span is usable only when it is literally part of the returned passage.
  // Never substitute requirement words or a four-word prefix for the quote.
  return hit.relevantSpan?.trim() && hit.text.includes(hit.relevantSpan)
    ? hit.relevantSpan.trim()
    : hit.text.trim()
}

function Evidence({
  items,
  copy,
  requirementText,
  contextual,
  onJumpToPdf,
}: {
  items: HrEvidence[]
  copy: Ai1Copy
  requirementText?: string
  contextual: boolean
  onJumpToPdf?: (payload: JumpToPdfPayload | string) => void
}) {
  const [selected, setSelected] = useState<number | null>(null)
  if (!items || items.length === 0) {
    return <p className="ai1-evidence__no-evidence">{copy.noEvidence}</p>
  }

  // BE already filtered/penalised via gated scoring — show not-found card when
  // all items carry LEXICAL_ABSENT_PENALTY (i.e. keyword genuinely absent from CV).
  const visibleItems = items.filter(item => !hasLexicalPenalty(item))
  if (visibleItems.length === 0) {
    return (
      <div className="ai1-evidence__not-found">
        <div className="ai1-evidence__not-found-badge">
          <span>{copy.skillNotFound}</span>
        </div>
        <p className="ai1-evidence__not-found-desc">
          {copy.skillNotFoundDesc.replace('{skill}', requirementText || '')}
        </p>
      </div>
    )
  }

  const preview = contextual && requirementText
    ? selectEvidencePreview(visibleItems, requirementText)
    : { index: 0, needsContext: false }

  const groups: Array<Array<{ hit: HrEvidence; rank: number }>> = []
  items.forEach((hit, index) => {
    if (hasLexicalPenalty(hit)) return
    const existing = groups.find(group => group[0].hit.text === hit.text)
    if (existing) existing.push({ hit, rank: index + 1 })
    else groups.push([{ hit, rank: index + 1 }])
  })
  const preferred = preview.index === null ? null : visibleItems[preview.index]
  const preferredGroup = preferred === null ? null : groups.findIndex(group => group[0].hit.text === preferred.text)
  const active = selected ?? preferredGroup
  const group = groups[active ?? 0] ?? groups[0]
  const hit = group[0].hit
  const showSkillMatch = active !== null && isExactSkillMatch(hit)
  const tier = getRelevanceTier(hit.similarityScore)
  const relevanceText = getRelevanceLabel(hit.similarityScore, copy)
  const matchedKeywords = requirementText ? extractMatchingKeywords(hit.text, requirementText) : []
  const bestSearchPhrase = getBestSearchPhrase(hit)
  const quoteSource = sourceLabel(hit, copy)

  return (
    <div className="ai1-evidence__passages">
      {showSkillMatch && (
        <div className="ai1-evidence__skill-highlight" role="status">
          <span className="ai1-evidence__skill-highlight-text">{copy.foundInSkills}</span>
        </div>
      )}
      <h5>{copy.evidence}</h5>
      <p className="ai1-evidence__metadata">{copy.originNote}</p>
      {preview.needsContext && <p className="ai1-evidence__notice">{copy.contextNeeded}</p>}
      <div className="ai1-evidence__passage-nav" aria-label={copy.evidence}>
        {groups.map((grp, index) => (
          <button
            type="button"
            key={grp[0].rank}
            aria-pressed={active === index}
            onClick={() => setSelected(index)}
          >
            {copy.passage} {grp.map(item => item.rank).join(' / ')}
            {grp.some(item => item.hit.reasonCodes?.some(code => !generalCodes.has(code))) && (
              <span className="ai1-evidence__warning-badge"> · {copy.warnings}</span>
            )}
          </button>
        ))}
      </div>
      <div
        className="ai1-evidence__quote"
        key={group[0].rank}
        hidden={active === null}
      >
        <div className="ai1-evidence__quote-heading">
          <span className="ai1-evidence__source">
            {[...new Set(group.map(item => sourceLabel(item.hit, copy)))].join(' · ')}
          </span>
          <div className="ai1-evidence__quote-actions">
            {onJumpToPdf && (
              <button
                type="button"
                className="ai1-evidence__jump-pdf-btn"
                onClick={(e) => {
                  e.stopPropagation()
                  emitJumpToPdf(onJumpToPdf, bestSearchPhrase, hit.text, quoteSource, hit.source)
                }}
                title="Định vị và bôi vàng câu này trên file PDF gốc"
              >
                <Search size={12} />
                <span>{copy.jumpToPdf}</span>
              </button>
            )}
            <span className={`ai1-evidence__relevance-pill ai1-evidence__relevance-pill--${tier}`}>
              <span className="ai1-evidence__relevance-dot" />
              <span>{relevanceText} · <strong>{hit.similarityScore.toFixed(1)} / 100</strong></span>
            </span>
          </div>
        </div>
        {matchedKeywords.length > 0 && (
          <div className="ai1-evidence__matched-keywords">
            <span className="ai1-evidence__matched-label">{copy.matchedKeywordsLabel}:</span>
            {matchedKeywords.map(kw => (
              <span key={kw} className="ai1-evidence__keyword-badge">{kw}</span>
            ))}
          </div>
        )}
        {group.length > 1 && <p className="ai1-evidence__duplicate">{copy.duplicate} {group.length} {copy.positions}</p>}
        <Warnings codes={group.flatMap(item => item.hit.reasonCodes ?? [])} copy={copy} />
        {hit.text.length > 650 ? (
          <>
            <blockquote>{highlightSpan(hit.text.slice(0, 650), hit.relevantSpan)}…</blockquote>
            <details className="ai1-evidence__full">
              <summary>{copy.fullQuote}</summary>
              <blockquote>{highlightSpan(hit.text, hit.relevantSpan)}</blockquote>
            </details>
          </>
        ) : (
          <blockquote>{highlightSpan(hit.text, hit.relevantSpan)}</blockquote>
        )}
        <details className="ai1-evidence__sources" open>
          <summary>{copy.cvSources}</summary>
          <ul>
            {group.map(({ hit: h, rank }) => (
              <li key={`${rank}:${h.evidenceId}`}>
                {group.length > 1 && <strong>{sourceLabel(h, copy)}</strong>}
                <span>{copy.rank}: {rank}{group.length > 1 && <> · {copy.similarity}: {h.similarityScore.toFixed(1)} / 100</>}</span>
              </li>
            ))}
          </ul>
        </details>
        <details className="ai1-evidence__provenance">
          <summary>{copy.technical}</summary>
          {group.map(({ hit: h, rank }) => (
            <dl key={`${rank}:${h.evidenceId}`}>
              <dt>{copy.passage} {rank} · {sourceLabel(h, copy)}</dt>
              <dd>{copy.source}: {h.source}</dd>
              <dd>ID: {h.evidenceId}</dd>
              <dd>{copy.similarity}: {h.similarityScore} / 100</dd>
              <dd>{(h.reasonCodes ?? []).join(' · ')}</dd>
            </dl>
          ))}
        </details>
      </div>
    </div>
  )
}

function RetrievalState({ status, copy }: { status?: string | null; copy: Ai1Copy }) {
  const label = status && Object.hasOwn(copy.retrieval, status) ? copy.retrieval[status as keyof Ai1Copy['retrieval']] : copy.pending
  const isFound = status === 'CANDIDATE_EVIDENCE'
  const isMissing = status === 'INSUFFICIENT_SIGNAL' || status === 'NO_EVIDENCE'
  const className = `ai1-evidence__status ${isFound ? 'ai1-evidence__status--matched' : isMissing ? 'ai1-evidence__status--missing' : ''}`
  return <span className={className}>{label}</span>
}

function Requirement({
  requirement,
  copy,
  index,
  contextual,
  onJumpToPdf,
}: {
  requirement: HrReview['requirements'][number]
  copy: Ai1Copy
  index: number
  contextual: boolean
  onJumpToPdf?: (payload: JumpToPdfPayload | string) => void
}) {
  const part = requirement.components?.length === 1 ? requirement.components[0] : null
  const sameEvidence = (items: HrEvidence[]) => JSON.stringify(items) === JSON.stringify(requirement.evidence)
  const wholeDuplicate = Boolean(part && part.text === requirement.text
    && requirement.allOf?.length === 1 && requirement.allOf[0].length === 1 && requirement.allOf[0][0] === part.componentId
    && part.modelSuggestion === requirement.modelSuggestion && part.retrievalStatus === requirement.retrievalStatus
    && JSON.stringify(part.reasonCodes ?? []) === JSON.stringify(requirement.reasonCodes ?? [])
    && sameEvidence(part.evidence))

  return (
    <article className="ai1-evidence__requirement" aria-label={`${copy.selected} ${index + 1}`}>
      <div className="ai1-evidence__requirement-header">
        <p className="ai1-evidence__eyebrow">{copy.selected} · {index + 1}</p>
        <h4>{requirement.text}</h4>
        <div className="ai1-evidence__requirement-badges">
          <RetrievalState status={requirement.retrievalStatus} copy={copy} />
          {wholeDuplicate && part && part.importance !== "unknown" && (
            <span className="ai1-evidence__importance-badge">
              {copy.importance[part.importance as keyof Ai1Copy["importance"]] ?? copy.importance.unknown}
            </span>
          )}
        </div>
      </div>
      {requirement.modelSuggestion !== null && <p className="ai1-evidence__proposal">{copy.proposal}: {copy[requirement.modelSuggestion]}</p>}
      {requirement.jointContextRequired && <p className="ai1-evidence__notice">{copy.joint}</p>}
      <Warnings codes={requirement.reasonCodes ?? []} copy={copy} />
      <Evidence items={requirement.evidence} copy={copy} requirementText={requirement.text} contextual={contextual} onJumpToPdf={onJumpToPdf} />
      {wholeDuplicate && part && part.importance !== "unknown" && <p className="ai1-evidence__metadata">{copy.importance[part.importance as keyof Ai1Copy["importance"]] ?? copy.importance.unknown}</p>}
      <details className="ai1-evidence__provenance">
        <summary>{copy.technical}</summary>
        <p>{requirement.requirementId}</p>
        {wholeDuplicate && part && <p>{part.componentId} · {part.importance}</p>}
        <p>{(requirement.reasonCodes ?? []).join(' · ')}</p>
      </details>
      {wholeDuplicate ? null : requirement.componentAnalysis !== 'NOT_PERFORMED' && requirement.components?.length ? (
        <details className="ai1-evidence__components">
          <summary>{copy.components} ({requirement.components.length})</summary>
          {requirement.components.length > 1 && requirement.allOf?.length ? (
            <div className="ai1-evidence__logic">
              <p>{copy.rule} · {copy.allGroups}:</p>
              <ol>
                {requirement.allOf.map((group, groupIndex) => (
                  <li key={groupIndex}>
                    {copy.oneOf}:
                    <ul>
                      {group.map(id => (
                        <li key={id}>{requirement.components?.find(p => p.componentId === id)?.text ?? copy.unknown}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          {requirement.components.map(compPart => (
            <section className="ai1-evidence__component" key={compPart.componentId}>
              <h5>{compPart.text}</h5>
              <p className="ai1-evidence__metadata">{copy.importance[compPart.importance as keyof Ai1Copy['importance']] ?? copy.importance.unknown}</p>
              <RetrievalState status={compPart.retrievalStatus} copy={copy} />
              {compPart.modelSuggestion !== null && <p className="ai1-evidence__proposal">{copy.proposal}: {copy[compPart.modelSuggestion]}</p>}
              <Warnings codes={compPart.reasonCodes ?? []} copy={copy} />
              {sameEvidence(compPart.evidence) ? (
                compPart.evidence.length ? <p className="ai1-evidence__metadata">{copy.sharedEvidence}</p> : null
              ) : (
                <Evidence items={compPart.evidence} copy={copy} requirementText={compPart.text} contextual={contextual} onJumpToPdf={onJumpToPdf} />
              )}
              <details className="ai1-evidence__provenance">
                <summary>{copy.technical}</summary>
                <p>{compPart.importance} · {compPart.componentId}</p>
                <p>{(compPart.reasonCodes ?? []).join(' · ')}</p>
              </details>
            </section>
          ))}
        </details>
      ) : <p className="ai1-evidence__metadata">{copy.missingComponents}</p>}
    </article>
  )
}

function Review({
  review,
  copy,
  onJumpToPdf,
  renderCopilot,
}: {
  review: HrReview
  copy: Ai1Copy
  onJumpToPdf?: (payload: JumpToPdfPayload | string) => void
  renderCopilot?: (review: HrReview, selectRequirementById: (requirementId: string) => void) => React.ReactNode
}) {
  const [selected, setSelected] = useState(0)
  const [filterMode, setFilterMode] = useState<'all' | 'evidenced' | 'needsReview'>('all')
  const [requirementSearch, setRequirementSearch] = useState('')
  const requirement = review.requirements[selected] ?? review.requirements[0]
  const plans: Record<string, string> = {
    UNPREPARED: copy.unprepared,
    DRAFT: copy.draft,
    HR_CONFIRMED: copy.confirmed,
    STALE: copy.stale,
    UNAVAILABLE: copy.planUnavailable,
  }

  const contextual = review.assessmentSource === 'M1_RETRIEVAL'
  const withEvidenceList = review.requirements.map((q, index) => ({ q, index })).filter(item => hasEvidence(item.q, contextual))
  const needReviewList = review.requirements.map((q, index) => ({ q, index })).filter(item => !hasEvidence(item.q, contextual))
  const visibleRequirements =
    filterMode === 'evidenced'
      ? withEvidenceList
      : filterMode === 'needsReview'
        ? needReviewList
        : review.requirements.map((q, index) => ({ q, index }))

  function selectRequirementById(requirementId: string) {
    const idx = review.requirements.findIndex(item => item.requirementId === requirementId)
    if (idx >= 0) {
      setFilterMode('all')
      setSelected(idx)
    }
  }

  return (
    <>
      {renderCopilot ? renderCopilot(review, selectRequirementById) : null}
      <div className="ai1-evidence__overview">
        <div className="ai1-evidence__summary-pills">
          <button
            type="button"
            aria-pressed={filterMode === 'all'}
            onClick={() => setFilterMode('all')}
            className={`ai1-evidence__pill ai1-evidence__pill--total ai1-evidence__filter-pill${filterMode === 'all' ? ' ai1-evidence__filter-pill--active' : ''}`}
          >
            <span className="ai1-evidence__pill-badge">{review.requirements.length}</span>
            <span>{copy.criteriaReview}</span>
          </button>
          {withEvidenceList.length > 0 && (
            <button
              type="button"
              aria-pressed={filterMode === 'evidenced'}
              onClick={() => {
                setFilterMode(prev => prev === 'evidenced' ? 'all' : 'evidenced')
                if (withEvidenceList[0]) setSelected(withEvidenceList[0].index)
              }}
              className={`ai1-evidence__badge-indicator ai1-evidence__badge-indicator--green ai1-evidence__filter-pill${filterMode === 'evidenced' ? ' ai1-evidence__filter-pill--active' : ''}`}
            >
              <span className="ai1-evidence__badge-dot ai1-evidence__badge-dot--green" />
              <span>{withEvidenceList.length} {copy.hasEvidenceCount}</span>
            </button>
          )}
          {needReviewList.length > 0 && (
            <button
              type="button"
              aria-pressed={filterMode === 'needsReview'}
              onClick={() => {
                setFilterMode(prev => prev === 'needsReview' ? 'all' : 'needsReview')
                if (needReviewList[0]) setSelected(needReviewList[0].index)
              }}
              className={`ai1-evidence__badge-indicator ai1-evidence__badge-indicator--amber ai1-evidence__filter-pill${filterMode === 'needsReview' ? ' ai1-evidence__filter-pill--active' : ''}`}
            >
              <span className="ai1-evidence__badge-dot ai1-evidence__badge-dot--amber" />
              <span>{needReviewList.length} {copy.needReviewCount}</span>
            </button>
          )}
          {review.assessmentStatus === 'PENDING_REVIEW' && (
            <span className="ai1-evidence__badge-indicator ai1-evidence__badge-indicator--pending">
              {copy.pending}
            </span>
          )}
          {review.planStatus === 'UNAVAILABLE' && (
            <span className="ai1-evidence__badge-indicator ai1-evidence__badge-indicator--pending">
              {copy.planUnavailable}
            </span>
          )}
        </div>
      </div>
      <Warnings codes={review.retrievalWarnings ?? []} copy={copy} />
      {review.assessmentSource === 'VERIFIER_DIAGNOSTIC' && <p className="ai1-evidence__notice">{copy.diagnostic}</p>}
      {review.assessmentStatus === 'NOT_PERFORMED' ? (
        <p>{copy.notPerformed}</p>
      ) : review.assessmentStatus === 'UNAVAILABLE' ? (
        <p role="status">{copy.unavailable}</p>
      ) : !requirement ? (
        <p>{copy.noRequirements}</p>
      ) : (
        <>
          <details className="ai1-evidence__requirement-picker">
            <summary>{selected + 1}/{review.requirements.length} · {requirement.text}</summary>
            <label>{copy.navigation}<input type="search" aria-label={copy.navigation} value={requirementSearch} onChange={e => setRequirementSearch(e.target.value)} /></label>
            <div className="ai1-evidence__requirement-options">
              {review.requirements.map((q, i) => q.text.toLocaleLowerCase().includes(requirementSearch.toLocaleLowerCase()) && <button key={q.requirementId} type="button" aria-pressed={selected === i} onClick={e => { setSelected(i); e.currentTarget.closest('details')?.removeAttribute('open') }}><span>{i + 1}.</span> {q.text}</button>)}
            </div>
          </details>
          <div className="ai1-evidence__workspace">
            <nav className="ai1-evidence__navigation" aria-label={copy.navigation}>
              <div className="ai1-evidence__nav-header">
                <h4>{copy.navigation} <span>{review.requirements.length}</span></h4>
              </div>
              <div className="ai1-evidence__nav-group">
                <div className="ai1-evidence__nav-group-title">
                  <span className="ai1-evidence__nav-group-title--green">
                    <span className="ai1-evidence__nav-group-dot ai1-evidence__nav-group-dot--green" />
                    {copy.hasEvidenceGroup} ({withEvidenceList.length})
                  </span>
                  <span className="ai1-evidence__nav-group-title--amber" style={{ marginLeft: 'auto' }}>
                    <span className="ai1-evidence__nav-group-dot ai1-evidence__nav-group-dot--amber" />
                    {copy.needReviewGroup} ({needReviewList.length})
                  </span>
                </div>
                {visibleRequirements.map(({ q, index: i }) => {
                  const itemHasEvidence = hasEvidence(q, contextual)
                  return (
                    <button
                      type="button"
                      key={q.requirementId}
                      aria-current={selected === i ? 'true' : undefined}
                      onClick={() => setSelected(i)}
                      className={`ai1-evidence__nav-btn ${selected === i ? 'ai1-evidence__nav-btn--active' : ''}`}
                    >
                      <span className={`ai1-evidence__number ${itemHasEvidence ? 'ai1-evidence__number--green' : 'ai1-evidence__number--amber'}`}>
                        {i + 1}
                      </span>
                      <span className="ai1-evidence__nav-btn-text">{q.text}</span>
                    </button>
                  )
                })}
              </div>
            </nav>
            <Requirement
              key={requirement.requirementId}
              requirement={requirement}
              index={selected}
              contextual={review.assessmentSource === 'M1_RETRIEVAL'}
              copy={copy}
              onJumpToPdf={onJumpToPdf}
            />
          </div>
        </>
      )}
      <details className="ai1-evidence__provenance">
        <summary>{copy.technical}</summary>
        <p>{copy.historical}</p>
        <dl>
          <dt>{copy.model}</dt><dd>AI1 · {review.retrievalModelVersion ?? '—'}</dd>
          <dt>{copy.plan}</dt><dd>{plans[review.planStatus ?? ''] ?? copy.unknown}</dd>
          <dt>Result</dt><dd>{review.resultId}</dd>
          <dt>JD snapshot</dt><dd>{review.jobSnapshotSha256 ?? '—'}</dd>
          <dt>CV snapshot</dt><dd>{review.candidateSnapshotSha256 ?? '—'}</dd>
          <dt>Reason</dt><dd>{review.reason}</dd>
        </dl>
        <p>{(review.retrievalWarnings ?? []).join(' · ')}</p>
      </details>
    </>
  )
}

export function Ai1EvidenceView({ state, copy, isMatching, onRefresh, onJumpToPdf, renderCopilot }: Props) {
  return (
    <section className="recruiter-application-detail-card ai1-evidence" aria-label={copy.title} aria-busy={state.status === 'loading'}>
      <div className="ai1-evidence__header">
        <h3>{copy.title}</h3>
        <button type="button" onClick={onRefresh} disabled={state.status === 'loading'}>{copy.refresh}</button>
      </div>
      <p className="ai1-evidence__guidance">{copy.disclaimer}</p>
      <details className="ai1-evidence__help">
        <summary>{copy.how}</summary>
        <p>{copy.warningText.RETRIEVAL_IS_NOT_ENTAILMENT}</p>
        <p>{copy.warningText.PAIR_THRESHOLD_NOT_RETRIEVAL_CALIBRATED}</p>
      </details>
      {isMatching && <p role="status">{copy.busy}</p>}
      {state.status === 'loading' ? (
        <p role="status">{copy.loading}</p>
      ) : state.status === 'error' ? (
        <p role="alert">{copy[state.kind]}</p>
      ) : state.review === null ? (
        <p role="status">{copy.empty}</p>
      ) : (
        <Review
          key={`${state.review.applicationId}:${state.review.resultId}`}
          review={state.review}
          copy={copy}
          onJumpToPdf={onJumpToPdf}
          renderCopilot={renderCopilot}
        />
      )}
    </section>
  )
}
