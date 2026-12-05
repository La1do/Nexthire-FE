import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import type { PlanImportance, SourceSelection } from '../../../../types/requirement-plan.types'
import { planCopy, type PlanCopy } from './planCopy'
import { PlanTooltip } from './PlanTooltip'

type BudgetIssue = {
  source_id: string
  component_id: string
  tokens: number
  code: string
}

type SourceQueryEditorProps = {
  rows: SourceSelection[]
  readOnly: boolean
  onChange: (rows: SourceSelection[]) => void
  copy?: PlanCopy
  vi?: boolean
  budgetIssues?: BudgetIssue[]
  resetKey?: string | number
}

const IMPORTANCE_OPTIONS: ReadonlyArray<PlanImportance> = ['unknown', 'core', 'preferred', 'supplementary']

export function SourceQueryEditor({
  rows,
  readOnly,
  onChange,
  copy,
  vi,
  budgetIssues = [],
  resetKey,
}: SourceQueryEditorProps) {
  const activeCopy = copy ?? (vi === false ? planCopy.en : planCopy.vi)
  const se = activeCopy.sourceEditor
  const shouldReduceMotion = useReducedMotion()
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => {
    const initial = new Set<string>()
    for (const issue of budgetIssues) {
      initial.add(issue.source_id)
    }
    return initial
  })

  useEffect(() => {
    setExpandedIds(new Set())
  }, [resetKey])

  useEffect(() => {
    if (!budgetIssues.length) return
    setExpandedIds((current) => {
      const next = new Set(current)
      let changed = false
      for (const issue of budgetIssues) {
        if (!next.has(issue.source_id)) {
          next.add(issue.source_id)
          changed = true
        }
      }
      return changed ? next : current
    })
  }, [budgetIssues])

  const updateRow = (index: number, next: SourceSelection) => {
    onChange(rows.map((item, idx) => (idx === index ? next : item)))
  }

  const toggleExpand = (sourceId: string) => {
    setExpandedIds((current) => {
      const next = new Set(current)
      if (next.has(sourceId)) next.delete(sourceId)
      else next.add(sourceId)
      return next
    })
  }

  const expandRow = (sourceId: string) => {
    setExpandedIds((current) => {
      if (current.has(sourceId)) return current
      const next = new Set(current)
      next.add(sourceId)
      return next
    })
  }

  return (
    <div className="jd-plan__sources">
      <p className="jd-plan__sources-intro">{se.intro}</p>

      <div className="jd-source-list">
        {rows.map((source, index) => {
          const rowIssues = budgetIssues.filter((issue) => issue.source_id === source.source_id)
          const isOpen = expandedIds.has(source.source_id) || rowIssues.length > 0
          const singleComponent = source.components.length === 1 ? source.components[0] : null
          const quoteCount = source.components.length
          const hasMixedPriorities =
            source.components.length > 1 &&
            new Set(source.components.map((c) => c.importance)).size > 1

          return (
            <article
              className={`jd-source-card ${source.selected ? 'is-enabled' : 'is-muted'} ${rowIssues.length ? 'has-issue' : ''}`}
              data-field={source.source_field}
              key={source.source_id}
            >
              <div className="jd-source-card__row">
                <div className="jd-source-card__main">
                  <div className="jd-source-card__badges">
                    <span className="jd-source-badge" data-field={source.source_field}>
                      {se.fields[source.source_field]}
                    </span>
                    <span className="jd-source-role" data-role={source.suggested_role}>
                      {se.roles[source.suggested_role]}
                    </span>
                    {rowIssues.length > 0 ? (
                      <span className="jd-source-issue-pill">
                        {rowIssues[0].tokens}/256 tokens
                      </span>
                    ) : null}
                  </div>
                  <p className="jd-source-card__text" title={source.original_text}>
                    {source.original_text}
                  </p>
                </div>

                <div className="jd-source-card__controls">
                  <div className="jd-source-control-group jd-source-control-group--toggle">
                    <label className="jd-source-toggle">
                      <input
                        checked={source.selected}
                        disabled={readOnly}
                        onChange={(event) => {
                          const checked = event.target.checked
                          updateRow(index, {
                            ...source,
                            selected: checked,
                            components: checked
                              ? [
                                {
                                  id: 'whole',
                                  query: source.original_text,
                                  source_quote: source.original_text,
                                  importance: 'unknown',
                                },
                              ]
                              : [],
                          })
                          if (checked) {
                            expandRow(source.source_id)
                          }
                        }}
                        type="checkbox"
                      />
                      <span>{se.evidenceToggle}</span>
                    </label>
                    <PlanTooltip label={se.evidenceToggle} text={se.evidenceHelp} />
                  </div>

                  <div className="jd-source-control-group jd-source-control-group--priority">
                    {singleComponent ? (
                      <select
                        aria-label={`${activeCopy.importanceLabel} · ${source.original_text.slice(0, 40)}`}
                        className="jd-source-priority-select"
                        disabled={readOnly}
                        onChange={(event) =>
                          updateRow(index, {
                            ...source,
                            components: [
                              {
                                ...singleComponent,
                                importance: event.target.value as PlanImportance,
                              },
                            ],
                          })
                        }
                        value={singleComponent.importance}
                      >
                        {IMPORTANCE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {se.importance[opt]}
                          </option>
                        ))}
                      </select>
                    ) : source.selected ? (
                      <span className="jd-source-priority-pill">
                        {hasMixedPriorities
                          ? se.multiPriorityLabel
                          : se.importance[source.components[0]?.importance ?? 'unknown']}
                      </span>
                    ) : (
                      <span aria-hidden="true" className="jd-source-priority-empty">
                        —
                      </span>
                    )}
                  </div>

                  <button
                    aria-expanded={isOpen}
                    className={`jd-source-card__expand ${isOpen ? 'is-open' : ''}`}
                    onClick={() => toggleExpand(source.source_id)}
                    type="button"
                  >
                    <span>
                      {se.quotesToggle} ({quoteCount})
                    </span>
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      aria-hidden="true"
                      className="jd-plan-chevron"
                      transition={{
                        duration: shouldReduceMotion ? 0 : 0.2,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    >
                      <ChevronDown size={15} />
                    </motion.span>
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {isOpen ? (
                  <motion.div
                    animate={{ height: 'auto', opacity: 1 }}
                    className="jd-source-drawer-motion"
                    exit={{ height: 0, opacity: 0 }}
                    initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
                    transition={{
                      duration: shouldReduceMotion ? 0 : 0.22,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <div className="jd-source-drawer">
                      <div className="jd-source-drawer__origin">
                        <span className="jd-source-drawer__origin-label">
                          {se.originalSourceLabel}
                        </span>
                        <blockquote>{source.original_text}</blockquote>
                      </div>

                      {source.components.length ? (
                        <div className="jd-source-drawer__quotes">
                          {source.components.map((component, compIdx) => {
                            const compIssue = rowIssues.find(
                              (issue) => issue.component_id === component.id,
                            )

                            return (
                              <div
                                className={`jd-source-quote-item ${compIssue ? 'has-issue' : ''}`}
                                key={component.id}
                              >
                                <div className="jd-source-quote-item__head">
                                  <div className="jd-source-quote-item__label">
                                    <span>
                                      {se.quoteLabel}
                                      {source.components.length > 1 ? ` #${compIdx + 1}` : ''}
                                    </span>
                                    <PlanTooltip label={se.quoteLabel} text={se.quoteHelp} />
                                    {compIssue ? (
                                      <span className="jd-source-issue-pill">
                                        {compIssue.tokens}/256 tokens
                                      </span>
                                    ) : null}
                                  </div>

                                  <div className="jd-source-quote-item__actions">
                                    <select
                                      aria-label={`${activeCopy.importanceLabel} ${compIdx + 1}`}
                                      disabled={readOnly}
                                      onChange={(event) =>
                                        updateRow(index, {
                                          ...source,
                                          components: source.components.map((item, k) =>
                                            k === compIdx
                                              ? {
                                                ...item,
                                                importance: event.target.value as PlanImportance,
                                              }
                                              : item,
                                          ),
                                        })
                                      }
                                      value={component.importance}
                                    >
                                      {IMPORTANCE_OPTIONS.map((opt) => (
                                        <option key={opt} value={opt}>
                                          {se.importance[opt]}
                                        </option>
                                      ))}
                                    </select>

                                    <button
                                      className="jd-source-quote-remove"
                                      disabled={readOnly}
                                      onClick={() => {
                                        const nextComponents = source.components.filter(
                                          (_, k) => k !== compIdx,
                                        )
                                        updateRow(index, {
                                          ...source,
                                          selected: nextComponents.length > 0,
                                          components: nextComponents,
                                        })
                                      }}
                                      type="button"
                                    >
                                      <Trash2 aria-hidden="true" size={14} />
                                      <span>{se.removeQuote}</span>
                                    </button>
                                  </div>
                                </div>

                                <textarea
                                  aria-label={se.quoteLabel}
                                  disabled={readOnly}
                                  onChange={(event) =>
                                    updateRow(index, {
                                      ...source,
                                      components: source.components.map((item, k) =>
                                        k === compIdx
                                          ? {
                                            ...item,
                                            query: event.target.value,
                                            source_quote: event.target.value,
                                          }
                                          : item,
                                      ),
                                    })
                                  }
                                  rows={2}
                                  value={component.query}
                                />
                                <small className="jd-source-quote-item__hint">
                                  {se.quoteExactHint}
                                </small>
                              </div>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="jd-source-drawer__empty">{activeCopy.sourceEditor.evidenceHelp}</p>
                      )}

                      {source.selected ? (
                        <div className="jd-source-drawer__footer">
                          <button
                            className="jd-source-add-btn"
                            disabled={readOnly || source.components.length >= 8}
                            onClick={() => {
                              let n = 1
                              while (source.components.some((item) => item.id === `quote${n}`)) {
                                n++
                              }
                              updateRow(index, {
                                ...source,
                                components: [
                                  ...source.components,
                                  {
                                    id: `quote${n}`,
                                    query: '',
                                    source_quote: '',
                                    importance: 'unknown',
                                  },
                                ],
                              })
                            }}
                            type="button"
                          >
                            <Plus aria-hidden="true" size={14} />
                            <span>{se.addQuote.replace(/^\+\s*/, '')}</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </article>
          )
        })}
      </div>
    </div>
  )
}
