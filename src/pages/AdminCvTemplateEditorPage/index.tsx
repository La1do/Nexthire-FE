import axios from 'axios'
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileJson,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react'
import {
  type ChangeEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { useToast } from '../../context'
import {
  useAdminCvTemplatePreset,
  useAdminCvTemplatePresetAction,
  useCreateAdminCvTemplatePreset,
  useUpdateAdminCvTemplatePreset,
} from '../../hooks/useAdminQueries'
import { useLocale, useTranslations } from '../../i18n'
import { getApiErrorCode } from '../../lib/api/apiError'
import type { CanvasDocument } from '../CvBuilderPage/canvas/canvas.types'
import { Button, ConfirmModal } from '../_components'
import { ErrorState } from '../_components/admin/ErrorState'
import { LoadingSkeleton } from '../_components/admin/LoadingSkeleton'
import { CvTemplatePreview } from '../_components/cv-templates/CvTemplatePreview'
import { renderCanvasThumbnail } from '../AdminCvTemplatesPage/ai-import/renderCanvasThumbnail'
import {
  buildPayload,
  buildTemplateKey,
  CATEGORIES,
  categoryLabel,
  createDraftFromPreset,
  createDraftSnapshot,
  createTemplateKeySuffix,
  extractTemplateKeySuffix,
  formatDate,
  getCanvasThumbnailUrl,
  LOCALES,
  normalizeCanvas,
  statusLabel,
  type DraftFieldErrors,
  type DraftFieldName,
} from '../AdminCvTemplatesPage/cvTemplateHelpers'
import {
  createBlankCanvas,
  createBlankDraft,
  createStarterDraft,
  type AdminStarterId,
  type TemplateDraft,
} from '../AdminCvTemplatesPage/starterDrafts'
import type {
  CreateAdminCvTemplatePresetPayload,
  UpdateAdminCvTemplatePresetPayload,
} from '../../types/cvTemplatePreset.types'
import { EditorCanvasPreview } from './components/EditorCanvasPreview'
import {
  SourcePickerPanel,
  type EditorDesignSource,
} from './components/SourcePickerPanel'
import { useEditorNavigationGuard } from './useEditorNavigationGuard'
import './admin-cv-template-editor-page.css'

type PendingSourceOverride =
  | { kind: 'starter'; starterId: AdminStarterId }
  | { kind: 'blank' }
  | { kind: 'pdf'; canvas: CanvasDocument }

type PendingLifecycleAction = 'publish' | 'archive' | 'restore' | 'save-and-publish'

export function AdminCvTemplateEditorPage() {
  const { presetId } = useParams<{ presetId?: string }>()
  const isEditMode = Boolean(presetId)
  const navigate = useNavigate()
  const location = useLocation()
  const { locale } = useLocale()
  const { pages } = useTranslations()
  const content = pages.adminCvTemplates
  const toast = useToast()

  const locationState = location.state as { returnTo?: string } | null
  const backTarget =
    locationState?.returnTo && locationState.returnTo.startsWith('/admin/cv-templates')
      ? locationState.returnTo
      : '/admin/cv-templates'

  const detailQuery = useAdminCvTemplatePreset(presetId)
  const createMutation = useCreateAdminCvTemplatePreset()
  const updateMutation = useUpdateAdminCvTemplatePreset(presetId ?? 'missing')
  const publishMutation = useAdminCvTemplatePresetAction(presetId ?? 'missing', 'publish')
  const archiveMutation = useAdminCvTemplatePresetAction(presetId ?? 'missing', 'archive')
  const restoreMutation = useAdminCvTemplatePresetAction(presetId ?? 'missing', 'restore')

  const [mobileTab, setMobileTab] = useState<'form' | 'preview'>('form')
  const [activeSource, setActiveSource] = useState<EditorDesignSource>('starter')
  const [selectedStarter, setSelectedStarter] = useState<AdminStarterId>('blank')
  const [draft, setDraft] = useState<TemplateDraft>(() => createBlankDraft())
  const [baselineSnapshot, setBaselineSnapshot] = useState<string>(() =>
    createDraftSnapshot(draft, null, false),
  )
  const [keyTouched, setKeyTouched] = useState(isEditMode)
  const [hasKeyConflict, setHasKeyConflict] = useState(false)
  const keyInputId = useId()
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null)
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string | null>(null)
  const [isCustomThumbnail, setIsCustomThumbnail] = useState(false)
  const [isRenderingThumbnail, setRenderingThumbnail] = useState(false)
  const [thumbnailRenderError, setThumbnailRenderError] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<DraftFieldErrors>({})
  const [jsonNote, setJsonNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [isConfigOpen, setConfigOpen] = useState(false)
  const [isJsonOpen, setJsonOpen] = useState(false)
  const [pendingSourceOverride, setPendingSourceOverride] =
    useState<PendingSourceOverride | null>(null)
  const [pendingLifecycle, setPendingLifecycle] =
    useState<PendingLifecycleAction | null>(null)

  const [lastValidCanvas, setLastValidCanvas] = useState<CanvasDocument>(
    () => normalizeCanvas(draft.canvasText, 'Untitled template') ?? createBlankCanvas(),
  )

  const keySuffixRef = useRef<string>(extractTemplateKeySuffix(draft.key))
  const hydratedPresetIdRef = useRef<string | null>(null)
  const thumbnailInputRef = useRef<HTMLInputElement | null>(null)
  const defaultNameRef = useRef<HTMLInputElement | null>(null)
  const defaultDescriptionRef = useRef<HTMLTextAreaElement | null>(null)
  const categoriesRef = useRef<HTMLDivElement | null>(null)
  const accentRef = useRef<HTMLInputElement | null>(null)
  const keyRef = useRef<HTMLInputElement | null>(null)
  const sortOrderRef = useRef<HTMLInputElement | null>(null)
  const canvasJsonRef = useRef<HTMLTextAreaElement | null>(null)

  // Hydrate only when presetId changes or loads for the first time;
  // background refetches or locale switches never overwrite user edits.
  useEffect(() => {
    if (!isEditMode) {
      if (hydratedPresetIdRef.current !== null) {
        hydratedPresetIdRef.current = null
        const blank = createBlankDraft()
        keySuffixRef.current = extractTemplateKeySuffix(blank.key)
        setDraft(blank)
        setSelectedStarter('blank')
        setActiveSource('starter')
        setKeyTouched(false)
        setHasKeyConflict(false)
        setThumbnailFile(null)
        setIsCustomThumbnail(false)
        setBaselineSnapshot(createDraftSnapshot(blank, null, false))
        setFieldErrors({})
        setJsonNote(null)
        setThumbnailRenderError(false)
      }
      return
    }
    if (!presetId || !detailQuery.data) {
      return
    }
    if (hydratedPresetIdRef.current === presetId) {
      return
    }

    const hydrated = createDraftFromPreset(detailQuery.data, locale)
    const hasExistingThumbnail = Boolean(detailQuery.data.thumbnailUrl)
    hydratedPresetIdRef.current = presetId
    setDraft(hydrated)
    setKeyTouched(true)
    setHasKeyConflict(false)
    setThumbnailFile(null)
    setIsCustomThumbnail(hasExistingThumbnail)
    setBaselineSnapshot(createDraftSnapshot(hydrated, null, hasExistingThumbnail))
    setFieldErrors({})
    setJsonNote(null)
    setThumbnailRenderError(false)

    const valid = normalizeCanvas(
      hydrated.canvasText,
      hydrated.defaultName || hydrated.key || 'Untitled template',
    )
    if (valid) {
      setLastValidCanvas(valid)
    }
  }, [detailQuery.data, isEditMode, locale, presetId])

  useEffect(() => {
    if (!thumbnailFile) {
      setThumbnailPreviewUrl(null)
      return
    }

    const objectUrl = URL.createObjectURL(thumbnailFile)
    setThumbnailPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [thumbnailFile])

  const parsedCanvas = useMemo(
    () =>
      normalizeCanvas(
        draft.canvasText,
        draft.defaultName.trim() || draft.key || 'Untitled template',
      ),
    [draft.canvasText, draft.defaultName, draft.key],
  )

  useEffect(() => {
    if (parsedCanvas) {
      setLastValidCanvas(parsedCanvas)
    }
  }, [parsedCanvas])

  const hasJsonError = parsedCanvas === null
  const currentSnapshot = useMemo(
    () => createDraftSnapshot(draft, thumbnailFile, isCustomThumbnail),
    [draft, isCustomThumbnail, thumbnailFile],
  )
  const isDirty = currentSnapshot !== baselineSnapshot

  const navGuard = useEditorNavigationGuard(isDirty)

  const focusField = (field: DraftFieldName | null) => {
    if (!field) {
      return
    }
    setMobileTab('form')
    if (field === 'key' || field === 'sortOrder') {
      setConfigOpen(true)
    }
    if (field === 'canvas') {
      setJsonOpen(true)
    }
    window.requestAnimationFrame(() => {
      const targetMap: Record<DraftFieldName, HTMLElement | null> = {
        defaultName: defaultNameRef.current,
        defaultDescription: defaultDescriptionRef.current,
        categories: categoriesRef.current?.querySelector('input') ?? categoriesRef.current,
        accent: accentRef.current,
        key: keyRef.current,
        sortOrder: sortOrderRef.current,
        thumbnail: thumbnailInputRef.current,
        canvas: canvasJsonRef.current,
      }
      targetMap[field]?.focus()
    })
  }

  const canvasThumbnailUrl = useMemo(
    () => getCanvasThumbnailUrl(parsedCanvas ?? lastValidCanvas),
    [lastValidCanvas, parsedCanvas],
  )
  const displayedThumbnailUrl =
    thumbnailPreviewUrl ?? (draft.thumbnailUrl.trim() || canvasThumbnailUrl)

  const hasCanvasElements = (parsedCanvas ?? lastValidCanvas).pages.some(
    (page) => page.elements.length > 0,
  )
  const hasEditedMetadata = Boolean(
    draft.defaultName.trim() ||
      draft.defaultDescription.trim() ||
      keyTouched ||
      draft.categories.length > 0,
  )

  const handleRegenerateKey = () => {
    let nextSuffix = createTemplateKeySuffix()
    let nextKey = buildTemplateKey(draft.defaultName, nextSuffix)
    if (nextKey === draft.key.trim().toLowerCase()) {
      nextSuffix = createTemplateKeySuffix()
      nextKey = buildTemplateKey(draft.defaultName, nextSuffix)
    }
    keySuffixRef.current = nextSuffix
    if (!isEditMode) {
      setKeyTouched(false)
    }
    setHasKeyConflict(false)
    setFieldErrors((current) => ({ ...current, key: undefined }))
    setDraft((current) => ({ ...current, key: nextKey }))
  }

  const applyStarterNow = (starterId: AdminStarterId) => {
    const nextDraft = createStarterDraft(starterId, locale)
    const shouldPreserveKey = isEditMode || keyTouched
    if (!shouldPreserveKey) {
      keySuffixRef.current = extractTemplateKeySuffix(nextDraft.key)
    }
    setSelectedStarter(starterId)
    setActiveSource(starterId === 'blank' ? 'blank' : 'starter')
    setDraft((current) => ({
      ...nextDraft,
      ...(shouldPreserveKey ? { key: current.key } : {}),
    }))
    setKeyTouched(shouldPreserveKey)
    setHasKeyConflict(false)
    setThumbnailFile(null)
    setIsCustomThumbnail(false)
    setThumbnailRenderError(false)
    if (thumbnailInputRef.current) {
      thumbnailInputRef.current.value = ''
    }
    setFieldErrors({})
    setJsonNote(null)
  }

  const handleSelectStarter = (starterId: AdminStarterId) => {
    if (isDirty || hasCanvasElements || hasEditedMetadata) {
      setPendingSourceOverride({ kind: 'starter', starterId })
      return
    }
    applyStarterNow(starterId)
  }

  const handleSelectBlank = () => {
    setActiveSource('blank')
    if (hasCanvasElements) {
      setPendingSourceOverride({ kind: 'blank' })
      return
    }
    const blank = createBlankCanvas(draft.defaultName.trim() || draft.key || 'Untitled template')
    setSelectedStarter('blank')
    setDraft((current) => ({
      ...current,
      canvasText: JSON.stringify(blank, null, 2),
      ...(isCustomThumbnail ? {} : { thumbnailUrl: '' }),
    }))
    setFieldErrors((current) => ({ ...current, canvas: undefined }))
  }

  const applyPdfCanvasNow = async (canvas: CanvasDocument) => {
    let nextAutoThumbnail: string | null = null
    if (!isCustomThumbnail && !thumbnailFile) {
      try {
        nextAutoThumbnail = await renderCanvasThumbnail(canvas)
      } catch {
        nextAutoThumbnail = null
      }
      if (!nextAutoThumbnail) {
        nextAutoThumbnail = getCanvasThumbnailUrl(canvas)
      }
    }

    setDraft((current) => ({
      ...current,
      canvasText: JSON.stringify(canvas, null, 2),
      ...(!isCustomThumbnail && !thumbnailFile && nextAutoThumbnail
        ? { thumbnailUrl: nextAutoThumbnail }
        : {}),
    }))
    setFieldErrors((current) => ({ ...current, canvas: undefined }))
    setJsonNote({ tone: 'success', text: content.aiImport.applied })
    toast.success(content.aiImport.applied)
  }

  const handleApplyPdfCanvas = async (canvas: CanvasDocument) => {
    if (hasCanvasElements) {
      setPendingSourceOverride({ kind: 'pdf', canvas })
      return
    }
    await applyPdfCanvasNow(canvas)
  }

  const handleConfirmSourceOverride = async () => {
    const pending = pendingSourceOverride
    setPendingSourceOverride(null)
    if (!pending) {
      return
    }
    if (pending.kind === 'starter') {
      applyStarterNow(pending.starterId)
      return
    }
    if (pending.kind === 'blank') {
      const blank = createBlankCanvas(draft.defaultName.trim() || draft.key || 'Untitled template')
      setSelectedStarter('blank')
      setActiveSource('blank')
      setDraft((current) => ({
        ...current,
        canvasText: JSON.stringify(blank, null, 2),
        ...(isCustomThumbnail ? {} : { thumbnailUrl: '' }),
      }))
      setFieldErrors((current) => ({ ...current, canvas: undefined }))
      return
    }
    await applyPdfCanvasNow(pending.canvas)
  }

  const handleThumbnailFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }
    setThumbnailFile(file)
    setIsCustomThumbnail(true)
    setThumbnailRenderError(false)
    setFieldErrors((current) => ({ ...current, thumbnail: undefined }))
  }

  const handleRegenerateThumbnail = async () => {
    const canvas = parsedCanvas
    if (!canvas) {
      setFieldErrors((current) => ({ ...current, canvas: content.form.invalidJson }))
      focusField('canvas')
      return
    }
    setRenderingThumbnail(true)
    setThumbnailRenderError(false)
    try {
      const generated = await renderCanvasThumbnail(canvas)
      if (!generated) {
        setThumbnailRenderError(true)
        return
      }
      setThumbnailFile(null)
      setIsCustomThumbnail(false)
      if (thumbnailInputRef.current) {
        thumbnailInputRef.current.value = ''
      }
      setDraft((current) => ({
        ...current,
        thumbnailUrl: generated,
      }))
    } catch {
      setThumbnailRenderError(true)
    } finally {
      setRenderingThumbnail(false)
    }
  }

  const handleClearCustomThumbnail = () => {
    setThumbnailFile(null)
    setIsCustomThumbnail(false)
    setThumbnailRenderError(false)
    if (thumbnailInputRef.current) {
      thumbnailInputRef.current.value = ''
    }
    setDraft((current) => ({
      ...current,
      thumbnailUrl: '',
    }))
  }

  const handleFormatJson = () => {
    const canvas = normalizeCanvas(
      draft.canvasText,
      draft.defaultName.trim() || draft.key || 'Untitled template',
    )
    if (!canvas) {
      setFieldErrors((current) => ({ ...current, canvas: content.form.invalidJson }))
      setJsonNote({ tone: 'error', text: content.form.invalidJson })
      return
    }
    setDraft((current) => ({
      ...current,
      canvasText: JSON.stringify(canvas, null, 2),
    }))
    setFieldErrors((current) => ({ ...current, canvas: undefined }))
    setJsonNote({ tone: 'success', text: content.form.formattedJson })
  }

  const handleValidateJson = () => {
    const canvas = normalizeCanvas(
      draft.canvasText,
      draft.defaultName.trim() || draft.key || 'Untitled template',
    )
    if (!canvas) {
      setFieldErrors((current) => ({ ...current, canvas: content.form.invalidJson }))
      setJsonNote({ tone: 'error', text: content.form.invalidJson })
      return
    }
    setFieldErrors((current) => ({ ...current, canvas: undefined }))
    setJsonNote({ tone: 'success', text: content.form.validJson })
  }

  const executeSave = async (options?: { skipAutoThumbnail?: boolean }): Promise<boolean> => {
    setThumbnailRenderError(false)
    setHasKeyConflict(false)

    // First validate fields and canvas BEFORE attempting thumbnail generation
    const precheck = await buildPayload(draft, thumbnailFile, content, {
      skipThumbnail: true,
    })
    if (precheck.firstErrorField || !precheck.payload) {
      setFieldErrors(precheck.fieldErrors)
      focusField(precheck.firstErrorField)
      return false
    }

    let overrideThumbnailUrl: string | null | undefined
    const shouldAutoRenderThumbnail =
      !options?.skipAutoThumbnail &&
      !thumbnailFile &&
      !isCustomThumbnail &&
      !draft.thumbnailUrl.trim() &&
      Boolean(parsedCanvas?.pages[0]?.elements.length)

    if (shouldAutoRenderThumbnail && parsedCanvas) {
      setRenderingThumbnail(true)
      try {
        const generated = await renderCanvasThumbnail(parsedCanvas)
        if (!generated) {
          setThumbnailRenderError(true)
          setRenderingThumbnail(false)
          return false
        }
        overrideThumbnailUrl = generated
      } catch {
        setThumbnailRenderError(true)
        setRenderingThumbnail(false)
        return false
      } finally {
        setRenderingThumbnail(false)
      }
    }

    const result = await buildPayload(draft, thumbnailFile, content, {
      overrideThumbnailUrl,
      skipThumbnail: options?.skipAutoThumbnail && !thumbnailFile && !isCustomThumbnail,
    })
    if (result.firstErrorField || !result.payload) {
      setFieldErrors(result.fieldErrors)
      focusField(result.firstErrorField)
      return false
    }

    try {
      if (isEditMode && presetId) {
        const updated = await updateMutation.mutateAsync(
          result.payload as UpdateAdminCvTemplatePresetPayload,
        )
        const nextDraft = createDraftFromPreset(updated, locale)
        const nextIsCustom = Boolean(isCustomThumbnail && updated.thumbnailUrl)
        setDraft(nextDraft)
        setThumbnailFile(null)
        setIsCustomThumbnail(nextIsCustom)
        setBaselineSnapshot(createDraftSnapshot(nextDraft, null, nextIsCustom))
        setFieldErrors({})
        toast.success(content.form.updateSuccess)
        return true
      }

      const created = await createMutation.mutateAsync(
        result.payload as CreateAdminCvTemplatePresetPayload,
      )
      const nextDraft = createDraftFromPreset(created, locale)
      const nextIsCustom = Boolean(isCustomThumbnail && created.thumbnailUrl)
      hydratedPresetIdRef.current = created.id
      setDraft(nextDraft)
      setKeyTouched(true)
      setHasKeyConflict(false)
      setThumbnailFile(null)
      setIsCustomThumbnail(nextIsCustom)
      setBaselineSnapshot(createDraftSnapshot(nextDraft, null, nextIsCustom))
      setFieldErrors({})
      toast.success(content.form.createSuccess)
      navGuard.runWithoutGuard(() => {
        navigate(`/admin/cv-templates/${created.id}/edit`, {
          replace: true,
          state: { returnTo: backTarget },
        })
      })
      return true
    } catch (error) {
      const code = getApiErrorCode(error)
      const isConflict =
        code === 'CV_TEMPLATE_PRESET.KEY_CONFLICT' ||
        (axios.isAxiosError(error) && error.response?.status === 409)

      if (isConflict) {
        setHasKeyConflict(true)
        setFieldErrors((current) => ({
          ...current,
          key: content.editor.fields.keyConflict,
        }))
        focusField('key')
        toast.error(content.editor.fields.keyConflict)
        return false
      }

      toast.error(`${content.form.saveError} (${code ?? 'COMMON.UNKNOWN_ERROR'})`)
      return false
    }
  }

  const handleLifecycleConfirm = async () => {
    const action = pendingLifecycle
    if (!action || !presetId) {
      return
    }

    if (action === 'save-and-publish') {
      const saved = await executeSave()
      if (!saved) {
        setPendingLifecycle(null)
        return
      }
      try {
        await publishMutation.mutateAsync()
        toast.success(content.actions.actionSuccess)
        setPendingLifecycle(null)
      } catch (error) {
        toast.error(
          `${content.form.actionError} (${getApiErrorCode(error) ?? 'COMMON.UNKNOWN_ERROR'})`,
        )
        setPendingLifecycle(null)
      }
      return
    }

    const mutation =
      action === 'publish'
        ? publishMutation
        : action === 'archive'
          ? archiveMutation
          : restoreMutation

    try {
      await mutation.mutateAsync()
      toast.success(content.actions.actionSuccess)
      setPendingLifecycle(null)
    } catch (error) {
      toast.error(
        `${content.form.actionError} (${getApiErrorCode(error) ?? 'COMMON.UNKNOWN_ERROR'})`,
      )
      setPendingLifecycle(null)
    }
  }

  const isMutating =
    createMutation.isPending ||
    updateMutation.isPending ||
    publishMutation.isPending ||
    archiveMutation.isPending ||
    restoreMutation.isPending ||
    isRenderingThumbnail

  if (isEditMode && detailQuery.isPending && !detailQuery.data) {
    return (
      <div className="admin-cv-editor-page">
        <LoadingSkeleton ariaLabel={content.form.loading} lines={10} />
      </div>
    )
  }

  if (isEditMode && ((detailQuery.isError && !detailQuery.data) || !detailQuery.data)) {
    const isNotFound =
      getApiErrorCode(detailQuery.error) === 'CV_TEMPLATE_PRESET.NOT_FOUND' ||
      (axios.isAxiosError(detailQuery.error) && detailQuery.error.response?.status === 404)

    return (
      <div className="admin-cv-editor-page">
        <div className="admin-cv-editor-error-wrap">
          <ErrorState
            actionLabel={isNotFound ? undefined : content.feedback.retry}
            description={
              isNotFound ? content.editor.notFoundDescription : content.editor.loadErrorDescription
            }
            onRetry={isNotFound ? undefined : () => void detailQuery.refetch()}
            title={isNotFound ? content.editor.notFoundTitle : content.editor.loadErrorTitle}
          />
          <Link className="admin-cv-editor-back-link" to={backTarget}>
            <ArrowLeft size={16} />
            <span>{content.editor.backToLibrary}</span>
          </Link>
        </div>
      </div>
    )
  }

  const preset = detailQuery.data
  const displayName =
    draft.defaultName.trim() ||
    draft.key.trim() ||
    (isEditMode ? content.form.editTitle : content.form.createTitle)
  const isPublished = preset?.status === 'PUBLISHED'
  const saveButtonLabel = isMutating
    ? content.editor.saving
    : isPublished
      ? content.editor.saveChanges
      : content.editor.saveDraft

  return (
    <div className="admin-cv-editor-page">
      <header className="admin-cv-editor-header">
        <div className="admin-cv-editor-header__left">
          <button
            className="admin-cv-editor-back-btn"
            onClick={() => navGuard.requestGuardedAction(() => navigate(backTarget))}
            type="button"
          >
            <ArrowLeft size={16} />
            <span>{content.editor.backToLibrary}</span>
          </button>

          <div className="admin-cv-editor-header__title-group">
            <h1>{displayName}</h1>
            <div className="admin-cv-editor-header__badges">
              {preset ? (
                <span
                  className={`admin-cv-template-status admin-cv-template-status--${preset.status.toLowerCase()}`}
                >
                  {statusLabel(content, preset.status)}
                </span>
              ) : (
                <span className="admin-cv-template-status admin-cv-template-status--draft">
                  {content.editor.newDraftBadge}
                </span>
              )}
              {isDirty ? (
                <span className="admin-cv-editor-dirty-pill">{content.editor.dirty.badge}</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="admin-cv-editor-header__actions">
          {isEditMode && preset ? (
            <>
              {preset.status === 'DRAFT' ? (
                <Button
                  disabled={isMutating}
                  onClick={() =>
                    setPendingLifecycle(isDirty ? 'save-and-publish' : 'publish')
                  }
                  size="sm"
                  variant="secondary"
                >
                  <CheckCircle2 size={15} />
                  <span>{content.editor.publish}</span>
                </Button>
              ) : null}
              {preset.status === 'ARCHIVED' ? (
                <Button
                  disabled={isMutating}
                  onClick={() => setPendingLifecycle('restore')}
                  size="sm"
                  variant="secondary"
                >
                  <Undo2 size={15} />
                  <span>{content.editor.restore}</span>
                </Button>
              ) : (
                <Button
                  disabled={isMutating}
                  onClick={() => setPendingLifecycle('archive')}
                  size="sm"
                  variant="ghost"
                >
                  <Archive size={15} />
                  <span>{content.editor.archive}</span>
                </Button>
              )}
            </>
          ) : null}

          <Button
            disabled={isMutating}
            form="admin-cv-editor-form"
            size="sm"
            type="submit"
            variant="primary"
          >
            {isMutating ? (
              <Loader2 className="animate-spin" size={15} />
            ) : (
              <Save size={15} />
            )}
            <span>{saveButtonLabel}</span>
          </Button>
        </div>
      </header>

      <div className="admin-cv-editor-mobile-tabs" role="tablist">
        <button
          aria-selected={mobileTab === 'form'}
          className={mobileTab === 'form' ? 'is-active' : undefined}
          onClick={() => setMobileTab('form')}
          role="tab"
          type="button"
        >
          <span>{content.editor.tabs.form}</span>
        </button>
        <button
          aria-selected={mobileTab === 'preview'}
          className={mobileTab === 'preview' ? 'is-active' : undefined}
          onClick={() => setMobileTab('preview')}
          role="tab"
          type="button"
        >
          <Eye size={15} />
          <span>{content.editor.tabs.preview}</span>
        </button>
      </div>

      <div className="admin-cv-editor-workspace">
        <form
          className={`admin-cv-editor-form${mobileTab === 'form' ? ' is-active-tab' : ''}`}
          id="admin-cv-editor-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void executeSave()
          }}
        >
          <SourcePickerPanel
            activeSource={activeSource}
            content={content}
            locale={locale}
            onApplyPdfCanvas={handleApplyPdfCanvas}
            onChangeSourceTab={setActiveSource}
            onSelectBlank={handleSelectBlank}
            onSelectStarter={handleSelectStarter}
            selectedStarter={selectedStarter}
          />

          <section className="admin-cv-editor-card">
            <div className="admin-cv-editor-card__head">
              <h2>{content.editor.sections.primaryTitle}</h2>
            </div>

            <div className="admin-cv-editor-fields">
              <label className="admin-cv-editor-field">
                <span>{content.form.defaultNameLabel} *</span>
                <input
                  aria-invalid={Boolean(fieldErrors.defaultName)}
                  onChange={(event) => {
                    const nextName = event.target.value
                    const shouldAutoUpdateKey = !isEditMode && !keyTouched
                    if (shouldAutoUpdateKey) {
                      setHasKeyConflict(false)
                    }
                    setFieldErrors((current) => ({
                      ...current,
                      defaultName: undefined,
                      ...(shouldAutoUpdateKey ? { key: undefined } : {}),
                    }))
                    setDraft((current) => ({
                      ...current,
                      defaultName: nextName,
                      ...(shouldAutoUpdateKey
                        ? { key: buildTemplateKey(nextName, keySuffixRef.current) }
                        : {}),
                    }))
                  }}
                  ref={defaultNameRef}
                  value={draft.defaultName}
                />
                {fieldErrors.defaultName ? (
                  <small className="admin-cv-editor-field__error" role="alert">
                    {fieldErrors.defaultName}
                  </small>
                ) : null}
              </label>

              <label className="admin-cv-editor-field">
                <span>{content.form.defaultDescriptionLabel} *</span>
                <textarea
                  aria-invalid={Boolean(fieldErrors.defaultDescription)}
                  onChange={(event) => {
                    setFieldErrors((current) => ({
                      ...current,
                      defaultDescription: undefined,
                    }))
                    setDraft((current) => ({
                      ...current,
                      defaultDescription: event.target.value,
                    }))
                  }}
                  ref={defaultDescriptionRef}
                  rows={3}
                  value={draft.defaultDescription}
                />
                {fieldErrors.defaultDescription ? (
                  <small className="admin-cv-editor-field__error" role="alert">
                    {fieldErrors.defaultDescription}
                  </small>
                ) : null}
              </label>

              <div className="admin-cv-editor-field" ref={categoriesRef}>
                <span>{content.form.categoryLabel} *</span>
                <div className="admin-cv-template-category-grid">
                  {CATEGORIES.map((item) => {
                    const active = draft.categories.includes(item)
                    return (
                      <label
                        className={`admin-cv-template-category${active ? ' is-active' : ''}`}
                        key={item}
                      >
                        <input
                          checked={active}
                          onChange={() => {
                            setFieldErrors((current) => ({
                              ...current,
                              categories: undefined,
                            }))
                            setDraft((current) => ({
                              ...current,
                              categories: active
                                ? current.categories.filter((c) => c !== item)
                                : [...current.categories, item],
                            }))
                          }}
                          type="checkbox"
                        />
                        <span>{categoryLabel(content, item)}</span>
                      </label>
                    )
                  })}
                </div>
                {fieldErrors.categories ? (
                  <small className="admin-cv-editor-field__error" role="alert">
                    {fieldErrors.categories}
                  </small>
                ) : null}
              </div>
            </div>
          </section>

          <details className="admin-cv-editor-disclosure">
            <summary>{content.editor.sections.translationsTitle}</summary>
            <div className="admin-cv-editor-disclosure__body">
              <p className="admin-cv-editor-hint">{content.form.optionalLocaleHint}</p>
              <div className="admin-cv-editor-locale-group">
                <h3>{content.form.nameGroup}</h3>
                <div className="admin-cv-editor-locale-grid">
                  {LOCALES.map((localeKey) => (
                    <label className="admin-cv-editor-field" key={localeKey}>
                      <span>{content.form.localeLabels[localeKey]}</span>
                      <input
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            name: { ...current.name, [localeKey]: event.target.value },
                          }))
                        }
                        value={draft.name[localeKey]}
                      />
                    </label>
                  ))}
                </div>
              </div>
              <div className="admin-cv-editor-locale-group">
                <h3>{content.form.descriptionGroup}</h3>
                <div className="admin-cv-editor-locale-grid">
                  {LOCALES.map((localeKey) => (
                    <label className="admin-cv-editor-field" key={localeKey}>
                      <span>{content.form.localeLabels[localeKey]}</span>
                      <textarea
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            description: {
                              ...current.description,
                              [localeKey]: event.target.value,
                            },
                          }))
                        }
                        rows={2}
                        value={draft.description[localeKey]}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </details>

          <details className="admin-cv-editor-disclosure">
            <summary>{content.editor.sections.appearanceTitle}</summary>
            <div className="admin-cv-editor-disclosure__body">
              <label className="admin-cv-editor-field">
                <span>{content.form.accentLabel}</span>
                <div className="admin-cv-template-color-field">
                  <input
                    aria-invalid={Boolean(fieldErrors.accent)}
                    className="admin-cv-template-color-input"
                    onChange={(event) => {
                      setFieldErrors((current) => ({ ...current, accent: undefined }))
                      setDraft((current) => ({ ...current, accent: event.target.value }))
                    }}
                    ref={accentRef}
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(draft.accent) ? draft.accent : '#2563eb'}
                  />
                  <div className="admin-cv-template-color-preview">
                    <span
                      aria-hidden="true"
                      className="admin-cv-template-color-preview__swatch"
                      style={{ backgroundColor: draft.accent }}
                    />
                    <strong>{draft.accent.toUpperCase()}</strong>
                  </div>
                </div>
                {fieldErrors.accent ? (
                  <small className="admin-cv-editor-field__error" role="alert">
                    {fieldErrors.accent}
                  </small>
                ) : null}
              </label>

              <div className="admin-cv-editor-thumbnail">
                <div className="admin-cv-editor-thumbnail__head">
                  <strong>{content.form.thumbnailUrlLabel}</strong>
                  <p>
                    {isCustomThumbnail || thumbnailFile
                      ? content.editor.thumbnail.customActive
                      : draft.thumbnailUrl.trim()
                        ? content.editor.thumbnail.autoGeneratedActive
                        : content.editor.thumbnail.autoHint}
                  </p>
                </div>

                <div className="admin-cv-editor-thumbnail__preview-row">
                  <div className="admin-cv-editor-thumbnail__box">
                    {displayedThumbnailUrl ? (
                      <img alt="" src={displayedThumbnailUrl} />
                    ) : (parsedCanvas ?? lastValidCanvas).pages[0]?.elements.length ? (
                      <CvTemplatePreview
                        canvas={parsedCanvas ?? lastValidCanvas}
                        fallbackWidth={72}
                      />
                    ) : (
                      <span>CV</span>
                    )}
                  </div>

                  <div className="admin-cv-editor-thumbnail__controls">
                    <input
                      accept="image/*"
                      hidden
                      onChange={handleThumbnailFileChange}
                      ref={thumbnailInputRef}
                      type="file"
                    />
                    <div className="admin-cv-editor-thumbnail__buttons">
                      <Button
                        onClick={() => thumbnailInputRef.current?.click()}
                        size="sm"
                        variant="secondary"
                      >
                        <Upload size={14} />
                        <span>{content.form.thumbnailUploadLabel}</span>
                      </Button>
                      <Button
                        disabled={isRenderingThumbnail || !hasCanvasElements}
                        onClick={() => void handleRegenerateThumbnail()}
                        size="sm"
                        variant="secondary"
                      >
                        {isRenderingThumbnail ? (
                          <Loader2 className="animate-spin" size={14} />
                        ) : (
                          <Sparkles size={14} />
                        )}
                        <span>
                          {isRenderingThumbnail
                            ? content.editor.thumbnail.regenerating
                            : content.editor.thumbnail.regenerate}
                        </span>
                      </Button>
                      {isCustomThumbnail || thumbnailFile ? (
                        <Button
                          onClick={handleClearCustomThumbnail}
                          size="sm"
                          variant="ghost"
                        >
                          <Trash2 size={14} />
                          <span>{content.editor.thumbnail.clearCustom}</span>
                        </Button>
                      ) : null}
                    </div>

                    <input
                      aria-label={content.form.thumbnailUrlLabel}
                      onChange={(event) => {
                        const value = event.target.value
                        setThumbnailFile(null)
                        setIsCustomThumbnail(Boolean(value.trim()))
                        setThumbnailRenderError(false)
                        setFieldErrors((current) => ({ ...current, thumbnail: undefined }))
                        setDraft((current) => ({ ...current, thumbnailUrl: value }))
                      }}
                      placeholder="https://..."
                      value={draft.thumbnailUrl}
                    />
                  </div>
                </div>

                {fieldErrors.thumbnail ? (
                  <small className="admin-cv-editor-field__error" role="alert">
                    {fieldErrors.thumbnail}
                  </small>
                ) : null}

                {thumbnailRenderError ? (
                  <div className="admin-cv-editor-thumbnail__error" role="alert">
                    <p>{content.editor.thumbnail.generateError}</p>
                    <div className="admin-cv-editor-thumbnail__error-actions">
                      <Button
                        onClick={() => void handleRegenerateThumbnail()}
                        size="sm"
                        variant="secondary"
                      >
                        <RefreshCw size={14} />
                        <span>{content.editor.thumbnail.retryThumbnail}</span>
                      </Button>
                      <Button
                        onClick={() => void executeSave({ skipAutoThumbnail: true })}
                        size="sm"
                        variant="primary"
                      >
                        <span>{content.editor.thumbnail.saveWithoutThumbnail}</span>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </details>

          <details
            className="admin-cv-editor-disclosure"
            onToggle={(event) => setConfigOpen(event.currentTarget.open)}
            open={isConfigOpen || Boolean(fieldErrors.key || fieldErrors.sortOrder)}
          >
            <summary>{content.editor.sections.configTitle}</summary>
            <div className="admin-cv-editor-disclosure__body">
              <div className="admin-cv-editor-config-grid">
                <div className="admin-cv-editor-field">
                  <label className="admin-cv-editor-field__label" htmlFor={keyInputId}>
                    {content.form.keyLabel} *
                  </label>
                  <div className="admin-cv-editor-key-row">
                    <input
                      aria-invalid={Boolean(fieldErrors.key)}
                      id={keyInputId}
                      onChange={(event) => {
                        setKeyTouched(true)
                        setHasKeyConflict(false)
                        setFieldErrors((current) => ({ ...current, key: undefined }))
                        setDraft((current) => ({ ...current, key: event.target.value }))
                      }}
                      placeholder={content.form.keyPlaceholder}
                      ref={keyRef}
                      value={draft.key}
                    />
                    <Button
                      disabled={isEditMode || isMutating}
                      onClick={handleRegenerateKey}
                      size="sm"
                      type="button"
                      variant="secondary"
                    >
                      <RefreshCw aria-hidden="true" size={14} />
                      <span>{content.form.regenerateKey}</span>
                    </Button>
                  </div>
                  <small className="admin-cv-editor-hint">{content.form.keyHint}</small>
                  {fieldErrors.key ? (
                    hasKeyConflict ? (
                      <div className="admin-cv-editor-key-conflict" role="alert">
                        <p>{fieldErrors.key}</p>
                        <Button
                          disabled={isMutating}
                          onClick={handleRegenerateKey}
                          size="sm"
                          type="button"
                          variant="secondary"
                        >
                          <RefreshCw aria-hidden="true" size={14} />
                          <span>{content.editor.fields.regenerateOnConflict}</span>
                        </Button>
                      </div>
                    ) : (
                      <small className="admin-cv-editor-field__error" role="alert">
                        {fieldErrors.key}
                      </small>
                    )
                  ) : null}
                </div>

                <label className="admin-cv-editor-field">
                  <span>{content.form.sortOrderLabel}</span>
                  <input
                    aria-invalid={Boolean(fieldErrors.sortOrder)}
                    inputMode="numeric"
                    onChange={(event) => {
                      setFieldErrors((current) => ({ ...current, sortOrder: undefined }))
                      setDraft((current) => ({ ...current, sortOrder: event.target.value }))
                    }}
                    ref={sortOrderRef}
                    type="number"
                    value={draft.sortOrder}
                  />
                  {fieldErrors.sortOrder ? (
                    <small className="admin-cv-editor-field__error" role="alert">
                      {fieldErrors.sortOrder}
                    </small>
                  ) : null}
                </label>
              </div>

              {preset ? (
                <dl className="admin-cv-editor-meta-list">
                  <div>
                    <dt>{content.editor.fields.versionLabel}</dt>
                    <dd>v{preset.version}</dd>
                  </div>
                  <div>
                    <dt>{content.editor.fields.statusLabel}</dt>
                    <dd>{statusLabel(content, preset.status)}</dd>
                  </div>
                  <div>
                    <dt>{content.editor.fields.updatedAtLabel}</dt>
                    <dd>{formatDate(preset.updatedAt, locale)}</dd>
                  </div>
                </dl>
              ) : null}
            </div>
          </details>

          <details
            className="admin-cv-editor-disclosure"
            onToggle={(event) => setJsonOpen(event.currentTarget.open)}
            open={isJsonOpen || Boolean(fieldErrors.canvas)}
          >
            <summary>{content.editor.sections.advancedTitle}</summary>
            <div className="admin-cv-editor-disclosure__body">
              <p className="admin-cv-editor-hint">{content.form.canvasJsonHint}</p>
              <div className="admin-cv-editor-json-actions">
                <Button onClick={handleFormatJson} size="sm" variant="secondary">
                  <FileJson size={14} />
                  <span>{content.form.formatJson}</span>
                </Button>
                <Button onClick={handleValidateJson} size="sm" variant="secondary">
                  <CheckCircle2 size={14} />
                  <span>{content.form.validateJson}</span>
                </Button>
              </div>
              <textarea
                aria-invalid={Boolean(fieldErrors.canvas)}
                aria-label={content.form.canvasJsonLabel}
                className="admin-cv-editor-json"
                onChange={(event) => {
                  setFieldErrors((current) => ({ ...current, canvas: undefined }))
                  setJsonNote(null)
                  setDraft((current) => ({ ...current, canvasText: event.target.value }))
                }}
                ref={canvasJsonRef}
                spellCheck={false}
                value={draft.canvasText}
              />
              {fieldErrors.canvas ? (
                <small className="admin-cv-editor-field__error" role="alert">
                  {fieldErrors.canvas}
                </small>
              ) : null}
              {jsonNote ? (
                <p
                  className={`admin-cv-editor-json-note admin-cv-editor-json-note--${jsonNote.tone}`}
                >
                  {jsonNote.text}
                </p>
              ) : null}
            </div>
          </details>
        </form>

        <div className={`admin-cv-editor-preview-pane${mobileTab === 'preview' ? ' is-active-tab' : ''}`}>
          <EditorCanvasPreview
            canvas={parsedCanvas ?? lastValidCanvas}
            content={content.editor}
            hasJsonError={hasJsonError}
          />
        </div>
      </div>

      <ConfirmModal
        cancelLabel={content.actions.cancel}
        confirmLabel={content.editor.source.switchConfirmAction}
        description={content.editor.source.switchConfirmDescription}
        isOpen={Boolean(pendingSourceOverride)}
        onCancel={() => setPendingSourceOverride(null)}
        onConfirm={() => void handleConfirmSourceOverride()}
        title={content.editor.source.switchConfirmTitle}
      />

      <ConfirmModal
        cancelLabel={content.editor.dirty.leaveCancel}
        confirmLabel={content.editor.dirty.leaveConfirm}
        description={content.editor.dirty.leaveDescription}
        isOpen={navGuard.isPromptOpen}
        onCancel={navGuard.cancelLeave}
        onConfirm={navGuard.confirmLeave}
        title={content.editor.dirty.leaveTitle}
      />

      <ConfirmModal
        cancelLabel={content.actions.cancel}
        confirmLabel={
          pendingLifecycle === 'save-and-publish'
            ? content.editor.lifecycle.saveAndPublishConfirm
            : pendingLifecycle
              ? content.actions[pendingLifecycle]
              : content.actions.publish
        }
        description={
          pendingLifecycle === 'save-and-publish'
            ? content.editor.lifecycle.saveAndPublishDescription.replace('{{name}}', displayName)
            : pendingLifecycle === 'publish'
              ? content.editor.lifecycle.publishConfirmDescription.replace('{{name}}', displayName)
              : pendingLifecycle === 'archive'
                ? content.editor.lifecycle.archiveConfirmDescription.replace('{{name}}', displayName)
                : pendingLifecycle === 'restore'
                  ? content.editor.lifecycle.restoreConfirmDescription.replace('{{name}}', displayName)
                  : ''
        }
        isOpen={Boolean(pendingLifecycle)}
        isPending={isMutating}
        onCancel={() => setPendingLifecycle(null)}
        onConfirm={() => void handleLifecycleConfirm()}
        title={
          pendingLifecycle === 'save-and-publish'
            ? content.editor.lifecycle.saveAndPublishTitle
            : pendingLifecycle === 'publish'
              ? content.editor.lifecycle.publishConfirmTitle
              : pendingLifecycle === 'archive'
                ? content.editor.lifecycle.archiveConfirmTitle
                : content.editor.lifecycle.restoreConfirmTitle
        }
      />
    </div>
  )
}

export default AdminCvTemplateEditorPage
