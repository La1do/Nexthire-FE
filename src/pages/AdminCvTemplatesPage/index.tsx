import { useEffect, useMemo, useState } from 'react'
import { Plus, RefreshCcw, Search, X } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'

import { useToast } from '../../context'
import {
  useAdminCvTemplatePresetAction,
  useAdminCvTemplatePresets,
} from '../../hooks/useAdminQueries'
import { useLocale, useTranslations } from '../../i18n'
import { getApiErrorCode } from '../../lib/api/apiError'
import { Button, ConfirmModal } from '../_components'
import { AdminPagination } from '../_components/admin/AdminPagination'
import { ErrorState } from '../_components/admin/ErrorState'
import {
  ACTIVE_STATUSES,
  buildGallerySearchParams,
  CATEGORIES,
  categoryLabel,
  GALLERY_PAGE_SIZE,
  parseGallerySearchParams,
  resolveLibraryEmptyState,
  type TemplateView,
} from './cvTemplateHelpers'
import {
  TemplateGalleryCard,
  type TemplatePendingAction,
} from './components/TemplateGalleryCard'
import type {
  CvTemplatePresetCategory,
  CvTemplatePresetStatus,
  CvTemplatePresetStatusFilter,
} from '../../types/cvTemplatePreset.types'
import './admin-cv-templates-page.css'

export function AdminCvTemplatesPage() {
  const { pages } = useTranslations()
  const { locale } = useLocale()
  const content = pages.adminCvTemplates
  const toast = useToast()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()

  const urlState = useMemo(() => parseGallerySearchParams(searchParams), [searchParams])
  const [searchInput, setSearchInput] = useState(urlState.q)
  const [pendingAction, setPendingAction] = useState<TemplatePendingAction | null>(null)

  useEffect(() => {
    setSearchInput(urlState.q)
  }, [urlState.q])

  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === urlState.q.trim()) {
      return
    }
    const timer = window.setTimeout(() => {
      const next = buildGallerySearchParams({
        ...urlState,
        q: trimmed,
        page: 1,
      })
      setSearchParams(next, { replace: true })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [searchInput, setSearchParams, urlState])

  const updateUrlState = (patch: Partial<typeof urlState>, replace = false) => {
    const next = buildGallerySearchParams({
      ...urlState,
      ...patch,
    })
    setSearchParams(next, { replace })
  }

  const listQuery = useAdminCvTemplatePresets({
    page: urlState.page,
    limit: GALLERY_PAGE_SIZE,
    search: urlState.q.trim() || undefined,
    status:
      urlState.view === 'archive'
        ? 'ARCHIVED'
        : urlState.status === 'all'
          ? undefined
          : urlState.status,
    category: urlState.category === 'all' ? undefined : urlState.category,
    includeCanvas: false,
  })

  const actionMutation = useAdminCvTemplatePresetAction(
    pendingAction?.presetId ?? 'missing',
    pendingAction?.action ?? 'publish',
  )

  const rows = useMemo(() => {
    const items = (listQuery.data?.data ?? []).filter((preset) =>
      urlState.view === 'archive' ? preset.status === 'ARCHIVED' : preset.status !== 'ARCHIVED',
    )
    const statusRank: Record<CvTemplatePresetStatus, number> = {
      DRAFT: 0,
      PUBLISHED: 1,
      ARCHIVED: 2,
    }
    return [...items].sort((a, b) => {
      const rankDiff = statusRank[a.status] - statusRank[b.status]
      if (rankDiff !== 0) return rankDiff
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    })
  }, [listQuery.data, urlState.view])

  const total = listQuery.data?.meta.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / GALLERY_PAGE_SIZE))
  const hasActiveFilters = Boolean(
    urlState.q.trim() ||
      (urlState.view === 'active' && urlState.status !== 'all') ||
      urlState.category !== 'all',
  )
  const returnTo = `${location.pathname}${location.search}`

  useEffect(() => {
    if (listQuery.data && urlState.page > totalPages) {
      updateUrlState({ page: totalPages }, true)
    }
  })

  const emptyKind = listQuery.data
    ? resolveLibraryEmptyState({
        rowsLength: rows.length,
        total,
        view: urlState.view,
        hasActiveFilters,
      })
    : null

  const handleViewChange = (nextView: TemplateView) => {
    updateUrlState({
      view: nextView,
      status: 'all',
      page: 1,
    })
  }

  const handleClearFilters = () => {
    setSearchInput('')
    updateUrlState({
      q: '',
      status: 'all',
      category: 'all',
      page: 1,
    })
  }

  const handleActionConfirm = () => {
    actionMutation.mutate(undefined, {
      onSuccess: () => {
        toast.success(content.actions.actionSuccess)
        setPendingAction(null)
      },
      onError: (error) => {
        toast.error(
          `${content.form.actionError} (${getApiErrorCode(error) ?? 'COMMON.UNKNOWN_ERROR'})`,
        )
      },
    })
  }

  if (listQuery.isPending && !listQuery.data) {
    return (
      <div className="admin-cv-templates-page">
        <header className="admin-cv-templates-page__header">
          <div className="admin-cv-templates-page__heading">
            <h1>{content.pageTitle}</h1>
            <p>{content.pageSubtitle}</p>
          </div>
        </header>
        <div
          aria-busy="true"
          aria-label={content.feedback.loading}
          className="admin-cv-gallery-skeleton"
          role="status"
        >
          {Array.from({ length: 8 }, (_, index) => (
            <div className="admin-cv-gallery-skeleton__card" key={index}>
              <div className="admin-cv-gallery-skeleton__media" />
              <div className="admin-cv-gallery-skeleton__line is-wide" />
              <div className="admin-cv-gallery-skeleton__line is-short" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if ((listQuery.isError && !listQuery.data) || !listQuery.data) {
    return (
      <div className="admin-cv-templates-page">
        <ErrorState
          actionLabel={content.feedback.retry}
          description={content.feedback.errorDescription}
          onRetry={() => void listQuery.refetch()}
          title={content.feedback.errorTitle}
        />
      </div>
    )
  }

  return (
    <div className="admin-cv-templates-page">
      <header className="admin-cv-templates-page__header">
        <div className="admin-cv-templates-page__heading">
          <h1>{content.pageTitle}</h1>
          <p>{content.pageSubtitle}</p>
        </div>
        <div className="admin-cv-templates-page__header-actions">
          <Button
            disabled={listQuery.isFetching}
            onClick={() => void listQuery.refetch()}
            size="sm"
            variant="secondary"
          >
            <RefreshCcw size={15} />
            <span>{content.filters.refresh}</span>
          </Button>
          <Link
            className="admin-cv-templates-create-link"
            state={{ returnTo }}
            to="/admin/cv-templates/new"
          >
            <Plus size={16} />
            <span>{content.filters.create}</span>
          </Link>
        </div>
      </header>

      <div className="admin-cv-templates-controls">
        <div className="admin-cv-template-view-tabs" role="tablist">
          <button
            aria-selected={urlState.view === 'active'}
            className={urlState.view === 'active' ? 'is-active' : undefined}
            onClick={() => handleViewChange('active')}
            role="tab"
            type="button"
          >
            {content.filters.activeView}
          </button>
          <button
            aria-selected={urlState.view === 'archive'}
            className={urlState.view === 'archive' ? 'is-active' : undefined}
            onClick={() => handleViewChange('archive')}
            role="tab"
            type="button"
          >
            {content.filters.archiveView}
          </button>
        </div>

        <span className="admin-cv-templates-count">
          {content.library.totalCountLabel.replace('{{count}}', String(total))}
        </span>
      </div>

      <section className="admin-cv-templates-toolbar" aria-label={content.filters.searchLabel}>
        <label className="admin-cv-templates-field admin-cv-templates-field--search">
          <span>{content.filters.searchLabel}</span>
          <div className="admin-cv-templates-search">
            <Search size={16} />
            <input
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={content.filters.searchPlaceholder}
              value={searchInput}
            />
            {searchInput ? (
              <button
                aria-label={content.filters.clear}
                className="admin-cv-templates-search__clear"
                onClick={() => {
                  setSearchInput('')
                  updateUrlState({ q: '', page: 1 })
                }}
                type="button"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
        </label>

        {urlState.view === 'active' ? (
          <label className="admin-cv-templates-field">
            <span>{content.filters.statusLabel}</span>
            <select
              onChange={(event) =>
                updateUrlState({
                  status: event.target.value as CvTemplatePresetStatusFilter,
                  page: 1,
                })
              }
              value={urlState.status}
            >
              {ACTIVE_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item === 'all'
                    ? content.filters.statusAll
                    : content.statuses[item.toLowerCase() as 'draft' | 'published']}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="admin-cv-templates-archive-note">
            <strong>{content.filters.archiveView}</strong>
            <span>{content.filters.archiveHint}</span>
          </div>
        )}

        <label className="admin-cv-templates-field">
          <span>{content.filters.categoryLabel}</span>
          <select
            onChange={(event) =>
              updateUrlState({
                category: event.target.value as CvTemplatePresetCategory | 'all',
                page: 1,
              })
            }
            value={urlState.category}
          >
            <option value="all">{content.filters.categoryAll}</option>
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {categoryLabel(content, item)}
              </option>
            ))}
          </select>
        </label>

        <div className="admin-cv-templates-toolbar__actions">
          <Button
            disabled={!hasActiveFilters}
            onClick={handleClearFilters}
            size="sm"
            variant="ghost"
          >
            {content.filters.clear}
          </Button>
        </div>
      </section>

      {listQuery.isError ? (
        <div className="admin-cv-templates-inline-error" role="alert">
          <span>{content.feedback.errorDescription}</span>
          <Button onClick={() => void listQuery.refetch()} size="sm" variant="secondary">
            {content.feedback.retry}
          </Button>
        </div>
      ) : null}

      {emptyKind ? (
        <section className="admin-cv-templates-empty">
          {emptyKind === 'no-templates' ? (
            <>
              <h2>{content.library.emptyNoTemplatesTitle}</h2>
              <p>{content.library.emptyNoTemplatesDescription}</p>
              <Link
                className="admin-cv-templates-create-link"
                state={{ returnTo }}
                to="/admin/cv-templates/new"
              >
                <Plus size={16} />
                <span>{content.library.emptyNoTemplatesAction}</span>
              </Link>
            </>
          ) : emptyKind === 'no-matches' ? (
            <>
              <h2>{content.library.emptyNoMatchesTitle}</h2>
              <p>{content.library.emptyNoMatchesDescription}</p>
              <Button onClick={handleClearFilters} size="sm" variant="secondary">
                {content.library.emptyNoMatchesAction}
              </Button>
            </>
          ) : emptyKind === 'archive-empty' ? (
            <>
              <h2>{content.library.emptyArchiveTitle}</h2>
              <p>{content.library.emptyArchiveDescription}</p>
              <Button
                onClick={() => handleViewChange('active')}
                size="sm"
                variant="secondary"
              >
                {content.library.emptyArchiveAction}
              </Button>
            </>
          ) : (
            <>
              <h2>{content.library.emptyPageFilteredTitle}</h2>
              <p>{content.library.emptyPageFilteredDescription}</p>
              <Button
                onClick={() => handleViewChange('archive')}
                size="sm"
                variant="secondary"
              >
                {content.library.emptyPageFilteredAction}
              </Button>
            </>
          )}
        </section>
      ) : (
        <section aria-label={content.pageTitle} className="admin-cv-gallery">
          {rows.map((preset) => (
            <TemplateGalleryCard
              content={content}
              key={preset.id}
              locale={locale}
              onRequestAction={setPendingAction}
              preset={preset}
              returnTo={returnTo}
            />
          ))}
        </section>
      )}

      <AdminPagination
        labels={content.pagination}
        onPageChange={(nextPage) => updateUrlState({ page: nextPage })}
        page={urlState.page}
        totalPages={totalPages}
      />

      <ConfirmModal
        cancelLabel={content.actions.cancel}
        confirmLabel={
          pendingAction ? content.actions[pendingAction.action] : content.actions.publish
        }
        description={
          pendingAction
            ? content.actions.confirmDescription
                .replace(
                  '{{action}}',
                  pendingAction.action === 'publish'
                    ? content.actions.publish
                    : pendingAction.action === 'archive'
                      ? content.actions.archive
                      : content.actions.restore,
                )
                .replace('{{name}}', pendingAction.name)
            : ''
        }
        isOpen={Boolean(pendingAction)}
        isPending={actionMutation.isPending}
        onCancel={() => setPendingAction(null)}
        onConfirm={handleActionConfirm}
        title={content.actions.confirmTitle}
      />
    </div>
  )
}

export default AdminCvTemplatesPage
