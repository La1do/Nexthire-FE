import type { AdminCvTemplatesTranslations } from '../../i18n/types'
import { genId, type CanvasDocument } from '../CvBuilderPage/canvas/canvas.types'
import { isValidTemplateKey } from './cvTemplateKey'
import { createBlankCanvas, type TemplateDraft } from './starterDrafts'
import type {
  AdminCvTemplatePreset,
  CreateAdminCvTemplatePresetPayload,
  CvTemplatePresetCategory,
  CvTemplatePresetStatus,
  CvTemplatePresetStatusFilter,
  UpdateAdminCvTemplatePresetPayload,
} from '../../types/cvTemplatePreset.types'

export const GALLERY_PAGE_SIZE = 12
export const ADMIN_CV_PDF_MAX_BYTES = 10 * 1024 * 1024
export const LOCALES = ['vi', 'en', 'ja'] as const
export const ACTIVE_STATUSES: Array<CvTemplatePresetStatusFilter> = ['all', 'DRAFT', 'PUBLISHED']
export const CATEGORIES: CvTemplatePresetCategory[] = ['it', 'marketing', 'sales', 'hr']

export type LocaleCode = (typeof LOCALES)[number]
export type TemplateView = 'active' | 'archive'

export type DraftFieldName =
  | 'key'
  | 'defaultName'
  | 'defaultDescription'
  | 'categories'
  | 'accent'
  | 'sortOrder'
  | 'thumbnail'
  | 'canvas'

export type DraftFieldErrors = Partial<Record<DraftFieldName, string>>

export type GallerySearchState = {
  view: TemplateView
  q: string
  status: CvTemplatePresetStatusFilter
  category: CvTemplatePresetCategory | 'all'
  page: number
}

export type LibraryEmptyKind =
  | 'no-templates'
  | 'no-matches'
  | 'archive-empty'
  | 'page-filtered-empty'

const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

export {
  buildTemplateKey,
  createTemplateKeySuffix,
  DEFAULT_TEMPLATE_KEY_PREFIX,
  extractTemplateKeySuffix,
  generateTemplateKey,
  isValidTemplateKey,
  slugifyTemplateKey,
  TEMPLATE_KEY_MAX_LENGTH,
  TEMPLATE_KEY_SUFFIX_LENGTH,
} from './cvTemplateKey'

export function localizedText(value: Record<LocaleCode, string>, locale: string) {
  return value[locale as LocaleCode] || value.vi || value.en || value.ja || ''
}

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_PATTERN.test(value.trim())
}

export function createDraftFromPreset(
  preset: AdminCvTemplatePreset,
  locale: string,
): TemplateDraft {
  const canvas = preset.canvas ?? createBlankCanvas(localizedText(preset.name, locale) || preset.key)
  return {
    key: preset.key,
    defaultName: localizedText(preset.name, locale),
    defaultDescription: localizedText(preset.description, locale),
    name: {
      vi: preset.name.vi || '',
      en: preset.name.en || '',
      ja: preset.name.ja || '',
    },
    description: {
      vi: preset.description.vi || '',
      en: preset.description.en || '',
      ja: preset.description.ja || '',
    },
    categories: [...preset.categories],
    accent: preset.accent || '#2563eb',
    thumbnailUrl: preset.thumbnailUrl || '',
    sortOrder: String(preset.sortOrder ?? 0),
    canvasText: JSON.stringify(canvas, null, 2),
  }
}

export function toLocaleInput(values: Record<LocaleCode, string>) {
  const input: Partial<Record<LocaleCode, string>> = {}
  for (const locale of LOCALES) {
    const value = values[locale].trim()
    if (value) {
      input[locale] = value
    }
  }
  return Object.keys(input).length > 0 ? input : undefined
}

export function parseOptionalInteger(value: string): { valid: boolean; value: number | undefined } {
  const trimmed = value.trim()
  if (!trimmed) {
    return { valid: true, value: undefined }
  }
  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed)) {
    return { valid: false, value: undefined }
  }
  return { valid: true, value: parsed }
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('FILE_READ_ERROR'))
    reader.readAsDataURL(file)
  })
}

export function normalizeCanvas(value: string, fallbackName: string): CanvasDocument | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    return null
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray((parsed as { pages?: unknown[] }).pages) ||
    (parsed as { pages: unknown[] }).pages.length === 0
  ) {
    return null
  }

  const document = parsed as Partial<CanvasDocument> & {
    pages: Array<Partial<CanvasDocument['pages'][number]> & { elements?: unknown }>
  }

  const hasInvalidPage = document.pages.some(
    (page) => !page || typeof page !== 'object' || Array.isArray(page),
  )
  if (hasInvalidPage) {
    return null
  }

  return {
    id: typeof document.id === 'string' && document.id.trim() ? document.id : genId('doc'),
    name: typeof document.name === 'string' && document.name.trim() ? document.name : fallbackName,
    pageSize:
      document.pageSize &&
      typeof document.pageSize.width === 'number' &&
      typeof document.pageSize.height === 'number'
        ? document.pageSize
        : { width: 794, height: 1123 },
    pages: document.pages.map((page, index) => ({
      id: typeof page.id === 'string' && page.id.trim() ? page.id : genId(`page-${index + 1}`),
      background:
        typeof page.background === 'string' && page.background.trim()
          ? page.background
          : '#ffffff',
      elements: Array.isArray(page.elements) ? page.elements : [],
    })),
  }
}

export function isThumbnailImageSrc(value: string) {
  return value.startsWith('data:image/') || value.startsWith('http://') || value.startsWith('https://')
}

export function getCanvasThumbnailUrl(canvas: CanvasDocument | null): string | null {
  for (const page of canvas?.pages ?? []) {
    const image = page.elements.find(
      (element) => element.type === 'image' && isThumbnailImageSrc(element.src),
    )
    if (image?.type === 'image') {
      return image.src
    }
  }

  return null
}

export function validateDraft(
  draft: TemplateDraft,
  content: AdminCvTemplatesTranslations,
): {
  fieldErrors: DraftFieldErrors
  firstErrorField: DraftFieldName | null
  canvas: CanvasDocument | null
  sortOrder: number | undefined
} {
  const fieldErrors: DraftFieldErrors = {}
  const defaultName = draft.defaultName.trim()
  const defaultDescription = draft.defaultDescription.trim()
  const key = draft.key.trim().toLowerCase()

  if (!defaultName) {
    fieldErrors.defaultName = content.editor.fields.defaultNameRequired
  }
  if (!defaultDescription) {
    fieldErrors.defaultDescription = content.editor.fields.defaultDescriptionRequired
  }
  if (draft.categories.length === 0) {
    fieldErrors.categories = content.form.categoriesRequired
  }

  const accent = draft.accent.trim()
  if (accent && !isValidHexColor(accent)) {
    fieldErrors.accent = content.editor.fields.accentInvalid
  }

  if (!isValidTemplateKey(key)) {
    fieldErrors.key = content.editor.fields.keyInvalid
  }

  const sortOrderResult = parseOptionalInteger(draft.sortOrder)
  if (!sortOrderResult.valid) {
    fieldErrors.sortOrder = content.editor.fields.sortOrderInvalid
  }

  const canvas = normalizeCanvas(draft.canvasText, defaultName || key || 'Untitled template')
  if (!canvas) {
    fieldErrors.canvas = content.form.invalidJson
  }

  const fieldOrder: DraftFieldName[] = [
    'defaultName',
    'defaultDescription',
    'categories',
    'accent',
    'key',
    'sortOrder',
    'thumbnail',
    'canvas',
  ]
  const firstErrorField = fieldOrder.find((field) => Boolean(fieldErrors[field])) ?? null

  return {
    fieldErrors,
    firstErrorField,
    canvas,
    sortOrder: sortOrderResult.value,
  }
}

export async function buildPayload(
  draft: TemplateDraft,
  thumbnailFile: File | null,
  content: AdminCvTemplatesTranslations,
  options?: {
    overrideThumbnailUrl?: string | null
    skipThumbnail?: boolean
  },
): Promise<{
  fieldErrors: DraftFieldErrors
  firstErrorField: DraftFieldName | null
  payload?: CreateAdminCvTemplatePresetPayload | UpdateAdminCvTemplatePresetPayload
}> {
  const validation = validateDraft(draft, content)
  if (validation.firstErrorField || !validation.canvas) {
    return {
      fieldErrors: validation.fieldErrors,
      firstErrorField: validation.firstErrorField,
    }
  }

  let thumbnailUrl = ''
  if (!options?.skipThumbnail) {
    if (options?.overrideThumbnailUrl !== undefined) {
      thumbnailUrl = (options.overrideThumbnailUrl ?? '').trim()
    } else if (thumbnailFile) {
      try {
        thumbnailUrl = await fileToDataUrl(thumbnailFile)
      } catch {
        return {
          fieldErrors: { thumbnail: content.form.thumbnailFileError },
          firstErrorField: 'thumbnail',
        }
      }
      if (!thumbnailUrl) {
        return {
          fieldErrors: { thumbnail: content.form.thumbnailFileError },
          firstErrorField: 'thumbnail',
        }
      }
    } else {
      thumbnailUrl = draft.thumbnailUrl.trim()
    }
  }

  const key = draft.key.trim().toLowerCase()
  const defaultName = draft.defaultName.trim()
  const defaultDescription = draft.defaultDescription.trim()
  const localizedNames = toLocaleInput(draft.name)
  const localizedDescriptions = toLocaleInput(draft.description)

  const payload: CreateAdminCvTemplatePresetPayload = {
    key,
    defaultName,
    defaultDescription,
    categories: draft.categories,
    canvas: validation.canvas,
    ...(localizedNames ? { name: localizedNames } : {}),
    ...(localizedDescriptions ? { description: localizedDescriptions } : {}),
    ...(draft.accent.trim() ? { accent: draft.accent.trim() } : {}),
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    ...(validation.sortOrder === undefined ? {} : { sortOrder: validation.sortOrder }),
  }

  return {
    fieldErrors: {},
    firstErrorField: null,
    payload,
  }
}

export function createDraftSnapshot(
  draft: TemplateDraft,
  thumbnailFile: File | null,
  isCustomThumbnail: boolean,
): string {
  return JSON.stringify({
    key: draft.key.trim().toLowerCase(),
    defaultName: draft.defaultName,
    defaultDescription: draft.defaultDescription,
    name: draft.name,
    description: draft.description,
    categories: [...draft.categories].sort(),
    accent: draft.accent.trim().toLowerCase(),
    thumbnailUrl: draft.thumbnailUrl.trim(),
    sortOrder: draft.sortOrder.trim(),
    canvasText: draft.canvasText,
    thumbnailFileKey: thumbnailFile
      ? `${thumbnailFile.name}:${thumbnailFile.size}:${thumbnailFile.lastModified}`
      : null,
    isCustomThumbnail,
  })
}

export function resolveLibraryEmptyState(params: {
  rowsLength: number
  total: number
  view: TemplateView
  hasActiveFilters: boolean
}): LibraryEmptyKind | null {
  if (params.rowsLength > 0) {
    return null
  }
  if (params.view === 'archive') {
    return params.hasActiveFilters ? 'no-matches' : 'archive-empty'
  }
  if (params.hasActiveFilters) {
    return 'no-matches'
  }
  if (params.total > 0) {
    return 'page-filtered-empty'
  }
  return 'no-templates'
}

export function parseGallerySearchParams(searchParams: URLSearchParams): GallerySearchState {
  const rawView = searchParams.get('view')
  const view: TemplateView = rawView === 'archive' ? 'archive' : 'active'

  const q = searchParams.get('q') ?? ''

  const rawStatus = searchParams.get('status')
  const status: CvTemplatePresetStatusFilter =
    view === 'active' && (rawStatus === 'DRAFT' || rawStatus === 'PUBLISHED')
      ? rawStatus
      : 'all'

  const rawCategory = searchParams.get('category')
  const category: CvTemplatePresetCategory | 'all' =
    rawCategory && CATEGORIES.includes(rawCategory as CvTemplatePresetCategory)
      ? (rawCategory as CvTemplatePresetCategory)
      : 'all'

  const rawPage = Number(searchParams.get('page') ?? '1')
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1

  return { view, q, status, category, page }
}

export function buildGallerySearchParams(state: GallerySearchState): URLSearchParams {
  const next = new URLSearchParams()
  if (state.view === 'archive') {
    next.set('view', 'archive')
  }
  if (state.q.trim()) {
    next.set('q', state.q.trim())
  }
  if (state.view === 'active' && state.status !== 'all') {
    next.set('status', state.status)
  }
  if (state.category !== 'all') {
    next.set('category', state.category)
  }
  if (state.page > 1) {
    next.set('page', String(state.page))
  }
  return next
}

export function validatePdfImportFile(
  file: File,
  content: AdminCvTemplatesTranslations['aiImport'],
): string | null {
  const isPdfMime = file.type === 'application/pdf'
  const isPdfName = file.name.toLowerCase().endsWith('.pdf')
  if (!isPdfMime && !isPdfName) {
    return content.invalidFileType
  }
  if (file.size > ADMIN_CV_PDF_MAX_BYTES) {
    return content.fileTooLarge
  }
  return null
}

export function formatDate(value: string, locale?: string) {
  try {
    return new Intl.DateTimeFormat(locale || undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return value
  }
}

export function statusLabel(content: AdminCvTemplatesTranslations, status: CvTemplatePresetStatus) {
  return content.statuses[status.toLowerCase() as 'draft' | 'published' | 'archived']
}

export function categoryLabel(
  content: AdminCvTemplatesTranslations,
  category: CvTemplatePresetCategory,
) {
  return content.categories[category]
}
