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
import ts from 'typescript'

const require = createRequire(import.meta.url)
const FE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const moduleCache = new Map()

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

function loadTs(file, mocks = {}, bypassCache = false, globals = {}) {
  const normalized = file.replaceAll('\\', '/')
  if (
    !bypassCache &&
    Object.keys(mocks).length === 0 &&
    Object.keys(globals).length === 0 &&
    moduleCache.has(normalized)
  ) {
    return moduleCache.get(normalized)
  }

  const fullPath = path.resolve(FE_ROOT, normalized)
  const source = readFileSync(fullPath, 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2023,
      esModuleInterop: true,
    },
  }).outputText

  const mod = { exports: {} }
  const shouldBypassDeps = bypassCache || Object.keys(mocks).length > 0 || Object.keys(globals).length > 0
  const customRequire = (id) => {
    if (id.endsWith('.css')) return {}
    if (Object.hasOwn(mocks, id)) return mocks[id]
    if (id.startsWith('.')) {
      const resolved = resolveTsFile(normalized, id)
      if (resolved) {
        if (Object.hasOwn(mocks, resolved)) return mocks[resolved]
        return loadTs(resolved, mocks, shouldBypassDeps, globals)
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
      crypto: globalThis.crypto,
      ...globals,
    },
    { filename: fullPath },
  )

  if (!shouldBypassDeps) {
    moduleCache.set(normalized, mod.exports)
  }
  return mod.exports
}

const normalize = (value) => JSON.parse(JSON.stringify(value))

const templatesMod = loadTs('src/pages/CvBuilderPage/canvas/templates.ts')
const catalogMod = loadTs('src/pages/_components/cv-templates/TemplateCatalog.ts')
const messagesMod = loadTs('src/pages/_components/cv-templates/cvTemplateMessages.ts')
const panelStateMod = loadTs('src/pages/CvBuilderPage/canvas/components/templatesPanelState.ts')
const presetLoadMod = loadTs('src/pages/CvBuilderPage/presetLoad.ts')
const starterDraftsMod = loadTs('src/pages/AdminCvTemplatesPage/starterDrafts.ts')

const viCvTemplates = loadTs('src/i18n/locales/vi/pages/cvTemplates.ts').cvTemplates
const enCvTemplates = loadTs('src/i18n/locales/en/pages/cvTemplates.ts').cvTemplates
const jaCvTemplates = loadTs('src/i18n/locales/ja/pages/cvTemplates.ts').cvTemplates

const viAdminCvTemplates = loadTs('src/i18n/locales/vi/pages/adminCvTemplates.ts').adminCvTemplates
const enAdminCvTemplates = loadTs('src/i18n/locales/en/pages/adminCvTemplates.ts').adminCvTemplates
const jaAdminCvTemplates = loadTs('src/i18n/locales/ja/pages/adminCvTemplates.ts').adminCvTemplates

const remotePresetSample = {
  id: 'preset-uuid-1',
  key: 'exec-remote',
  name: { vi: 'Điều hành', en: 'Executive', ja: 'エグゼクティブ' },
  description: {
    vi: 'Mẫu từ máy chủ',
    en: 'Server-hosted template',
    ja: 'サーバー提供テンプレート',
  },
  categories: ['it', 'hr'],
  accent: '#0f172a',
  thumbnailUrl: null,
  canvas: {
    id: 'exec-doc',
    name: 'Executive',
    pageSize: { width: 794, height: 1123 },
    pages: [
      {
        id: 'p1',
        background: '#ffffff',
        elements: [
          {
            id: 't1',
            type: 'text',
            x: 40,
            y: 40,
            width: 300,
            height: 40,
            rotation: 0,
            zIndex: 1,
            opacity: 1,
            locked: false,
            hidden: false,
            text: 'REMOTE EXECUTIVE NAME',
            fontFamily: 'Inter, sans-serif',
            fontSize: 28,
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
    ],
  },
  version: 1,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
}

test('catalog state falls back to 3 built-in templates ONLY on successful empty list, never masking loading or errors', () => {
  const loadingState = catalogMod.resolveCatalogViewState({
    loading: true,
    error: undefined,
    data: undefined,
    locale: 'en',
  })
  assert.equal(loadingState.status, 'loading')
  assert.equal(loadingState.items.length, 0)

  const errorState = catalogMod.resolveCatalogViewState({
    loading: false,
    error: new Error('500 Internal Server Error'),
    data: undefined,
    locale: 'en',
  })
  assert.equal(errorState.status, 'error')
  assert.equal(errorState.items.length, 0)

  const emptySuccessState = catalogMod.resolveCatalogViewState({
    loading: false,
    error: undefined,
    data: [],
    locale: 'en',
  })
  assert.equal(emptySuccessState.status, 'ready')
  assert.equal(emptySuccessState.isBuiltInFallback, true)
  assert.deepEqual(
    normalize(emptySuccessState.items.map((item) => item.id)),
    ['professional', 'minimal', 'modern'],
  )
  assert.equal(emptySuccessState.items[0].name, 'Professional')
  assert.equal(emptySuccessState.items[1].name, 'Minimal')
  assert.equal(emptySuccessState.items[2].name, 'Modern')
  for (const item of emptySuccessState.items) {
    assert.ok(item.canvas?.pages?.[0]?.elements.length > 0)
    assert.deepEqual(normalize(item.categories), ['all', 'it', 'marketing', 'sales', 'hr'])
  }

  const remoteState = catalogMod.resolveCatalogViewState({
    loading: false,
    error: undefined,
    data: [remotePresetSample],
    locale: 'ja',
  })
  assert.equal(remoteState.status, 'ready')
  assert.equal(remoteState.isBuiltInFallback, false)
  assert.equal(remoteState.items.length, 1)
  assert.equal(remoteState.items[0].id, 'exec-remote')
  assert.equal(remoteState.items[0].name, 'エグゼクティブ')
})

test('builder TemplatesPanel state shows loading/error explicitly and 3 localized built-ins only on successful empty list', () => {
  assert.equal(
    panelStateMod.resolveBuilderTemplatesPanelState({
      loading: true,
      error: undefined,
      data: undefined,
      locale: 'vi',
    }).status,
    'loading',
  )
  assert.equal(
    panelStateMod.resolveBuilderTemplatesPanelState({
      loading: false,
      error: new Error('Network Error'),
      data: undefined,
      locale: 'vi',
    }).status,
    'error',
  )

  const fallback = panelStateMod.resolveBuilderTemplatesPanelState({
    loading: false,
    error: undefined,
    data: [],
    locale: 'ja',
  })
  assert.equal(fallback.status, 'ready')
  assert.deepEqual(
    normalize(fallback.templates.map((t) => [t.id, t.name])),
    [
      ['professional', 'プロフェッショナル'],
      ['minimal', 'ミニマル'],
      ['modern', 'モダン'],
    ],
  )
  for (const tpl of fallback.templates) {
    const pages = tpl.build()
    assert.ok(pages[0].elements.length > 0)
  }
})

test('TemplateCard renders live canvas previews for all 3 built-ins when thumbnail is null and img when thumbnail URL exists', () => {
  const { TemplateCard } = loadTs('src/pages/CvTemplatesPage/components/TemplateCard.tsx', {
    'react-router-dom': {
      Link: ({ to, children, ...props }) => React.createElement('a', { href: to, ...props }, children),
    },
  })

  const builtIns = catalogMod.getBuiltInCatalogItems('en')
  for (const item of builtIns) {
    const html = renderToStaticMarkup(
      React.createElement(TemplateCard, {
        categoryLabels: enCvTemplates.categories,
        labels: enCvTemplates.card,
        template: item,
      }),
    )
    assert.ok(html.includes(`href="/cv-builder/${item.id}"`))
    assert.ok(html.includes(item.name))
    assert.ok(html.includes('NGUYỄN VĂN A'))
    assert.ok(!html.includes('<img'))
  }

  const withThumbHtml = renderToStaticMarkup(
    React.createElement(TemplateCard, {
      categoryLabels: enCvTemplates.categories,
      labels: enCvTemplates.card,
      template: {
        ...builtIns[0],
        thumbnail: 'https://cdn.example.com/thumb.jpg',
      },
    }),
  )
  assert.ok(withThumbHtml.includes('<img'))
  assert.ok(withThumbHtml.includes('https://cdn.example.com/thumb.jpg'))
})

test('CvTemplatesPage SSR renders explicit loading, error + retry (without built-in masking), and 3 built-ins on empty []', () => {
  const renderPage = (asyncState, locale = 'en') => {
    const copy = locale === 'vi' ? viCvTemplates : locale === 'ja' ? jaCvTemplates : enCvTemplates
    const { CvTemplatesPage } = loadTs('src/pages/CvTemplatesPage/index.tsx', {
      'react-router-dom': {
        Link: ({ to, children, ...props }) => React.createElement('a', { href: to, ...props }, children),
      },
      '../../hooks/useAsync': {
        useAsync: () => asyncState,
      },
      '../../i18n': {
        useLocale: () => ({ locale }),
        useTranslations: () => ({ pages: { cvTemplates: copy } }),
      },
      '../../services/cvTemplatePreset.service': {
        cvTemplatePresetService: { list: async () => [] },
      },
    })
    return renderToStaticMarkup(React.createElement(CvTemplatesPage))
  }

  const uiEn = messagesMod.getCvTemplateUiMessages('en')

  const loadingHtml = renderPage({ loading: true, error: undefined, data: undefined }, 'en')
  assert.ok(loadingHtml.includes(uiEn.catalog.loadingTitle))
  assert.ok(!loadingHtml.includes('href="/cv-builder/professional"'))

  const errorHtml = renderPage({ loading: false, error: new Error('503'), data: undefined }, 'en')
  assert.ok(errorHtml.includes(uiEn.catalog.errorTitle))
  assert.ok(errorHtml.includes(uiEn.catalog.retry))
  assert.ok(!errorHtml.includes('href="/cv-builder/professional"'))
  assert.ok(!errorHtml.includes('href="/cv-builder/minimal"'))
  assert.ok(!errorHtml.includes('href="/cv-builder/modern"'))

  const emptyHtml = renderPage({ loading: false, error: undefined, data: [] }, 'en')
  assert.ok(emptyHtml.includes(uiEn.catalog.builtInFallbackNotice))
  assert.ok(emptyHtml.includes('href="/cv-builder/professional"'))
  assert.ok(emptyHtml.includes('href="/cv-builder/minimal"'))
  assert.ok(emptyHtml.includes('href="/cv-builder/modern"'))
})

test('builder preset resolution falls back on known built-in 404 only, not 500/network errors or unknown 404s', () => {
  const axios404 = new axios.AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 404,
    statusText: 'Not Found',
    headers: {},
    config: {},
    data: { success: false, error: { code: 'CV_TEMPLATE_PRESET.NOT_FOUND', message: 'Not found' } },
  })
  const axios500 = new axios.AxiosError('Server Error', 'ERR_BAD_RESPONSE', undefined, undefined, {
    status: 500,
    statusText: 'Internal Server Error',
    headers: {},
    config: {},
    data: { success: false, error: { code: 'COMMON.INTERNAL_ERROR', message: 'Boom' } },
  })

  for (const id of ['professional', 'minimal', 'modern']) {
    const res404 = presetLoadMod.resolveTemplateSelectionResult({
      templateId: id,
      error: axios404,
      locale: 'en',
    })
    assert.equal(res404.kind, 'built-in')
    assert.equal(res404.template.id, id)
    assert.ok(res404.template.build()[0].elements.length > 0)

    const res500 = presetLoadMod.resolveTemplateSelectionResult({
      templateId: id,
      error: axios500,
      locale: 'en',
    })
    assert.equal(res500.kind, 'error')

    const resNet = presetLoadMod.resolveTemplateSelectionResult({
      templateId: id,
      error: new Error('ECONNREFUSED'),
      locale: 'vi',
    })
    assert.equal(resNet.kind, 'error')
  }

  const unknown404 = presetLoadMod.resolveTemplateSelectionResult({
    templateId: 'unknown-custom-template',
    error: axios404,
    locale: 'en',
  })
  assert.equal(unknown404.kind, 'not-found')

  const remoteDoc = presetLoadMod.resolveTemplateSelectionResult({
    templateId: 'exec-remote',
    preset: remotePresetSample,
    locale: 'en',
  })
  assert.equal(remoteDoc.kind, 'document')
  assert.equal(remoteDoc.document.name, 'Executive')
})

test('admin starter drafts support blank/professional/minimal/modern using real canvas builders with localized metadata', () => {
  const blank = starterDraftsMod.createStarterDraft('blank', 'en')
  const blank2 = starterDraftsMod.createStarterDraft('blank', 'en')
  assert.match(blank.key, /^cv-template-[a-z0-9]{6}$/)
  assert.notEqual(blank.key, blank2.key)
  assert.equal(JSON.parse(blank.canvasText).pages[0].elements.length, 0)

  for (const starterId of ['professional', 'minimal', 'modern']) {
    const draft = starterDraftsMod.createStarterDraft(starterId, 'en')
    const draft2 = starterDraftsMod.createStarterDraft(starterId, 'en')
    const builtIn = templatesMod.getBuiltInCvTemplate(starterId)
    assert.match(draft.key, new RegExp(`^${starterId}-[a-z0-9]{6}$`))
    assert.notEqual(draft.key, starterId)
    assert.notEqual(draft.key, draft2.key)
    assert.equal(draft.defaultName, builtIn.nameI18n.en)
    assert.equal(draft.defaultDescription, builtIn.descriptionI18n.en)
    assert.deepEqual(normalize(draft.name), normalize(builtIn.nameI18n))
    assert.deepEqual(normalize(draft.description), normalize(builtIn.descriptionI18n))
    assert.deepEqual(normalize(draft.categories), ['it', 'marketing', 'sales', 'hr'])
    const parsed = JSON.parse(draft.canvasText)
    assert.equal(parsed.pages.length, 1)
    assert.equal(parsed.pages[0].elements.length, builtIn.build()[0].elements.length)
  }
})

test('TEMPLATE_DESIGN.LAYOUT_EXTRACTION_FAILED is localized in vi/en/ja and rendered by AiCanvasImportPanel', () => {
  const code = 'TEMPLATE_DESIGN.LAYOUT_EXTRACTION_FAILED'

  for (const [locale, copy] of [
    ['vi', viAdminCvTemplates],
    ['en', enAdminCvTemplates],
    ['ja', jaAdminCvTemplates],
  ]) {
    const msg = copy.aiImport.errors[code]
    assert.ok(typeof msg === 'string' && msg.length > 30, `${locale} missing mapping`)
    assert.ok(msg.toLowerCase().includes('pdftohtml') || msg.toLowerCase().includes('poppler'))

    const { AiCanvasImportPanel } = loadTs(
      'src/pages/AdminCvTemplatesPage/ai-import/AiCanvasImportPanel.tsx',
      {
        './useCanvasDesignJob': {
          useCanvasDesignJob: () => ({
            job: {
              id: 'job-1',
              status: 'FAILED',
              errorCode: code,
              errorMessage: 'PDF layout extraction is unavailable',
            },
            isUploading: false,
            isRunning: false,
            uploadError: null,
            start: () => {},
            reset: () => {},
          }),
        },
        '../../_components': {
          Button: ({ children, ...props }) => React.createElement('button', props, children),
        },
      },
    )

    const html = renderToStaticMarkup(
      React.createElement(AiCanvasImportPanel, {
        content: copy.aiImport,
        onApply: () => {},
      }),
    )
    assert.ok(html.includes(msg))
    assert.ok(!html.includes('PDF layout extraction is unavailable'))
  }

  // Ensure stale single-template hero claim is gone in all 3 locales
  assert.ok(!viCvTemplates.hero.inventoryLabel.includes('01 mẫu'))
  assert.ok(!enCvTemplates.hero.inventoryLabel.includes('1 live template'))
  assert.ok(!jaCvTemplates.hero.inventoryLabel.includes('1件'))
})

test('TemplatesPanel SSR renders loading, error + retry, and 3 built-in templates on empty [] without masking errors', () => {
  const renderPanel = (asyncState, locale = 'vi') => {
    const copy = locale === 'vi' ? viCvTemplates : locale === 'ja' ? jaCvTemplates : enCvTemplates
    const { TemplatesPanel } = loadTs('src/pages/CvBuilderPage/canvas/components/TemplatesPanel.tsx', {
      '../../../../hooks/useAsync': {
        useAsync: () => asyncState,
      },
      '../../../../i18n': {
        useLocale: () => ({ locale }),
        useTranslations: () => ({ pages: { cvTemplates: copy } }),
      },
      '../../../../services/cvTemplatePreset.service': {
        cvTemplatePresetService: { list: async () => [] },
      },
      '../store/useCanvasStore': {
        useCanvasStore: (selector) =>
          selector({
            applyTemplate: () => {},
            document: { id: 'd', name: 'd', pageSize: { width: 794, height: 1123 }, pages: [{ id: 'p1', background: '#fff', elements: [] }] },
            croppingId: null,
            setCroppingId: () => {},
            updateElement: () => {},
          }),
      },
    })
    return renderToStaticMarkup(React.createElement(TemplatesPanel))
  }

  const uiVi = messagesMod.getCvTemplateUiMessages('vi')
  const loadingHtml = renderPanel({ loading: true, error: undefined, data: undefined }, 'vi')
  assert.ok(loadingHtml.includes(uiVi.builder.loadingTemplates))
  assert.ok(!loadingHtml.includes('Chuyên nghiệp'))

  const errorHtml = renderPanel({ loading: false, error: new Error('Network'), data: undefined }, 'vi')
  assert.ok(errorHtml.includes(uiVi.builder.loadTemplatesErrorTitle))
  assert.ok(errorHtml.includes(uiVi.builder.retry))
  assert.ok(!errorHtml.includes('Chuyên nghiệp'))

  const emptyHtml = renderPanel({ loading: false, error: undefined, data: [] }, 'vi')
  assert.ok(emptyHtml.includes('Chuyên nghiệp'))
  assert.ok(emptyHtml.includes('Tối giản'))
  assert.ok(emptyHtml.includes('Hiện đại'))
})

test('templatesPanelState surfaces error for non-empty invalid-canvas responses instead of falling back to built-ins', () => {
  const canvaslessPreset = { ...remotePresetSample, canvas: null }
  const emptyPagesPreset = {
    ...remotePresetSample,
    canvas: {
      id: 'empty-pages',
      name: 'Empty Pages',
      pageSize: { width: 794, height: 1123 },
      pages: [],
    },
  }

  for (const invalidData of [[canvaslessPreset], [emptyPagesPreset], [null]]) {
    const state = panelStateMod.resolveBuilderTemplatesPanelState({
      loading: false,
      error: undefined,
      data: invalidData,
      locale: 'en',
    })
    assert.equal(state.status, 'error')
    assert.equal(state.templates.length, 0)
  }

  const copy = enCvTemplates
  const { TemplatesPanel } = loadTs('src/pages/CvBuilderPage/canvas/components/TemplatesPanel.tsx', {
    '../../../../hooks/useAsync': {
      useAsync: () => ({ loading: false, error: undefined, data: [canvaslessPreset] }),
    },
    '../../../../i18n': {
      useLocale: () => ({ locale: 'en' }),
      useTranslations: () => ({ pages: { cvTemplates: copy } }),
    },
    '../../../../services/cvTemplatePreset.service': {
      cvTemplatePresetService: { list: async () => [canvaslessPreset] },
    },
    '../store/useCanvasStore': {
      useCanvasStore: (selector) =>
        selector({
          applyTemplate: () => {},
          document: {
            id: 'd',
            name: 'd',
            pageSize: { width: 794, height: 1123 },
            pages: [{ id: 'p1', background: '#fff', elements: [] }],
          },
          croppingId: null,
          setCroppingId: () => {},
          updateElement: () => {},
        }),
    },
  })
  const uiEn = messagesMod.getCvTemplateUiMessages('en')
  const html = renderToStaticMarkup(React.createElement(TemplatesPanel))
  assert.ok(html.includes(uiEn.builder.loadTemplatesErrorTitle))
  assert.ok(!html.includes('Professional'))
  assert.ok(!html.includes('Minimal'))
  assert.ok(!html.includes('Modern'))
})

function createMemoryStorage() {
  const store = new Map()
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value))
    },
    removeItem: (key) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
  }
}

test('built-in preset route clears stale serverId so Save creates a new unsaved CV while preserving in-editor applyTemplate semantics', async () => {
  const storage = createMemoryStorage()
  const mockWindow = { localStorage: storage }
  const { useCanvasStore } = loadTs(
    'src/pages/CvBuilderPage/canvas/store/useCanvasStore.ts',
    {},
    true,
    { window: mockWindow },
  )

  const createCalls = []
  const updateCalls = []
  let capturedMutationConfig = null
  const { CanvasHeader } = loadTs(
    'src/pages/CvBuilderPage/canvas/components/CanvasHeader.tsx',
    {
      'react-router-dom': { useNavigate: () => () => {} },
      '@tanstack/react-query': {
        useMutation: (config) => {
          capturedMutationConfig = config
          return { isPending: false, mutate: () => {} }
        },
        useQueryClient: () => ({ invalidateQueries: async () => {} }),
      },
      '../store/useCanvasStore': { useCanvasStore },
      '../../../_utils/exportCvToPdf': { exportCvToPdf: async () => {} },
      '../../../../context': {
        useAuth: () => ({ isAuthenticated: true }),
        useToast: () => ({ success: () => {}, error: () => {}, info: () => {} }),
      },
      '../../../../services/cvTemplate.service': {
        cvTemplateService: {
          create: async (payload) => {
            createCalls.push(payload)
            return { id: 'new-cv-999', ...payload }
          },
          update: async (id, payload) => {
            updateCalls.push({ id, payload })
            return { id, ...payload }
          },
        },
      },
    },
    true,
    { window: mockWindow },
  )

  // Start from an existing saved CV (serverId set in store + localStorage)
  const savedDoc = {
    id: 'saved-doc-1',
    name: 'Previous Saved CV',
    pageSize: { width: 794, height: 1123 },
    pages: [
      {
        id: 'saved-page-1',
        background: '#ffffff',
        elements: [
          {
            id: 'el-1',
            type: 'text',
            x: 20,
            y: 20,
            width: 200,
            height: 30,
            rotation: 0,
            zIndex: 1,
            opacity: 1,
            locked: false,
            hidden: false,
            text: 'Saved Content',
            fontFamily: 'Inter, sans-serif',
            fontSize: 16,
            fontWeight: 600,
            italic: false,
            underline: false,
            color: '#111827',
            align: 'left',
            lineHeight: 1.4,
            letterSpacing: 0,
          },
        ],
      },
    ],
  }
  useCanvasStore.getState().loadDocument(savedDoc, 'saved-cv-123')
  assert.equal(useCanvasStore.getState().serverId, 'saved-cv-123')
  assert.equal(storage.getItem('nexthire-cv-canvas-server-id'), 'saved-cv-123')

  // Built-in 404 route opening: resolve + confirm replace -> loads fresh document with serverId = null
  const axios404 = new axios.AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 404,
    statusText: 'Not Found',
    headers: {},
    config: {},
    data: { success: false, error: { code: 'CV_TEMPLATE_PRESET.NOT_FOUND', message: 'Not found' } },
  })
  const resolution = presetLoadMod.resolveTemplateSelectionResult({
    templateId: 'modern',
    error: axios404,
    locale: 'en',
  })
  const outcome = presetLoadMod.resolveRoutePresetLoadOutcome({
    resolution,
    currentDocument: useCanvasStore.getState().document,
  })
  assert.equal(outcome.action, 'confirm-replace')
  assert.equal(outcome.templateName, 'Modern')
  assert.equal(useCanvasStore.getState().serverId, 'saved-cv-123')

  useCanvasStore.getState().loadDocument(outcome.document, null)
  assert.equal(useCanvasStore.getState().serverId, null)
  assert.equal(storage.getItem('nexthire-cv-canvas-server-id'), null)
  assert.notEqual(useCanvasStore.getState().document.id, savedDoc.id)
  assert.equal(useCanvasStore.getState().document.name, 'Modern')
  assert.equal(useCanvasStore.getState().past.length, 0)

  // Save via CanvasHeader must call create() rather than update()
  renderToStaticMarkup(React.createElement(CanvasHeader))
  assert.ok(capturedMutationConfig)
  await capturedMutationConfig.mutationFn()
  assert.equal(createCalls.length, 1)
  assert.equal(updateCalls.length, 0)
  assert.equal(createCalls[0].name, 'Modern')

  // Also verify empty canvas with stale serverId loads immediately without prompt and clears serverId
  useCanvasStore.getState().loadDocument(
    {
      id: 'empty-saved-doc',
      name: 'Empty Saved',
      pageSize: { width: 794, height: 1123 },
      pages: [{ id: 'p-empty', background: '#ffffff', elements: [] }],
    },
    'stale-server-456',
  )
  const emptyOutcome = presetLoadMod.resolveRoutePresetLoadOutcome({
    resolution,
    currentDocument: useCanvasStore.getState().document,
  })
  assert.equal(emptyOutcome.action, 'loaded')
  useCanvasStore.getState().loadDocument(emptyOutcome.document, null)
  assert.equal(useCanvasStore.getState().serverId, null)
  assert.equal(storage.getItem('nexthire-cv-canvas-server-id'), null)

  // Verify in-editor template switching (applyTemplate) preserves serverId, doc.id, and undo history
  useCanvasStore.getState().loadDocument(savedDoc, 'saved-cv-123')
  const builtInModern = templatesMod.getBuiltInCvTemplate('modern')
  useCanvasStore.getState().applyTemplate(builtInModern.build(), 'Modern')
  assert.equal(useCanvasStore.getState().serverId, 'saved-cv-123')
  assert.equal(useCanvasStore.getState().document.id, savedDoc.id)
  assert.equal(useCanvasStore.getState().past.length, 1)
  assert.equal(useCanvasStore.getState().past[0].name, 'Previous Saved CV')
})

test('direct preset route gates unsaved draft overwrite behind TemplateReplaceDialog and preserves draft on cancel without navigation loops', async () => {
  const storage = createMemoryStorage()
  const mockWindow = { localStorage: storage }
  const mockDocument = {
    body: { style: { overflow: '' } },
    documentElement: { style: { overflow: '' } },
  }
  const { useCanvasStore } = loadTs(
    'src/pages/CvBuilderPage/canvas/store/useCanvasStore.ts',
    {},
    true,
    { window: mockWindow },
  )

  const unsavedDraft = {
    id: 'unsaved-draft-1',
    name: 'Unsaved Draft',
    pageSize: { width: 794, height: 1123 },
    pages: [
      {
        id: 'draft-page-1',
        background: '#ffffff',
        elements: [
          {
            id: 'draft-el-1',
            type: 'text',
            x: 10,
            y: 10,
            width: 150,
            height: 24,
            rotation: 0,
            zIndex: 1,
            opacity: 1,
            locked: false,
            hidden: false,
            text: 'My Unsaved Draft',
            fontFamily: 'Inter, sans-serif',
            fontSize: 16,
            fontWeight: 500,
            italic: false,
            underline: false,
            color: '#111827',
            align: 'left',
            lineHeight: 1.4,
            letterSpacing: 0,
          },
        ],
      },
    ],
  }
  useCanvasStore.getState().loadDocument(unsavedDraft, null)

  // Minimal deterministic React hook harness to run CvBuilderPage effects & dialog callbacks
  const states = []
  const refs = []
  let stateIdx = 0
  let refIdx = 0
  const pendingEffects = []
  const navigateCalls = []
  let routeParamTemplateId = 'modern'
  let latestDialogProps = null

  const hookMocks = {
    useState: (initial) => {
      const idx = stateIdx++
      if (!(idx in states)) {
        states[idx] = typeof initial === 'function' ? initial() : initial
      }
      const setState = (updater) => {
        states[idx] = typeof updater === 'function' ? updater(states[idx]) : updater
      }
      return [states[idx], setState]
    },
    useRef: (initial) => {
      const idx = refIdx++
      if (!(idx in refs)) {
        refs[idx] = { current: initial }
      }
      return refs[idx]
    },
    useCallback: (fn) => fn,
    useEffect: (fn) => {
      pendingEffects.push(fn)
    },
  }

  const axios404 = new axios.AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 404,
    statusText: 'Not Found',
    headers: {},
    config: {},
    data: { success: false, error: { code: 'CV_TEMPLATE_PRESET.NOT_FOUND', message: 'Not found' } },
  })

  const StubComponent = () => null
  const { CvBuilderPage } = loadTs(
    'src/pages/CvBuilderPage/index.tsx',
    {
      react: { ...React, ...hookMocks },
      'react-router-dom': {
        Link: StubComponent,
        useNavigate: () => (to, opts) => {
          navigateCalls.push({ to, opts })
          if (to === '/cv-builder') {
            routeParamTemplateId = undefined
          }
        },
        useParams: () => ({ templateId: routeParamTemplateId }),
      },
      'lucide-react': new Proxy({}, { get: () => StubComponent }),
      './canvas/components/CanvasHeader': { CanvasHeader: StubComponent },
      './canvas/components/InsertPanel': { InsertPanel: StubComponent },
      './canvas/components/TemplatesPanel': { TemplatesPanel: StubComponent },
      './canvas/components/TemplateReplaceDialog': {
        TemplateReplaceDialog: (props) => {
          latestDialogProps = props
          return null
        },
      },
      './canvas/components/MyCvsPanel': { MyCvsPanel: StubComponent },
      './canvas/components/ColorField': { ColorField: StubComponent },
      './canvas/components/CanvasStage': { CanvasStage: StubComponent },
      './canvas/components/PropertiesPanel': { PropertiesPanel: StubComponent },
      './canvas/components/LayersPanel': { LayersPanel: StubComponent },
      './canvas/store/useCanvasStore': {
        useCanvasStore: Object.assign(
          (selector) => selector(useCanvasStore.getState()),
          useCanvasStore,
        ),
      },
      './canvas/hooks/useCanvasKeyboard': { useCanvasKeyboard: () => {} },
      '../../services/cvTemplatePreset.service': {
        cvTemplatePresetService: {
          get: async () => {
            throw axios404
          },
        },
      },
      '../../i18n': {
        useLocale: () => ({ locale: 'en' }),
        useTranslations: () => ({ pages: { cvTemplates: enCvTemplates } }),
      },
    },
    true,
    { window: mockWindow, document: mockDocument },
  )

  const renderAndFlushEffects = () => {
    stateIdx = 0
    refIdx = 0
    pendingEffects.length = 0
    const tree = CvBuilderPage()
    const visit = (node) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) {
        node.forEach(visit)
        return
      }
      if (typeof node.type === 'function') {
        node.type(node.props)
      }
      if (node.props?.children) {
        visit(node.props.children)
      }
    }
    visit(tree)
    while (pendingEffects.length > 0) {
      const fn = pendingEffects.shift()
      fn()
    }
  }

  renderAndFlushEffects()
  await new Promise((resolve) => setTimeout(resolve, 0))
  renderAndFlushEffects()

  // Dialog is open and unsaved draft is still preserved
  assert.equal(latestDialogProps.isOpen, true)
  assert.equal(latestDialogProps.templateName, 'Modern')
  assert.equal(useCanvasStore.getState().document.id, 'unsaved-draft-1')
  assert.equal(useCanvasStore.getState().document.pages[0].elements[0].text, 'My Unsaved Draft')

  // Cancel preserves unsaved draft and navigates cleanly with replace: true (no loop)
  latestDialogProps.onCancel()
  renderAndFlushEffects()
  assert.equal(latestDialogProps.isOpen, false)
  assert.equal(useCanvasStore.getState().document.id, 'unsaved-draft-1')
  assert.equal(useCanvasStore.getState().document.pages[0].elements[0].text, 'My Unsaved Draft')
  assert.deepEqual(normalize(navigateCalls), [{ to: '/cv-builder', opts: { replace: true } }])

  // Confirm starting from a saved CV replaces workspace and clears serverId
  useCanvasStore.getState().loadDocument(unsavedDraft, 'saved-cv-777')
  routeParamTemplateId = 'modern'
  renderAndFlushEffects()
  await new Promise((resolve) => setTimeout(resolve, 0))
  renderAndFlushEffects()
  assert.equal(latestDialogProps.isOpen, true)

  latestDialogProps.onConfirm()
  renderAndFlushEffects()
  assert.equal(latestDialogProps.isOpen, false)
  assert.equal(useCanvasStore.getState().serverId, null)
  assert.equal(storage.getItem('nexthire-cv-canvas-server-id'), null)
  assert.equal(useCanvasStore.getState().document.name, 'Modern')
  assert.notEqual(useCanvasStore.getState().document.id, 'unsaved-draft-1')
})
