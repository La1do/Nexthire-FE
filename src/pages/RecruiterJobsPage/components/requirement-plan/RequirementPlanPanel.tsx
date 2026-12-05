import axios from 'axios'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  History,
  Info,
} from 'lucide-react'
import { useLocale } from '../../../../i18n'
import { requirementPlanService as api } from '../../../../services/requirement-plan.service'
import type {
  PlanHistory,
  PlanInspection,
  PlannedRequirement,
  SourceSelection,
} from '../../../../types/requirement-plan.types'
import {
  samePlanSources,
  validatePlanEdits,
  validateSourceEdits,
} from '../../../../types/requirement-plan.types'
import { planCopy } from './planCopy'
import { PlanTooltip } from './PlanTooltip'
import { RequirementEditor } from './RequirementEditor'
import { SourceQueryEditor } from './SourceQueryEditor'
import { usePlanNavigationGuard } from './usePlanNavigationGuard'
import './requirement-plan.css'

// Parent keys this component by jobId. Every request is aborted and invalidated
// on unmount; response parsing independently checks the server job binding.
export function RequirementPlanPanel({ jobId }: { jobId: string }) {
  const { locale } = useLocale()
  const copy = planCopy[locale]
  const shouldReduceMotion = useReducedMotion()
  const [inspection, setInspection] = useState<PlanInspection | null>(null)
  const [sources, setSources] = useState<SourceSelection[]>([])
  const [originalSources, setOriginalSources] = useState<SourceSelection[]>([])
  const [sourceRecovery, setSourceRecovery] = useState<SourceSelection[]>([])
  const v2 = inspection?.plan?.schema_version === 'jd-source-query-v2'
  const [rows, setRows] = useState<PlannedRequirement[]>([])
  const [original, setOriginal] = useState<PlannedRequirement[]>([])
  const [recovery, setRecovery] = useState<PlannedRequirement[]>([])
  const [editing, setEditing] = useState(false)
  const [stagedDirty, setStagedDirty] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<'error' | 'denied' | null>(null)
  const [conflict, setConflict] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [message, setMessage] = useState<'saved' | 'confirmed' | null>(null)
  const [history, setHistory] = useState<PlanHistory | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyError, setHistoryError] = useState(false)
  const [historyBusy, setHistoryBusy] = useState(false)
  const [guidanceOpen, setGuidanceOpen] = useState(false)
  const [budgetDetailsOpen, setBudgetDetailsOpen] = useState(false)
  const [drawerResetNonce, setDrawerResetNonce] = useState(0)
  const active = useRef(false)
  const request = useRef<AbortController | null>(null)
  const historyRequest = useRef<AbortController | null>(null)

  const dirty = v2
    ? JSON.stringify(sources) !== JSON.stringify(originalSources)
    : JSON.stringify(rows) !== JSON.stringify(original)
  const issues = v2
    ? (validateSourceEdits(sources, originalSources) as ReturnType<typeof validatePlanEdits>)
    : validatePlanEdits(rows, original)
  const blocked = busy || Boolean(error) || conflict || inspection?.status === 'STALE'
  const canEdit = inspection?.status === 'DRAFT' || inspection?.status === 'HR_CONFIRMED'
  const budgetBlocked = Boolean(v2 && inspection?.query_budget?.status !== 'READY')

  const summary = useMemo(() => {
    if (v2) {
      const enabledCount = sources.filter((item) => item.selected).length
      const prioritizedCount = sources.filter((item) =>
        item.components.some((component) => component.importance !== 'unknown'),
      ).length
      return {
        total: sources.length,
        enabled: enabledCount,
        prioritized: prioritizedCount,
      }
    }

    const enabledCount = rows.reduce((count, row) => count + row.components.length, 0)
    const prioritizedCount = rows.filter((row) =>
      row.components.some((component) => component.importance !== 'unknown'),
    ).length
    return {
      total: rows.length,
      enabled: enabledCount,
      prioritized: prioritizedCount,
    }
  }, [rows, sources, v2])

  function install(next: PlanInspection) {
    setInspection(next)
    setSources(structuredClone(next.plan?.sources ?? []))
    setOriginalSources(structuredClone(next.plan?.sources ?? []))
    const source = structuredClone(next.plan?.requirements ?? [])
    setRows(source)
    setOriginal(structuredClone(source))
    setEditing(next.status === 'DRAFT')
    setReviewed(false)
    setConflict(false)
  }

  useEffect(() => {
    active.current = true
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    api
      .inspect(jobId, controller.signal)
      .then((next) => {
        if (active.current && !controller.signal.aborted) install(next)
      })
      .catch((e) => {
        if (active.current && !controller.signal.aborted) {
          setError(
            axios.isAxiosError(e) && [401, 403, 404].includes(e.response?.status ?? 0)
              ? 'denied'
              : 'error',
          )
        }
      })
      .finally(() => {
        if (active.current && !controller.signal.aborted) setBusy(false)
      })
    return () => {
      active.current = false
      controller.abort()
      request.current?.abort()
      historyRequest.current?.abort()
    }
  }, [jobId])

  usePlanNavigationGuard(
    dirty || stagedDirty || recovery.length > 0 || sourceRecovery.length > 0,
    copy.leave,
  )

  async function run(action: 'reload' | 'discard' | 'draft' | 'save' | 'confirm') {
    if (
      busy ||
      (action !== 'reload' && action !== 'discard' && (error || (conflict && action !== 'draft')))
    ) {
      return
    }
    if (action === 'discard' && !window.confirm(copy.leave)) return
    if (
      action === 'draft' &&
      !['UNPREPARED', 'STALE', 'ASSISTANT_REVIEWED'].includes(inspection?.status ?? '')
    ) {
      return
    }
    if (action === 'draft' && dirty) {
      if (v2) setSourceRecovery(structuredClone(sources))
      else setRecovery(structuredClone(rows))
    }
    if (
      action === 'save' &&
      (stagedDirty || !editing || !canEdit || !dirty || issues.length || !inspection?.content_sha256)
    ) {
      return
    }
    if (
      action === 'confirm' &&
      (budgetBlocked ||
        stagedDirty ||
        inspection?.status !== 'DRAFT' ||
        dirty ||
        !reviewed ||
        issues.length ||
        !inspection.content_sha256)
    ) {
      return
    }

    const controller = new AbortController()
    request.current?.abort()
    request.current = controller
    const alive = () => active.current && !controller.signal.aborted
    setBusy(true)
    setError(null)
    setMessage(null)
    setReviewed(false)

    try {
      const next =
        action === 'reload' || action === 'discard'
          ? await api.inspect(jobId, controller.signal)
          : action === 'draft'
            ? await api.draft(jobId, inspection?.plan?.revision ?? 0, controller.signal)
            : action === 'save'
              ? v2
                ? await api.saveSources(jobId, inspection!.content_sha256!, sources, controller.signal)
                : await api.save(jobId, inspection!.content_sha256!, rows, controller.signal)
              : await api.confirm(jobId, inspection!.content_sha256!, controller.signal)

      if (!alive()) return
      if (action === 'reload' && dirty) {
        setInspection(next)
        setConflict(true)
      } else {
        install(next)
        if (action === 'discard') {
          setRecovery([])
          setSourceRecovery([])
        }
      }
      if (action === 'save' || action === 'confirm') {
        setMessage(action === 'save' ? 'saved' : 'confirmed')
        setDrawerResetNonce((current) => current + 1)
      } else if (action === 'discard') {
        setDrawerResetNonce((current) => current + 1)
      }
      // History is a separate read and must not display a previous revision's log.
      setHistory(null)
      setHistoryOpen(false)
      historyRequest.current?.abort()
      setHistoryBusy(false)
    } catch (e) {
      if (!alive()) return
      if (axios.isAxiosError(e) && e.response?.status === 409) {
        setConflict(true)
        try {
          const next = await api.inspect(jobId, controller.signal)
          if (alive()) setInspection(next)
        } catch {
          if (alive()) setError('error')
        }
      } else {
        setError(
          axios.isAxiosError(e) && [401, 403, 404].includes(e.response?.status ?? 0)
            ? 'denied'
            : 'error',
        )
      }
    } finally {
      if (alive()) setBusy(false)
    }
  }

  async function toggleHistory() {
    if (historyOpen) {
      setHistoryOpen(false)
      return
    }
    setHistoryOpen(true)
    setHistoryBusy(true)
    setHistoryError(false)
    const controller = new AbortController()
    historyRequest.current?.abort()
    historyRequest.current = controller
    try {
      const value = await api.history(jobId, controller.signal)
      if (active.current && !controller.signal.aborted) setHistory(value)
    } catch {
      if (active.current && !controller.signal.aborted) setHistoryError(true)
    } finally {
      if (active.current && !controller.signal.aborted) setHistoryBusy(false)
    }
  }

  const sourceCompatible = Boolean(
    !v2 && inspection?.plan && samePlanSources(rows, inspection.plan.requirements),
  )
  const readOnly = !editing || blocked || !canEdit
  const motionDuration = shouldReduceMotion ? 0 : 0.22

  return (
    <section
      aria-busy={busy}
      aria-labelledby="jd-plan-title"
      className="jd-plan recruiter-panel"
      id="requirement-plan"
    >
      <header className="jd-plan__header">
        <div>
          <p className="jd-plan__eyebrow">{copy.intro}</p>
          <h2 id="jd-plan-title">{copy.title}</h2>
        </div>

        {inspection ? (
          <span className={`jd-plan__status jd-plan__status--${inspection.status.toLowerCase()}`}>
            {inspection.status === 'HR_CONFIRMED' ? (
              <CheckCircle2 aria-hidden="true" size={15} />
            ) : null}
            <span>{copy.states[inspection.status]}</span>
          </span>
        ) : null}
      </header>

      <div className="jd-plan__version-bar">
        <div className="jd-plan__version-meta">
          {inspection?.plan ? (
            <p className="jd-plan__revision">
              <FileText aria-hidden="true" size={15} />
              <strong>
                {copy.revision} {inspection.plan.revision}
              </strong>
              {inspection.plan.approval ? (
                <span>
                  <Clock aria-hidden="true" size={13} />
                  {new Date(inspection.plan.approval.approved_at).toLocaleString(locale)}
                </span>
              ) : null}
            </p>
          ) : null}

          {busy ? (
            <span className="jd-plan__busy-badge" role="status">
              {inspection ? copy.busy : copy.loading}
            </span>
          ) : null}
        </div>

        <div className="jd-plan__actions">
          {inspection &&
            ['UNPREPARED', 'STALE', 'ASSISTANT_REVIEWED'].includes(inspection.status) ? (
            <button
              className="jd-plan__btn-primary"
              disabled={busy || Boolean(error)}
              onClick={() => void run('draft')}
              type="button"
            >
              {copy.draft}
            </button>
          ) : null}

          {inspection?.status === 'HR_CONFIRMED' && !editing && !conflict ? (
            <button disabled={blocked} onClick={() => { setEditing(true); setReviewed(false); setMessage(null) }} type="button">
              {copy.edit}
            </button>
          ) : null}
        </div>
      </div>

      {inspection?.plan ? (
        <div aria-label={copy.title} className="jd-plan__summary-strip">
          <div className="jd-plan__summary-stat">
            <span>{copy.summary.total}</span>
            <strong>{summary.total}</strong>
          </div>
          <div className="jd-plan__summary-stat">
            <span>{copy.summary.enabled}</span>
            <strong>{summary.enabled}</strong>
          </div>
          <div className="jd-plan__summary-stat">
            <span>{copy.summary.prioritized}</span>
            <strong>{summary.prioritized}</strong>
          </div>
        </div>
      ) : null}

      <div className="jd-plan__guidance">
        <button
          aria-expanded={guidanceOpen}
          className="jd-plan__accordion-trigger"
          onClick={() => setGuidanceOpen((current) => !current)}
          type="button"
        >
          <span className="jd-plan__accordion-label">
            <Info aria-hidden="true" size={15} />
            <span>{copy.helpCriteria}</span>
          </span>
          <motion.span
            animate={{ rotate: guidanceOpen ? 180 : 0 }}
            aria-hidden="true"
            className="jd-plan-chevron"
            transition={{ duration: motionDuration, ease: [0.22, 1, 0.36, 1] }}
          >
            <ChevronDown size={16} />
          </motion.span>
        </button>

        <AnimatePresence initial={false}>
          {guidanceOpen ? (
            <motion.div
              animate={{ height: 'auto', opacity: 1 }}
              className="jd-plan__accordion-motion"
              exit={{ height: 0, opacity: 0 }}
              initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
              transition={{ duration: motionDuration, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="jd-plan__guidance-body">
                <p>{copy.note}</p>
                <p>{copy.fresh}</p>
                <p className="jd-plan__core-hint">{copy.coreHint}</p>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {error ? (
        <div className="jd-plan__notice jd-plan__notice--danger" role="alert">
          <p>{copy[error]}</p>
          <button disabled={busy} onClick={() => void run('reload')} type="button">
            {copy.retry}
          </button>
        </div>
      ) : null}

      {inspection?.status === 'STALE' ? (
        <p className="jd-plan__notice" role="status">
          {copy.stale}
        </p>
      ) : null}

      {conflict ? (
        <div className="jd-plan__notice" role="alert">
          <p>{copy.conflict}</p>
          {inspection?.plan ? (
            <details>
              <summary>{copy.latest}</summary>
              {v2 ? (
                <SourceQueryEditor
                  copy={copy}
                  onChange={() => { }}
                  readOnly
                  rows={inspection.plan.sources ?? []}
                  vi={locale === 'vi'}
                />
              ) : null}
              {inspection.plan.requirements.map((r) => (
                <div key={r.requirement_id}>
                  <blockquote>{r.original_text}</blockquote>
                  {r.components.map((c) => (
                    <p key={c.id}>
                      {c.query} — {c.source_quote}
                    </p>
                  ))}
                  <p>{copy.all}</p>
                  {r.all_of.map((g, i) => (
                    <p key={i}>
                      {copy.group} {i + 1}:{' '}
                      {g.map((id) => r.components.find((c) => c.id === id)?.query).join(' / ')}
                    </p>
                  ))}
                </div>
              ))}
            </details>
          ) : null}
          {sourceCompatible && canEdit ? (
            <button
              disabled={busy || Boolean(error)}
              onClick={() => {
                setOriginal(structuredClone(inspection!.plan!.requirements))
                setEditing(true)
                setConflict(false)
                setReviewed(false)
              }}
              type="button"
            >
              {copy.rebase}
            </button>
          ) : null}
        </div>
      ) : null}

      {message ? (
        <p className="jd-plan__success" role="status">
          {copy[message]}
        </p>
      ) : null}

      {dirty ? (
        <p className="jd-plan__notice" role="status">
          {copy.unsaved}
        </p>
      ) : null}

      {editing && !readOnly && issues.length > 0 ? (
        <ul aria-live="polite" className="jd-plan__validation">
          {issues.map((issue) => (
            <li key={issue}>{copy.errors[issue]}</li>
          ))}
        </ul>
      ) : null}

      {v2 && budgetBlocked ? (
        <div
          className={`jd-plan__notice jd-plan__notice--compact ${inspection?.query_budget?.status === 'TOO_LONG' ? 'jd-plan__notice--danger' : ''}`}
          role="alert"
        >
          <div className="jd-plan__notice-row">
            <div className="jd-plan__notice-lead">
              <AlertTriangle aria-hidden="true" size={16} />
              <p>
                {inspection?.query_budget?.status === 'TOO_LONG'
                  ? copy.budget.tooLong
                  : copy.budget.unavailable}
              </p>
              <PlanTooltip label={copy.budget.help} text={copy.budget.help} />
            </div>

            {inspection?.query_budget?.issues.length ? (
              <button
                aria-expanded={budgetDetailsOpen}
                className="jd-plan__notice-toggle"
                onClick={() => setBudgetDetailsOpen((current) => !current)}
                type="button"
              >
                <span>
                  {budgetDetailsOpen ? copy.budget.hideDetails : copy.budget.showDetails}
                </span>
              </button>
            ) : null}
          </div>

          <AnimatePresence initial={false}>
            {budgetDetailsOpen && inspection?.query_budget?.issues.length ? (
              <motion.ul
                animate={{ height: 'auto', opacity: 1 }}
                className="jd-plan__budget-list"
                exit={{ height: 0, opacity: 0 }}
                initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
                transition={{ duration: motionDuration, ease: [0.22, 1, 0.36, 1] }}
              >
                {inspection.query_budget.issues.map((issue) => (
                  <li key={`${issue.source_id}/${issue.component_id}`}>
                    <span>
                      {sources
                        .find((s) => s.source_id === issue.source_id)
                        ?.original_text.slice(0, 120)}
                    </span>
                    <strong>
                      {issue.component_id}: {issue.tokens}/{inspection.query_budget!.limit} tokens
                    </strong>
                  </li>
                ))}
              </motion.ul>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      {v2 ? (
        <SourceQueryEditor
          budgetIssues={inspection?.query_budget?.issues}
          copy={copy}
          onChange={(next) => {
            setSources(next)
            setReviewed(false)
            setMessage(null)
          }}
          readOnly={readOnly}
          resetKey={`${inspection?.plan?.revision ?? 0}:${inspection?.status ?? ''}:${drawerResetNonce}`}
          rows={sources}
          vi={locale === 'vi'}
        />
      ) : null}

      {rows.length > 0 ? (
        <RequirementEditor
          copy={copy}
          onChange={(next) => {
            setRows(next)
            setReviewed(false)
            setMessage(null)
          }}
          onStagedChange={setStagedDirty}
          readOnly={readOnly}
          rows={rows}
        />
      ) : null}

      {editing ||
        conflict ||
        recovery.length > 0 ||
        sourceRecovery.length > 0 ||
        (inspection?.status === 'DRAFT' && !conflict) ? (
        <div className="jd-plan__workflow-bar">
          {editing || conflict || recovery.length > 0 || sourceRecovery.length > 0 ? (
            <div className="jd-plan__workflow-edits">
              <button disabled={busy} onClick={() => void run('discard')} type="button">
                {copy.discard}
              </button>

              {editing && canEdit ? (
                <button
                  className="jd-plan__btn-primary"
                  disabled={blocked || stagedDirty || !dirty || issues.length > 0}
                  onClick={() => void run('save')}
                  type="button"
                >
                  {copy.save}
                </button>
              ) : null}
            </div>
          ) : null}

          {inspection?.status === 'DRAFT' && !conflict ? (
            <div className="jd-plan__confirm">
              <label className="jd-plan__check">
                <input
                  checked={reviewed}
                  disabled={blocked || stagedDirty || dirty || issues.length > 0}
                  onChange={(e) => setReviewed(e.target.checked)}
                  type="checkbox"
                />
                <span>{copy.review}</span>
              </label>
              <button
                className="jd-plan__btn-primary"
                disabled={
                  budgetBlocked || blocked || stagedDirty || dirty || !reviewed || issues.length > 0
                }
                onClick={() => void run('confirm')}
                type="button"
              >
                {copy.confirm}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {sourceRecovery.length > 0 ? (
        <details className="jd-plan__retained">
          <summary>{copy.retained}</summary>
          <SourceQueryEditor
            copy={copy}
            onChange={() => { }}
            readOnly
            rows={sourceRecovery}
            vi={locale === 'vi'}
          />
        </details>
      ) : null}

      {recovery.length > 0 ? (
        <details className="jd-plan__retained">
          <summary>{copy.retained}</summary>
          {recovery.map((r) => (
            <div key={r.requirement_id}>
              <blockquote>{r.original_text}</blockquote>
              {r.components.map((c) => (
                <p key={c.id}>
                  {c.query} — {c.source_quote} · {copy.importance[c.importance]}
                </p>
              ))}
              {r.all_of.map((g, i) => (
                <p key={i}>
                  {copy.group} {i + 1}:{' '}
                  {g.map((id) => r.components.find((c) => c.id === id)?.query).join(' / ')}
                </p>
              ))}
            </div>
          ))}
        </details>
      ) : null}

      <footer className="jd-plan__footer">
        <div className="jd-plan__history">
          <button
            aria-expanded={historyOpen}
            disabled={busy || historyBusy || error === 'denied'}
            onClick={() => void toggleHistory()}
            type="button"
          >
            <History aria-hidden="true" size={15} />
            <span>{copy.history}</span>
          </button>

          <AnimatePresence initial={false}>
            {historyOpen ? (
              <motion.div
                animate={{ height: 'auto', opacity: 1 }}
                className="jd-plan__accordion-motion"
                exit={{ height: 0, opacity: 0 }}
                initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
                transition={{ duration: motionDuration, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="jd-plan__history-body">
                  {historyBusy ? (
                    <p role="status">{copy.loading}</p>
                  ) : historyError ? (
                    <p role="alert">{copy.error}</p>
                  ) : history ? (
                    <>
                      <ul>
                        {history.revisions.map((row) => (
                          <li key={row.id}>
                            {copy.revision} {row.revision} ·{' '}
                            {new Date(row.createdAt).toLocaleString(locale)} ·{' '}
                            {row.document.approval
                              ? copy.states.HR_CONFIRMED
                              : copy.states.DRAFT}
                          </li>
                        ))}
                      </ul>
                      <ul>
                        {history.events.map((e) => (
                          <li key={e.id}>
                            {copy.events[e.action]} · {new Date(e.createdAt).toLocaleString(locale)}
                          </li>
                        ))}
                      </ul>
                      {!history.revisions.length ? <p>{copy.historyEmpty}</p> : null}
                    </>
                  ) : null}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </footer>
    </section>
  )
}
