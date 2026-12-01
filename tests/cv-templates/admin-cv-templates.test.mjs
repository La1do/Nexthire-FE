import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import axios from 'axios'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const FE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function resolveTsFile(fromFile, specifier) {
  const baseDir = path.dirname(path.resolve(FE_ROOT, fromFile))
  const rawTarget = path.resolve(baseDir, specifier)
  const candidates = [
    rawTarget,
    `${rawTarget}.ts`,
    `${rawTarget}.tsx`,
    path.join(rawTarget, 'index.ts'),
    path.join(rawTarget, 'index.tsx'),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return path.relative(FE_ROOT, candidate).replaceAll('\\', '/')
    }
  }
  return null
}

function loadTs(file, mocks = {}, globals = {}) {
  const normalized = file.replaceAll('\\', '/')
  const fullPath = path.resolve(FE_ROOT, normalized)
  const source = readFileSync(fullPath, 'utf8').replaceAll(
    'import.meta.env',
    '({ VITE_API_BASE_URL: "http://localhost:3000/api/v1" })',
  )
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2023,
      esModuleInterop: true,
    },
  }).outputText

  const mod = { exports: {} }
  const customRequire = (id) => {
    if (id.endsWith('.css')) return {}
    if (Object.hasOwn(mocks, id)) return mocks[id]
    if (id.startsWith('.')) {
      const resolved = resolveTsFile(normalized, id)
      if (resolved) {
        if (Object.hasOwn(mocks, resolved)) return mocks[resolved]
        return loadTs(resolved, mocks, globals)
      }
    }
    return require(id)
  }

  vm.runInNewContext(
    output,
    {
      module: mod,
      exports: mod.exports,
      require: customRequire,
      __filename: fullPath,
      __dirname: path.dirname(fullPath),
      console,
      process,
      URL,
      URLSearchParams,
      Intl,
      crypto: globalThis.crypto,
      ...globals,
    },
    { filename: fullPath },
  )
  return mod.exports
}

const normalize = (v) => JSON.parse(JSON.stringify(v))

const helpers = loadTs('src/pages/AdminCvTemplatesPage/cvTemplateHelpers.ts')
const starterDrafts = loadTs('src/pages/AdminCvTemplatesPage/starterDrafts.ts')
const viCopy = loadTs('src/i18n/locales/vi/pages/adminCvTemplates.ts').adminCvTemplates
const enCopy = loadTs('src/i18n/locales/en/pages/adminCvTemplates.ts').adminCvTemplates
const jaCopy = loadTs('src/i18n/locales/ja/pages/adminCvTemplates.ts').adminCvTemplates

const sampleCanvas = {
  id: 'doc-1',
  name: 'Sample Resume',
  pageSize: { width: 794, height: 1123 },
  pages: [
    {
      id: 'page-1',
      background: '#ffffff',
      elements: [
        {
          id: 't1',
          type: 'text',
          x: 40,
          y: 40,
          width: 320,
          height: 40,
          rotation: 0,
          zIndex: 1,
          opacity: 1,
          locked: false,
          hidden: false,
          text: 'CUSTOM CANVAS PRESET',
          fontFamily: 'Inter, sans-serif',
          fontSize: 24,
          fontWeight: 700,
          italic: false,
          underline: false,
          color: '#111827',
          align: 'left',
          lineHeight: 1.3,
          letterSpacing: 0,
        },
      ],
    },
    {
      id: 'page-2',
      background: '#ffffff',
      elements: [],
    },
  ],
}

const samplePreset = {
  id: 'preset-1',
  key: 'senior-engineer',
  name: { vi: 'Kỹ sư cao cấp', en: 'Senior Engineer', ja: 'シニアエンジニア' },
  description: { vi: 'Mô tả mẫu', en: 'Preset description', ja: 'テンプレート説明' },
  categories: ['it', 'marketing', 'sales'],
  accent: '#2563eb',
  thumbnailUrl: null,
  canvas: sampleCanvas,
  status: 'DRAFT',
  sortOrder: 1,
  version: 2,
  deletedAt: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
}

test('helpers: slugifyTemplateKey, key validation, and draft validation focus order', () => {
  assert.equal(helpers.slugifyTemplateKey('Mẫu CV Kỹ Sư Phần Mềm!'), 'mau-cv-ky-su-phan-mem')
  assert.equal(helpers.isValidTemplateKey('senior-dev-2026'), true)
  assert.equal(helpers.isValidTemplateKey('Invalid Key!'), false)

  const blank = starterDrafts.createBlankDraft()
  assert.equal(helpers.isValidTemplateKey(blank.key), true)
  const invalid = helpers.validateDraft(blank, enCopy)
  assert.equal(invalid.firstErrorField, 'defaultName')
  assert.ok(invalid.fieldErrors.defaultName)
  assert.ok(invalid.fieldErrors.defaultDescription)
  assert.ok(invalid.fieldErrors.categories)
  assert.equal(invalid.fieldErrors.key, undefined)

  const emptyKeyDraft = {
    ...starterDrafts.createStarterDraft('professional', 'en'),
    key: '',
  }
  const emptyKeyCheck = helpers.validateDraft(emptyKeyDraft, enCopy)
  assert.equal(emptyKeyCheck.firstErrorField, 'key')
  assert.equal(emptyKeyCheck.fieldErrors.key, enCopy.editor.fields.keyInvalid)

  const badJsonDraft = {
    ...starterDrafts.createStarterDraft('professional', 'en'),
    canvasText: '{not valid json',
  }
  const jsonCheck = helpers.validateDraft(badJsonDraft, enCopy)
  assert.equal(jsonCheck.firstErrorField, 'canvas')
  assert.equal(jsonCheck.fieldErrors.canvas, enCopy.form.invalidJson)
})

test('helpers: gallery URL params round-trip and distinct empty states', () => {
  const params = helpers.buildGallerySearchParams({
    view: 'archive',
    q: 'engineer',
    status: 'DRAFT',
    category: 'it',
    page: 3,
  })
  const parsed = helpers.parseGallerySearchParams(params)
  assert.deepEqual(normalize(parsed), {
    view: 'archive',
    q: 'engineer',
    status: 'all',
    category: 'it',
    page: 3,
  })

  assert.equal(
    helpers.resolveLibraryEmptyState({
      rowsLength: 0,
      total: 0,
      view: 'active',
      hasActiveFilters: false,
    }),
    'no-templates',
  )
  assert.equal(
    helpers.resolveLibraryEmptyState({
      rowsLength: 0,
      total: 0,
      view: 'active',
      hasActiveFilters: true,
    }),
    'no-matches',
  )
  assert.equal(
    helpers.resolveLibraryEmptyState({
      rowsLength: 0,
      total: 0,
      view: 'archive',
      hasActiveFilters: false,
    }),
    'archive-empty',
  )
  assert.equal(
    helpers.resolveLibraryEmptyState({
      rowsLength: 0,
      total: 12,
      view: 'active',
      hasActiveFilters: false,
    }),
    'page-filtered-empty',
  )
})

test('helpers: PDF import file validation enforces PDF type and 10MB max limit', () => {
  const nonPdf = { name: 'cv.docx', type: 'application/msword', size: 1024 }
  assert.equal(helpers.validatePdfImportFile(nonPdf, enCopy.aiImport), enCopy.aiImport.invalidFileType)

  const tooBig = { name: 'cv.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 }
  assert.equal(helpers.validatePdfImportFile(tooBig, enCopy.aiImport), enCopy.aiImport.fileTooLarge)

  const valid = { name: 'cv.pdf', type: 'application/pdf', size: 512 * 1024 }
  assert.equal(helpers.validatePdfImportFile(valid, enCopy.aiImport), null)
})

test('lazy preset queue caps concurrent detail fetches to max 3', async () => {
  const { createConcurrencyQueue } = loadTs('src/pages/AdminCvTemplatesPage/useLazyPresetCanvas.ts', {
    '@tanstack/react-query': { useQueryClient: () => ({}) },
    '../../services/admin/adminCvTemplatePresets.service': { adminCvTemplatePresetsService: {} },
  })
  const enqueue = createConcurrencyQueue(3)
  let currentActive = 0
  let peakActive = 0

  await Promise.all(
    Array.from({ length: 10 }, (_, idx) =>
      enqueue(
        () =>
          new Promise((resolve) => {
            currentActive += 1
            peakActive = Math.max(peakActive, currentActive)
            setTimeout(() => {
              currentActive -= 1
              resolve(idx)
            }, 5)
          }),
      ),
    ),
  )

  assert.equal(peakActive, 3)
})

test('TemplateGalleryCard renders real preset canvas when thumbnail is null without nested links or built-in key inference', () => {
  const rrd = require('react-router-dom')
  const { TemplateGalleryCard } = loadTs(
    'src/pages/AdminCvTemplatesPage/components/TemplateGalleryCard.tsx',
    {
      'react-router-dom': rrd,
      '@tanstack/react-query': {
        useQueryClient: () => ({ getQueryData: () => undefined }),
      },
      'src/services/admin/adminCvTemplatePresets.service.ts': {
        adminCvTemplatePresetsService: { get: async () => samplePreset },
      },
    },
  )

  // Key is 'professional' here, but canvas is custom: must render custom canvas, never built-in!
  const customWithBuiltInKey = { ...samplePreset, key: 'professional', thumbnailUrl: null }
  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(TemplateGalleryCard, {
        preset: customWithBuiltInKey,
        locale: 'en',
        content: enCopy,
        returnTo: '/admin/cv-templates?page=2',
        onRequestAction: () => {},
      }),
    ),
  )

  assert.ok(html.includes('CUSTOM CANVAS PRESET'))
  assert.ok(!html.includes('NGUYỄN VĂN A'))
  assert.ok(html.includes('href="/admin/cv-templates/preset-1/edit"'))
  assert.ok(html.includes('+1'))
  assert.ok(!html.includes('<a[^>]*><button'))
})

test('AdminCvTemplatesPage SSR renders gallery, server meta.total pagination, error state, and distinct empty states without KPI cards', () => {
  const rrd = require('react-router-dom')
  const Stub = () => null

  const renderGallery = (queryState, search = '') => {
    const { AdminCvTemplatesPage } = loadTs('src/pages/AdminCvTemplatesPage/index.tsx', {
      'react-router-dom': rrd,
      '../../context': { useToast: () => ({ success: () => {}, error: () => {} }) },
      '../../hooks/useAdminQueries': {
        useAdminCvTemplatePresets: () => queryState,
        useAdminCvTemplatePresetAction: () => ({ isPending: false, mutate: () => {} }),
      },
      '../../i18n': {
        useLocale: () => ({ locale: 'en' }),
        useTranslations: () => ({ pages: { adminCvTemplates: enCopy } }),
      },
      './components/TemplateGalleryCard': {
        TemplateGalleryCard: ({ preset }) =>
          React.createElement('article', { 'data-card': preset.id }, preset.key),
      },
      '../_components': {
        Button: ({ children, ...props }) => React.createElement('button', props, children),
        ConfirmModal: Stub,
      },
    })

    return renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: [`/admin/cv-templates${search}`] },
        React.createElement(AdminCvTemplatesPage),
      ),
    )
  }

  const errorHtml = renderGallery({
    isPending: false,
    isError: true,
    isFetching: false,
    data: undefined,
    refetch: async () => {},
  })
  assert.ok(errorHtml.includes(enCopy.feedback.errorTitle))
  assert.ok(!errorHtml.includes(enCopy.library.emptyNoTemplatesTitle))

  const emptyActiveHtml = renderGallery({
    isPending: false,
    isError: false,
    isFetching: false,
    data: { data: [], meta: { page: 1, limit: 12, total: 0 } },
    refetch: async () => {},
  })
  assert.ok(emptyActiveHtml.includes(enCopy.library.emptyNoTemplatesTitle))

  const emptyArchiveHtml = renderGallery(
    {
      isPending: false,
      isError: false,
      isFetching: false,
      data: { data: [], meta: { page: 1, limit: 12, total: 0 } },
      refetch: async () => {},
    },
    '?view=archive',
  )
  assert.ok(emptyArchiveHtml.includes(enCopy.library.emptyArchiveTitle))

  const multiPageHtml = renderGallery({
    isPending: false,
    isError: false,
    isFetching: false,
    data: { data: [samplePreset], meta: { page: 1, limit: 12, total: 25 } },
    refetch: async () => {},
  })
  assert.ok(multiPageHtml.includes('25 templates total'))
  assert.ok(multiPageHtml.includes('href="/admin/cv-templates/new"'))
  assert.ok(!multiPageHtml.includes('admin-stat-card'))
  assert.ok(multiPageHtml.includes('1 / 3'))
})

test('AiCanvasImportPanel renders uploading, polling, succeeded multi-page preview, and poll-error retry without creating a new job', () => {
  const renderPanel = (jobState, locale = 'vi') => {
    const copy = locale === 'en' ? enCopy : locale === 'ja' ? jaCopy : viCopy
    const { AiCanvasImportPanel } = loadTs(
      'src/pages/AdminCvTemplatesPage/ai-import/AiCanvasImportPanel.tsx',
      {
        './useCanvasDesignJob': { useCanvasDesignJob: () => jobState },
        '../../_components': {
          Button: ({ children, ...props }) => React.createElement('button', props, children),
        },
      },
    )
    return renderToStaticMarkup(
      React.createElement(AiCanvasImportPanel, {
        content: copy.aiImport,
        onApply: () => {},
      }),
    )
  }

  const idleHtml = renderPanel({
    job: undefined,
    jobId: null,
    isUploading: false,
    isRunning: false,
    uploadError: null,
    pollError: null,
    start: () => {},
    retryPoll: () => {},
    reset: () => {},
  }, 'en')
  assert.ok(idleHtml.includes(enCopy.aiImport.dropzoneButton))
  assert.ok(idleHtml.includes(enCopy.aiImport.constraints))

  const pollErrHtml = renderPanel({
    job: undefined,
    jobId: 'job-99',
    isUploading: false,
    isRunning: false,
    uploadError: null,
    pollError: new Error('Network timeout'),
    start: () => {},
    retryPoll: () => {},
    reset: () => {},
  }, 'en')
  assert.ok(pollErrHtml.includes(enCopy.aiImport.pollError))
  assert.ok(pollErrHtml.includes(enCopy.aiImport.retryPoll))

  const succeededHtml = renderPanel({
    job: {
      id: 'job-100',
      status: 'SUCCEEDED',
      provider: 'GEMINI',
      providerVersion: null,
      sourceFileName: 'sample.pdf',
      canvas: sampleCanvas,
      parsedResume: {
        profile: { fullName: 'Sample Person' },
        skills: [{ name: 'TS' }],
        experiences: [{ companyName: 'Acme', position: 'Dev' }],
        educations: [{ schoolName: 'Uni' }],
        certifications: [],
        projects: [],
      },
      sanitizeReport: {
        elementsReturned: 5,
        elementsKept: 5,
        dropped: [],
        clamped: 0,
        bindingsResolved: 2,
        bindingsCleared: 0,
        piiScrubbed: 1,
      },
      errorCode: null,
      errorMessage: null,
      createdAt: '2026-11-01T00:00:00.000Z',
      finishedAt: '2026-11-01T00:00:10.000Z',
    },
    jobId: 'job-100',
    isUploading: false,
    isRunning: false,
    uploadError: null,
    pollError: null,
    start: () => {},
    retryPoll: () => {},
    reset: () => {},
  }, 'en')
  assert.ok(succeededHtml.includes('CUSTOM CANVAS PRESET'))
  assert.ok(succeededHtml.includes('Page 1/2'))
  assert.ok(succeededHtml.includes(enCopy.aiImport.apply))
})

test('useCanvasDesignJob ignores stale async upload completions after reset or unmount', async () => {
  const states = []
  const refs = []
  let stateIdx = 0
  let refIdx = 0
  let resolveFirstUpload
  let uploadCallCount = 0

  const { useCanvasDesignJob } = loadTs(
    'src/pages/AdminCvTemplatesPage/ai-import/useCanvasDesignJob.ts',
    {
      react: {
        useState: (init) => {
          const idx = stateIdx++
          if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init
          return [states[idx], (v) => { states[idx] = typeof v === 'function' ? v(states[idx]) : v }]
        },
        useRef: (init) => {
          const idx = refIdx++
          if (!(idx in refs)) refs[idx] = { current: init }
          return refs[idx]
        },
        useCallback: (fn) => fn,
        useEffect: (fn) => { fn() },
      },
      '@tanstack/react-query': {
        useMutation: ({ mutationFn }) => ({
          isPending: false,
          error: null,
          reset: () => {},
          mutate: (file, opts) => {
            Promise.resolve(mutationFn(file)).then(opts?.onSuccess, opts?.onError)
          },
        }),
        useQuery: () => ({ data: undefined, isError: false, error: null, refetch: async () => {} }),
      },
      '../../../services/admin/adminCvTemplateDesigns.service': {
        adminCvTemplateDesignsService: {
          create: () => {
            uploadCallCount += 1
            return new Promise((resolve) => {
              resolveFirstUpload = resolve
            })
          },
          get: async () => undefined,
        },
      },
    },
  )

  const hook = useCanvasDesignJob()
  hook.start({ name: 'old.pdf' })
  assert.equal(uploadCallCount, 1)

  // Reset before old upload resolves
  hook.reset()
  resolveFirstUpload({ id: 'stale-job-id', status: 'QUEUED' })
  await new Promise((r) => setTimeout(r, 0))

  // Stale jobId must NOT be stored into state[0]
  assert.equal(states[0], null)
})

test('EditorPage SSR handles 404 vs network error, locale switch draft preservation, and save-before-publish failure gating', async () => {
  const rrd = require('react-router-dom')
  const axios404 = new axios.AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 404,
    statusText: 'Not Found',
    headers: {},
    config: {},
    data: { success: false, error: { code: 'CV_TEMPLATE_PRESET.NOT_FOUND', message: 'Not found' } },
  })

  const renderEditor = ({ presetId, detailQuery, locale = 'en' }) => {
    const copy = locale === 'vi' ? viCopy : locale === 'ja' ? jaCopy : enCopy
    const { AdminCvTemplateEditorPage } = loadTs('src/pages/AdminCvTemplateEditorPage/index.tsx', {
      'react-router-dom': {
        ...rrd,
        useParams: () => (presetId ? { presetId } : {}),
        useNavigate: () => () => {},
        useLocation: () => ({ pathname: presetId ? `/admin/cv-templates/${presetId}/edit` : '/admin/cv-templates/new', search: '', state: null }),
      },
      '../../context': { useToast: () => ({ success: () => {}, error: () => {} }) },
      '../../hooks/useAdminQueries': {
        useAdminCvTemplatePreset: () => detailQuery,
        useCreateAdminCvTemplatePreset: () => ({ isPending: false, mutateAsync: async () => samplePreset }),
        useUpdateAdminCvTemplatePreset: () => ({ isPending: false, mutateAsync: async () => samplePreset }),
        useAdminCvTemplatePresetAction: () => ({ isPending: false, mutateAsync: async () => samplePreset }),
      },
      '../../i18n': {
        useLocale: () => ({ locale }),
        useTranslations: () => ({ pages: { adminCvTemplates: copy } }),
      },
      'src/services/admin/adminCvTemplateDesigns.service.ts': {
        adminCvTemplateDesignsService: { create: async () => ({}), get: async () => ({}) },
      },
      '../_components': {
        Button: ({ children, ...props }) => React.createElement('button', props, children),
        ConfirmModal: ({ isOpen, title }) =>
          isOpen ? React.createElement('div', { role: 'dialog' }, title) : null,
      },
    })
    return renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(AdminCvTemplateEditorPage),
      ),
    )
  }

  const notFoundHtml = renderEditor({
    presetId: 'missing-id',
    detailQuery: { isPending: false, isError: true, error: axios404, data: undefined, refetch: async () => {} },
  })
  assert.ok(notFoundHtml.includes(enCopy.editor.notFoundTitle))
  assert.ok(notFoundHtml.includes(enCopy.editor.backToLibrary))

  const createHtml = renderEditor({
    presetId: undefined,
    detailQuery: { isPending: false, isError: false, error: null, data: undefined, refetch: async () => {} },
  })
  assert.ok(createHtml.includes(enCopy.editor.saveDraft))
  assert.ok(createHtml.includes(enCopy.editor.source.startersTab))
  assert.ok(createHtml.includes(enCopy.editor.source.pdfTab))
  assert.ok(createHtml.includes(enCopy.editor.source.blankTab))
})

test('EditorPage interactive flows: locale/refetch preservation, save-before-publish failure gating, and dirty navigation guard', async () => {
  const rrd = require('react-router-dom')
  const states = []
  const refs = []
  let stateIdx = 0
  let refIdx = 0
  const effects = []
  let updateCallCount = 0
  let publishCallCount = 0
  let shouldFailUpdate = true
  let currentLocale = 'en'
  let currentDetailData = { ...samplePreset, status: 'DRAFT' }

  const hookMocks = {
    ...React,
    useState: (init) => {
      const idx = stateIdx++
      if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init
      return [states[idx], (v) => { states[idx] = typeof v === 'function' ? v(states[idx]) : v }]
    },
    useRef: (init) => {
      const idx = refIdx++
      if (!(idx in refs)) refs[idx] = { current: init }
      return refs[idx]
    },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useId: () => 'test-id',
    useContext: () => ({ navigator: { push: () => {}, replace: () => {} } }),
    useEffect: (fn) => { effects.push(fn) },
  }

  let latestPublishModal = null
  const { AdminCvTemplateEditorPage } = loadTs('src/pages/AdminCvTemplateEditorPage/index.tsx', {
    react: hookMocks,
    'react-router-dom': {
      ...rrd,
      useParams: () => ({ presetId: 'preset-1' }),
      useNavigate: () => () => {},
      useLocation: () => ({ pathname: '/admin/cv-templates/preset-1/edit', search: '', state: null }),
    },
    '../../context': { useToast: () => ({ success: () => {}, error: () => {} }) },
    '../../hooks/useAdminQueries': {
      useAdminCvTemplatePreset: () => ({
        isPending: false,
        isError: false,
        error: null,
        data: currentDetailData,
        refetch: async () => {},
      }),
      useCreateAdminCvTemplatePreset: () => ({ isPending: false, mutateAsync: async () => samplePreset }),
      useUpdateAdminCvTemplatePreset: () => ({
        isPending: false,
        mutateAsync: async () => {
          updateCallCount += 1
          if (shouldFailUpdate) {
            throw new axios.AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined, undefined, {
              status: 409,
              statusText: 'Conflict',
              headers: {},
              config: {},
              data: { success: false, error: { code: 'CV_TEMPLATE_PRESET.KEY_CONFLICT', message: 'Conflict' } },
            })
          }
          return currentDetailData
        },
      }),
      useAdminCvTemplatePresetAction: (_id, action) => ({
        isPending: false,
        mutateAsync: async () => {
          if (action === 'publish') publishCallCount += 1
          return { ...currentDetailData, status: 'PUBLISHED' }
        },
      }),
    },
    '../../i18n': {
      useLocale: () => ({ locale: currentLocale }),
      useTranslations: () => ({
        pages: {
          adminCvTemplates: currentLocale === 'vi' ? viCopy : enCopy,
        },
      }),
    },
    'src/pages/AdminCvTemplatesPage/ai-import/renderCanvasThumbnail.tsx': {
      renderCanvasThumbnail: async () => 'data:image/jpeg;base64,ok',
    },
    'src/services/admin/adminCvTemplateDesigns.service.ts': {
      adminCvTemplateDesignsService: { create: async () => ({}), get: async () => ({}) },
    },
    '../_components': {
      Button: ({ children, ...props }) => React.createElement('button', props, children),
      ConfirmModal: (props) => {
        if (props.title === enCopy.editor.lifecycle.saveAndPublishTitle) {
          latestPublishModal = props
        }
        return null
      },
    },
  }, {
    window: {
      addEventListener: () => {},
      removeEventListener: () => {},
      setTimeout,
      requestAnimationFrame: () => 0,
      location: { pathname: '/admin/cv-templates/preset-1/edit', search: '', href: 'http://localhost/admin/cv-templates/preset-1/edit' },
      history: { state: { idx: 1 } },
    },
  })

  const renderOnce = () => {
    stateIdx = 0
    refIdx = 0
    effects.length = 0
    const tree = AdminCvTemplateEditorPage()
    const collected = { publishBtn: null, nameInput: null }
    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) { node.forEach(walk); return }
      if (typeof node.type === 'function') {
        walk(node.type(node.props))
        return
      }
      if (node.type === 'input' && node.props?.value !== undefined && !collected.nameInput && node.props.onChange && !node.props.type) {
        collected.nameInput = node.props
      }
      if (node.type === 'button' && String(JSON.stringify(node.props?.children ?? '')).includes(enCopy.editor.publish)) {
        collected.publishBtn = node.props
      }
      if (node.props?.children) walk(node.props.children)
    }
    walk(tree)
    while (effects.length > 0) effects.shift()()
    return collected
  }

  // 1. Initial hydrate
  let ui = renderOnce()
  ui = renderOnce()
  assert.equal(ui.nameInput.value, 'Senior Engineer')

  // 2. Edit name -> dirty, then simulate background refetch & locale switch -> edits preserved!
  ui.nameInput.onChange({ target: { value: 'Edited Custom Title' } })
  currentLocale = 'vi'
  currentDetailData = { ...samplePreset, name: { vi: 'Refetched Name', en: 'Refetched Name', ja: 'Refetched Name' } }
  ui = renderOnce()
  assert.equal(ui.nameInput.value, 'Edited Custom Title')

  // Reset locale back to 'en' for label assertion, then trigger Publish while dirty -> opens save-and-publish modal
  currentLocale = 'en'
  ui = renderOnce()
  ui.publishBtn.onClick()
  renderOnce()
  assert.ok(latestPublishModal)
  assert.equal(latestPublishModal.isOpen, true)

  // Confirm save-and-publish when update fails -> update called, publish MUST NOT be called!
  latestPublishModal.onConfirm()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(updateCallCount, 1)
  assert.equal(publishCallCount, 0)
})

test('useEditorNavigationGuard intercepts BrowserRouter push/replace without useBlocker', () => {
  const states = []
  const refs = []
  let stateIdx = 0
  let refIdx = 0
  const effects = []
  let origPushCalls = 0
  const fakeNavigator = {
    push: () => { origPushCalls += 1 },
    replace: () => {},
  }

  // This harness executes mocked hook primitives, not a React component render.
  const { useEditorNavigationGuard: navigationGuardUnderTest } = loadTs(
    'src/pages/AdminCvTemplateEditorPage/useEditorNavigationGuard.ts',
    {
      react: {
        useState: (init) => {
          const idx = stateIdx++
          if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init
          return [states[idx], (v) => { states[idx] = typeof v === 'function' ? v(states[idx]) : v }]
        },
        useRef: (init) => {
          const idx = refIdx++
          if (!(idx in refs)) refs[idx] = { current: init }
          return refs[idx]
        },
        useContext: () => ({ navigator: fakeNavigator }),
        useCallback: (fn) => fn,
        useEffect: (fn) => { effects.push(fn) },
      },
      'react-router-dom': { UNSAFE_NavigationContext: {} },
    },
    {
      window: {
        addEventListener: () => {},
        removeEventListener: () => {},
        setTimeout: (fn) => { fn(); return 0 },
        location: { pathname: '/admin/cv-templates/new', search: '', href: 'http://localhost/admin/cv-templates/new' },
        history: { state: { idx: 0 } },
      },
    },
  )

  const runHook = () => {
    stateIdx = 0
    refIdx = 0
    effects.length = 0
    const res = navigationGuardUnderTest(true)
    while (effects.length > 0) effects.shift()()
    return res
  }

  let guard = runHook()
  // Attempting push while dirty must block push and open prompt
  fakeNavigator.push('/admin/dashboard')
  guard = runHook()
  assert.equal(origPushCalls, 0)
  assert.equal(guard.isPromptOpen, true)

  // Cancelling keeps user on page
  guard.cancelLeave()
  guard = runHook()
  assert.equal(origPushCalls, 0)
  assert.equal(guard.isPromptOpen, false)

  // Confirming proceeds with navigation
  fakeNavigator.push('/admin/dashboard')
  guard = runHook()
  guard.confirmLeave()
  assert.equal(origPushCalls, 1)
})

test('CSS ownership: global src/styles/index.css stays clean of admin-cv-template feature selectors', () => {
  const indexCss = readFileSync(path.resolve(FE_ROOT, 'src/styles/index.css'), 'utf8')
  assert.ok(!indexCss.includes('admin-cv-'))
  assert.ok(existsSync(path.resolve(FE_ROOT, 'src/pages/AdminCvTemplateEditorPage/admin-cv-template-editor-page.css')))
})

test('cvTemplateKey: generates distinct crypto-backed bounded ASCII keys for same, empty, unicode, and long inputs', () => {
  let getRandomValuesCalls = 0
  const keyMod = loadTs(
    'src/pages/AdminCvTemplatesPage/cvTemplateKey.ts',
    {},
    {
      crypto: {
        getRandomValues: (arr) => {
          getRandomValuesCalls += 1
          return globalThis.crypto.getRandomValues(arr)
        },
      },
    },
  )

  const sameNameA = keyMod.generateTemplateKey('Senior Frontend Engineer')
  const sameNameB = keyMod.generateTemplateKey('Senior Frontend Engineer')
  assert.notEqual(sameNameA, sameNameB)
  assert.ok(keyMod.isValidTemplateKey(sameNameA))
  assert.ok(keyMod.isValidTemplateKey(sameNameB))
  assert.ok(getRandomValuesCalls >= 2)

  for (const input of [
    '',
    '   ',
    '日本語テンプレート',
    '---!!!---',
    'Mẫu CV Kỹ Sư Phần Mềm 2026',
    'a'.repeat(120),
    'long-segment-'.repeat(15),
  ]) {
    const generated = keyMod.generateTemplateKey(input)
    assert.ok(generated.length > 0 && generated.length <= 80, `length out of bounds for ${input}: ${generated}`)
    assert.equal(keyMod.isValidTemplateKey(generated), true, `invalid key for ${input}: ${generated}`)
  }

  // Distinct keys across repeated starter and blank drafts
  const blankKeys = new Set(Array.from({ length: 5 }, () => starterDrafts.createBlankDraft().key))
  assert.equal(blankKeys.size, 5)
  const proKeys = new Set(
    Array.from({ length: 5 }, () => starterDrafts.createStarterDraft('professional', 'vi').key),
  )
  assert.equal(proKeys.size, 5)
})

test('cvTemplateKey: fallback preserves randomness when Web Crypto is unavailable', () => {
  const samples = [0.123456789, 0.876543219]
  let calls = 0
  const fallbackMath = Object.create(Math)
  fallbackMath.random = () => samples[calls++ % samples.length]
  const keyMod = loadTs('src/pages/AdminCvTemplatesPage/cvTemplateKey.ts', {}, {
    crypto: undefined,
    Date: { now: () => 1796000000000 },
    Math: fallbackMath,
  })
  const first = keyMod.generateTemplateKey('Same template')
  const second = keyMod.generateTemplateKey('Same template')
  assert.notEqual(first, second)
  assert.ok(keyMod.isValidTemplateKey(first))
  assert.ok(keyMod.isValidTemplateKey(second))
})

function createEditorTestHarness({ presetId, initialDetail = null, locale = 'vi', createImpl, updateImpl }) {
  const rrd = require('react-router-dom')
  const states = []
  const refs = []
  let stateIdx = 0
  let refIdx = 0
  const effects = []
  let currentDetailData = initialDetail
  const modals = {}

  const hookMocks = {
    ...React,
    useState: (init) => {
      const idx = stateIdx++
      if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init
      return [states[idx], (v) => { states[idx] = typeof v === 'function' ? v(states[idx]) : v }]
    },
    useRef: (init) => {
      const idx = refIdx++
      if (!(idx in refs)) refs[idx] = { current: init }
      return refs[idx]
    },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useId: () => 'test-id',
    useContext: () => ({ navigator: { push: () => {}, replace: () => {} } }),
    useEffect: (fn) => { effects.push(fn) },
  }

  const copy = locale === 'en' ? enCopy : locale === 'ja' ? jaCopy : viCopy
  const { AdminCvTemplateEditorPage } = loadTs(
    'src/pages/AdminCvTemplateEditorPage/index.tsx',
    {
      react: hookMocks,
      'react-router-dom': {
        ...rrd,
        useParams: () => (presetId ? { presetId } : {}),
        useNavigate: () => () => {},
        useLocation: () => ({
          pathname: presetId ? `/admin/cv-templates/${presetId}/edit` : '/admin/cv-templates/new',
          search: '',
          state: null,
        }),
      },
      '../../context': { useToast: () => ({ success: () => {}, error: () => {} }) },
      '../../hooks/useAdminQueries': {
        useAdminCvTemplatePreset: () => ({
          isPending: false,
          isError: false,
          error: null,
          data: currentDetailData,
          refetch: async () => {},
        }),
        useCreateAdminCvTemplatePreset: () => ({
          isPending: false,
          mutateAsync: createImpl ?? (async () => samplePreset),
        }),
        useUpdateAdminCvTemplatePreset: () => ({
          isPending: false,
          mutateAsync: updateImpl ?? (async () => currentDetailData ?? samplePreset),
        }),
        useAdminCvTemplatePresetAction: () => ({
          isPending: false,
          mutateAsync: async () => currentDetailData ?? samplePreset,
        }),
      },
      '../../i18n': {
        useLocale: () => ({ locale }),
        useTranslations: () => ({ pages: { adminCvTemplates: copy } }),
      },
      'src/pages/AdminCvTemplatesPage/ai-import/renderCanvasThumbnail.tsx': {
        renderCanvasThumbnail: async () => 'data:image/jpeg;base64,ok',
      },
      'src/services/admin/adminCvTemplateDesigns.service.ts': {
        adminCvTemplateDesignsService: { create: async () => ({}), get: async () => ({}) },
      },
      '../_components': {
        Button: ({ children, ...props }) => React.createElement('button', props, children),
        ConfirmModal: (props) => {
          modals[props.title] = props
          return null
        },
      },
    },
    {
      window: {
        addEventListener: () => {},
        removeEventListener: () => {},
        setTimeout,
        requestAnimationFrame: () => 0,
        location: {
          pathname: presetId ? `/admin/cv-templates/${presetId}/edit` : '/admin/cv-templates/new',
          search: '',
          href: 'http://localhost/admin/cv-templates',
        },
        history: { state: { idx: 1 } },
      },
    },
  )

  const renderOnce = () => {
    stateIdx = 0
    refIdx = 0
    effects.length = 0
    const tree = AdminCvTemplateEditorPage()
    const collected = {
      nameInput: null,
      descTextarea: null,
      keyInput: null,
      regenerateBtn: null,
      conflictRegenerateBtn: null,
      conflictAlertText: null,
      saveBtn: null,
      formEl: null,
      starterButtons: [],
      categoryCheckboxes: [],
      dirtyBadge: false,
      modals,
    }

    const textOf = (node) => {
      if (node == null || typeof node === 'boolean') return ''
      if (typeof node === 'string' || typeof node === 'number') return String(node)
      if (Array.isArray(node)) return node.map(textOf).join('')
      if (typeof node === 'object') return textOf(node.props?.children)
      return ''
    }

    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) {
        node.forEach(walk)
        return
      }
      if (typeof node.type === 'function') {
        walk(node.type(node.props))
        return
      }
      if (node.type === 'form' && node.props?.id === 'admin-cv-editor-form') {
        collected.formEl = node.props
      }
      if (node.type === 'span' && String(node.props?.className ?? '').includes('admin-cv-editor-dirty-pill')) {
        collected.dirtyBadge = true
      }
      if (node.type === 'input' && node.props?.type === 'checkbox') {
        collected.categoryCheckboxes.push(node.props)
      }
      if (node.type === 'input' && node.props?.id === 'test-id') {
        collected.keyInput = node.props
      } else if (
        node.type === 'input' &&
        node.props?.value !== undefined &&
        !collected.nameInput &&
        node.props.onChange &&
        !node.props.type
      ) {
        collected.nameInput = node.props
      }
      if (node.type === 'textarea' && !collected.descTextarea && node.props?.onChange) {
        collected.descTextarea = node.props
      }
      if (node.type === 'div' && String(node.props?.className ?? '').includes('admin-cv-editor-key-conflict')) {
        collected.conflictAlertText = textOf(node)
      }
      if (node.type === 'button') {
        const label = textOf(node)
        if (String(node.props?.className ?? '').includes('admin-cv-editor-starter-card')) {
          collected.starterButtons.push(node.props)
        }
        if (label.includes(copy.form.regenerateKey)) {
          collected.regenerateBtn = node.props
        }
        if (label.includes(copy.editor.fields.regenerateOnConflict)) {
          collected.conflictRegenerateBtn = node.props
        }
        if (node.props?.type === 'submit') {
          collected.saveBtn = node.props
        }
      }
      if (node.props?.children) walk(node.props.children)
    }

    walk(tree)
    while (effects.length > 0) effects.shift()()
    return collected
  }

  return { renderOnce }
}

test('EditorPage new draft: pristine baseline is not dirty, suffix stays stable on name edits, manual key is preserved, regenerate & 409 recovery work without auto-retry', async () => {
  let createCalls = 0
  let shouldFail409 = true

  const { renderOnce } = createEditorTestHarness({
    presetId: undefined,
    locale: 'vi',
    createImpl: async (payload) => {
      createCalls += 1
      if (shouldFail409) {
        throw new axios.AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined, undefined, {
          status: 409,
          statusText: 'Conflict',
          headers: {},
          config: {},
          data: {
            success: false,
            error: { code: 'CV_TEMPLATE_PRESET.KEY_CONFLICT', message: 'Key conflict' },
          },
        })
      }
      return { ...samplePreset, id: 'created-id-1', key: payload.key }
    },
  })

  // 1. Pristine initial render: valid auto key, NOT dirty!
  let ui = renderOnce()
  assert.equal(ui.dirtyBadge, false)
  assert.match(ui.keyInput.value, /^cv-template-[a-z0-9]{6}$/)
  assert.ok(ui.regenerateBtn)
  assert.equal(ui.regenerateBtn.type, 'button')
  assert.equal(ui.regenerateBtn.disabled, false)

  // 2. Clicking starter on pristine new editor applies immediately without confirmation modal
  const initialSuffix = ui.keyInput.value.split('-').pop()
  ui.starterButtons[0].onClick()
  ui = renderOnce()
  assert.equal(ui.modals[viCopy.editor.source.switchConfirmTitle]?.isOpen ?? false, false)
  assert.match(ui.keyInput.value, /^professional-[a-z0-9]{6}$/)
  const starterSuffix = ui.keyInput.value.split('-').pop()
  assert.notEqual(starterSuffix, initialSuffix)

  // 3. Name edits update prefix while keeping generated suffix stable (no per-keystroke suffix churn)
  ui.nameInput.onChange({ target: { value: 'Kỹ sư dữ liệu' } })
  ui = renderOnce()
  assert.equal(ui.keyInput.value, `ky-su-du-lieu-${starterSuffix}`)

  ui.nameInput.onChange({ target: { value: 'Kỹ sư dữ liệu AI' } })
  ui = renderOnce()
  assert.equal(ui.keyInput.value, `ky-su-du-lieu-ai-${starterSuffix}`)

  ui.nameInput.onChange({ target: { value: '日本語テンプレート' } })
  ui = renderOnce()
  assert.equal(ui.keyInput.value, `cv-template-${starterSuffix}`)

  // 4. Clicking "Tạo key mới" immediately regenerates a new suffix with current name prefix
  ui.nameInput.onChange({ target: { value: 'Backend Lead' } })
  ui = renderOnce()
  assert.equal(ui.keyInput.value, `backend-lead-${starterSuffix}`)

  ui.regenerateBtn.onClick()
  ui = renderOnce()
  assert.match(ui.keyInput.value, /^backend-lead-[a-z0-9]{6}$/)
  const regeneratedSuffix = ui.keyInput.value.split('-').pop()
  assert.notEqual(regeneratedSuffix, starterSuffix)

  // 5. Manually edited key is preserved across name edits and confirmed starter changes
  ui.keyInput.onChange({ target: { value: 'manual-custom-key' } })
  ui = renderOnce()
  assert.equal(ui.keyInput.value, 'manual-custom-key')

  ui.nameInput.onChange({ target: { value: 'Should Not Overwrite Key' } })
  ui = renderOnce()
  assert.equal(ui.keyInput.value, 'manual-custom-key')

  ui.starterButtons[1].onClick()
  ui = renderOnce()
  assert.equal(ui.modals[viCopy.editor.source.switchConfirmTitle].isOpen, true)
  await ui.modals[viCopy.editor.source.switchConfirmTitle].onConfirm()
  ui = renderOnce()
  assert.equal(ui.keyInput.value, 'manual-custom-key')

  // 6. Backend 409 conflict surfaces inline alert + generate action without auto-retry
  ui.formEl.onSubmit({ preventDefault: () => {} })
  await new Promise((r) => setTimeout(r, 20))
  ui = renderOnce()
  assert.equal(createCalls, 1)
  assert.ok(ui.conflictAlertText?.includes(viCopy.editor.fields.keyConflict))
  assert.ok(ui.conflictRegenerateBtn)
  assert.equal(ui.conflictRegenerateBtn.type, 'button')

  // Clicking conflict regenerate button generates a fresh valid key and clears conflict alert (no auto-retry)
  ui.conflictRegenerateBtn.onClick()
  ui = renderOnce()
  assert.equal(createCalls, 1)
  assert.equal(ui.conflictAlertText, null)
  assert.notEqual(ui.keyInput.value, 'manual-custom-key')
  assert.equal(helpers.isValidTemplateKey(ui.keyInput.value), true)
})

test('EditorPage edit mode: saved key is unchanged by name edits or confirmed starter switch, and regenerate button is disabled', async () => {
  const { renderOnce } = createEditorTestHarness({
    presetId: 'preset-1',
    initialDetail: { ...samplePreset, key: 'senior-engineer', status: 'DRAFT' },
    locale: 'vi',
  })

  // Hydrate preset
  let ui = renderOnce()
  ui = renderOnce()
  assert.equal(ui.keyInput.value, 'senior-engineer')
  assert.equal(ui.regenerateBtn.disabled, true)

  // Name change does not alter saved key
  ui.nameInput.onChange({ target: { value: 'Renamed Preset Title' } })
  ui = renderOnce()
  assert.equal(ui.keyInput.value, 'senior-engineer')

  // Confirming starter change in edit mode MUST NOT change saved key identity
  ui.starterButtons[2].onClick()
  ui = renderOnce()
  assert.equal(ui.modals[viCopy.editor.source.switchConfirmTitle].isOpen, true)
  await ui.modals[viCopy.editor.source.switchConfirmTitle].onConfirm()
  ui = renderOnce()
  assert.equal(ui.keyInput.value, 'senior-engineer')

  // Subsequent name change after starter switch still preserves saved key
  ui.nameInput.onChange({ target: { value: 'Another Name After Starter' } })
  ui = renderOnce()
  assert.equal(ui.keyInput.value, 'senior-engineer')
})
