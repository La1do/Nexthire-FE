import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const feRoot = path.resolve(new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))

function loadTs(relPath, mocks = {}) {
  const absPath = path.resolve(feRoot, relPath)
  const source = readFileSync(absPath, 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2023,
    },
  }).outputText
  const exports = {}
  vm.runInNewContext(
    output,
    {
      exports,
      module: { exports },
      Intl,
      URLSearchParams,
      require: (id) => {
        if (id.endsWith('.css')) return {}
        if (Object.hasOwn(mocks, id)) return mocks[id]
        return require(id)
      },
    },
    { filename: absPath },
  )
  return exports
}

const { adminAiManagement: enContent } = loadTs('src/i18n/locales/en/pages/adminAiManagement.ts')
const { adminAiManagement: viContent } = loadTs('src/i18n/locales/vi/pages/adminAiManagement.ts')
const configValidation = loadTs('src/pages/AdminAiManagementPage/configValidation.ts')
const { parseAdminAiConfig, isValidAdminAiConfig, isAdminAiProvider } = configValidation

const iconStub = () => React.createElement('span', { className: 'icon-stub' })
const adminIconsMock = {
  AiActivityIcon: iconStub,
  AiCostIcon: iconStub,
  AiSparkIcon: iconStub,
  AiTokenIcon: iconStub,
  CopyIcon: iconStub,
  RefreshIcon: iconStub,
}
const loadingSkeletonMock = {
  LoadingSkeleton: ({ ariaLabel, lines }) =>
    React.createElement('div', { 'data-lines': lines, 'data-skeleton': ariaLabel }, 'loading'),
}
const paginationMock = {
  AdminPagination: ({ page, totalPages }) =>
    React.createElement('div', { 'data-page': page, 'data-total-pages': totalPages }),
}

const { AdminAiInlineError } = loadTs('src/pages/AdminAiManagementPage/components/AdminAiInlineError.tsx')
const { AdminAiPageHeader } = loadTs('src/pages/AdminAiManagementPage/components/AdminAiPageHeader.tsx', {
  '../../../assets/icons/admin': adminIconsMock,
})
const { AdminAiOverview } = loadTs('src/pages/AdminAiManagementPage/components/AdminAiOverview.tsx', {
  '../../../assets/icons/admin': adminIconsMock,
  '../../_components/admin/LoadingSkeleton': loadingSkeletonMock,
  '../configValidation': configValidation,
  './AdminAiInlineError': { AdminAiInlineError },
})
const { AdminAiRuntimeConfig } = loadTs('src/pages/AdminAiManagementPage/components/AdminAiRuntimeConfig.tsx', {
  '../configValidation': configValidation,
})
const { AdminAiUsageLogs } = loadTs('src/pages/AdminAiManagementPage/components/AdminAiUsageLogs.tsx', {
  '../../../assets/icons/admin': adminIconsMock,
  '../../_components/admin/AdminPagination': paginationMock,
  '../../_components/admin/LoadingSkeleton': loadingSkeletonMock,
  './AdminAiInlineError': { AdminAiInlineError },
})

function makeValidConfig(overrides = {}) {
  return {
    currentConfig: {
      activeProvider: 'GEMINI',
      geminiModel: 'gemini-3.5-flash',
      openAiModel: 'gpt-5.5',
      updatedByUserId: 'admin-user-1',
      updatedAt: '2026-11-20T10:30:00.000Z',
    },
    supportedModels: {
      GEMINI: [
        { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', isDefault: true },
        { id: 'gemini-3.5-pro', name: 'Gemini 3.5 Pro', isDefault: false },
      ],
      OPENAI: [
        { id: 'gpt-5.5', name: 'GPT-5.5', isDefault: true },
        { id: 'gpt-5.5-mini', name: 'GPT-5.5 Mini', isDefault: false },
      ],
    },
    ...overrides,
  }
}

function createPageHarness({
  configQuery = { data: makeValidConfig(), isPending: false, isError: false, isFetching: false, refetch: async () => ({}) },
  summaryQuery = { data: [], isPending: false, isError: false, isFetching: false, refetch: async () => ({}) },
  logsQuery = { data: { data: [], meta: { total: 0 } }, isPending: false, isError: false, isFetching: false, refetch: async () => ({}) },
  mutateCalls = [],
  componentOverrides = {},
  localeContent = enContent,
} = {}) {
  const toastCalls = []
  const { AdminAiManagementPage } = loadTs('src/pages/AdminAiManagementPage/index.tsx', {
    '../../context': {
      useToast: () => ({
        success: (msg) => toastCalls.push({ kind: 'success', msg }),
        error: (msg) => toastCalls.push({ kind: 'error', msg }),
      }),
    },
    '../../hooks/useAdminAiManagement': {
      useAdminAiConfig: () => configQuery,
      useAdminAiUsageSummary: () => summaryQuery,
      useAdminAiUsageLogs: () => logsQuery,
      useUpdateAdminAiConfig: () => ({
        isPending: false,
        mutate: (payload, opts) => mutateCalls.push({ payload, opts }),
      }),
    },
    '../../i18n': {
      useTranslations: () => ({ pages: { adminAiManagement: localeContent } }),
    },
    '../../lib/api/apiError': {
      getApiErrorCode: () => 'COMMON.UNKNOWN_ERROR',
    },
    '../_components/admin/LoadingSkeleton': loadingSkeletonMock,
    './components/AdminAiInlineError': componentOverrides.AdminAiInlineError ?? { AdminAiInlineError },
    './components/AdminAiOverview': componentOverrides.AdminAiOverview ?? { AdminAiOverview },
    './components/AdminAiPageHeader': componentOverrides.AdminAiPageHeader ?? { AdminAiPageHeader },
    './components/AdminAiRuntimeConfig': componentOverrides.AdminAiRuntimeConfig ?? { AdminAiRuntimeConfig },
    './components/AdminAiUsageLogs': componentOverrides.AdminAiUsageLogs ?? { AdminAiUsageLogs },
    './configValidation': configValidation,
  })
  return { AdminAiManagementPage, toastCalls }
}

test('parseAdminAiConfig rejects null, missing sections, bad provider enum, and wrong array types', () => {
  const valid = makeValidConfig()
  assert.equal(isValidAdminAiConfig(valid), true)
  assert.deepEqual(parseAdminAiConfig(valid), valid)
  assert.equal(isAdminAiProvider('GEMINI'), true)
  assert.equal(isAdminAiProvider('OPENAI'), true)
  assert.equal(isAdminAiProvider('CLAUDE'), false)

  const invalidCases = [
    null,
    undefined,
    'string',
    42,
    [],
    {},
    { supportedModels: valid.supportedModels },
    { currentConfig: null, supportedModels: valid.supportedModels },
    { currentConfig: [], supportedModels: valid.supportedModels },
    { currentConfig: { ...valid.currentConfig, activeProvider: 'CLAUDE' }, supportedModels: valid.supportedModels },
    { currentConfig: { ...valid.currentConfig, activeProvider: 'gemini' }, supportedModels: valid.supportedModels },
    { currentConfig: { ...valid.currentConfig, activeProvider: 123 }, supportedModels: valid.supportedModels },
    { currentConfig: { ...valid.currentConfig, geminiModel: '' }, supportedModels: valid.supportedModels },
    { currentConfig: { ...valid.currentConfig, openAiModel: null }, supportedModels: valid.supportedModels },
    { currentConfig: { ...valid.currentConfig, updatedByUserId: 99 }, supportedModels: valid.supportedModels },
    { currentConfig: { ...valid.currentConfig, updatedAt: {} }, supportedModels: valid.supportedModels },
    { currentConfig: valid.currentConfig },
    { currentConfig: valid.currentConfig, supportedModels: null },
    { currentConfig: valid.currentConfig, supportedModels: [] },
    { currentConfig: valid.currentConfig, supportedModels: { GEMINI: valid.supportedModels.GEMINI } },
    { currentConfig: valid.currentConfig, supportedModels: { GEMINI: 'not-array', OPENAI: [] } },
    { currentConfig: valid.currentConfig, supportedModels: { GEMINI: {}, OPENAI: [] } },
    { currentConfig: valid.currentConfig, supportedModels: { GEMINI: [null], OPENAI: [] } },
    { currentConfig: valid.currentConfig, supportedModels: { GEMINI: ['gemini-3.5-flash'], OPENAI: [] } },
    { currentConfig: valid.currentConfig, supportedModels: { GEMINI: [{ id: '', name: 'Bad', isDefault: true }], OPENAI: [] } },
    { currentConfig: valid.currentConfig, supportedModels: { GEMINI: [{ id: 'g1', name: 'G1', isDefault: 'yes' }], OPENAI: [] } },
  ]

  for (const payload of invalidCases) {
    assert.equal(parseAdminAiConfig(payload), null, `expected invalid payload to return null: ${JSON.stringify(payload)}`)
    assert.equal(isValidAdminAiConfig(payload), false)
  }

  const validWithNullMeta = makeValidConfig({
    currentConfig: {
      activeProvider: 'OPENAI',
      geminiModel: 'gemini-3.5-flash',
      openAiModel: 'gpt-5.5',
      updatedByUserId: null,
      updatedAt: null,
    },
  })
  assert.deepEqual(parseAdminAiConfig(validWithNullMeta), validWithNullMeta)
})

test('AdminAiManagementPage handles null, missing currentConfig, missing supportedModels, and bad arrays without crashing and renders inline error/retry', () => {
  const baseSupportedModels = makeValidConfig().supportedModels
  const baseCurrentConfig = makeValidConfig().currentConfig

  const malformedPayloads = [
    ['null payload', null],
    ['missing currentConfig', { supportedModels: baseSupportedModels }],
    ['missing supportedModels', { currentConfig: baseCurrentConfig }],
    ['missing OPENAI array', { currentConfig: baseCurrentConfig, supportedModels: { GEMINI: baseSupportedModels.GEMINI } }],
    ['wrong GEMINI array type', { currentConfig: baseCurrentConfig, supportedModels: { GEMINI: 'gemini-3.5-flash', OPENAI: baseSupportedModels.OPENAI } }],
    ['wrong model item in array', { currentConfig: baseCurrentConfig, supportedModels: { GEMINI: [null], OPENAI: baseSupportedModels.OPENAI } }],
    ['invalid provider enum', { currentConfig: { ...baseCurrentConfig, activeProvider: 'UNKNOWN' }, supportedModels: baseSupportedModels }],
  ]

  for (const [label, payload] of malformedPayloads) {
    let capturedLogModels = null
    let capturedRetry = null
    const mutateCalls = []
    let refetchCalls = 0
    const { AdminAiManagementPage } = createPageHarness({
      configQuery: {
        data: payload,
        isPending: false,
        isError: false,
        isFetching: false,
        refetch: async () => {
          refetchCalls += 1
          return {}
        },
      },
      mutateCalls,
      componentOverrides: {
        AdminAiInlineError: {
          AdminAiInlineError: (props) => {
            capturedRetry = props.onRetry
            return AdminAiInlineError(props)
          },
        },
        AdminAiUsageLogs: {
          AdminAiUsageLogs: (props) => {
            capturedLogModels = props.models
            return AdminAiUsageLogs(props)
          },
        },
      },
    })

    const html = renderToStaticMarkup(React.createElement(AdminAiManagementPage))
    assert.ok(html.includes(enContent.config.loadErrorTitle), `${label}: expected inline error title`)
    assert.ok(html.includes(enContent.config.loadErrorDescription), `${label}: expected inline error description`)
    assert.ok(html.includes(enContent.config.retry), `${label}: expected retry button`)
    assert.ok(html.includes(enContent.header.degraded), `${label}: expected degraded status instead of healthy`)
    assert.ok(!html.includes(enContent.header.healthy), `${label}: must not report healthy for invalid config`)
    assert.ok(!html.includes('admin-ai-config__workspace'), `${label}: must not render runtime config form`)
    assert.ok(!html.includes(enContent.config.save), `${label}: must not render save button`)
    assert.deepEqual(Array.from(capturedLogModels), [], `${label}: expected empty models list`)
    assert.equal(typeof capturedRetry, 'function', `${label}: expected retry handler`)
    capturedRetry()
    assert.equal(refetchCalls, 1, `${label}: expected retry to invoke configQuery.refetch`)
    assert.equal(mutateCalls.length, 0, `${label}: must not submit mutations`)
  }
})

test('AdminAiManagementPage prevents mutation submission even if onSave is triggered from stale/invalid config state', () => {
  const mutateCalls = []
  let capturedRuntimeSave = null

  const invalidHarness = createPageHarness({
    configQuery: { data: { supportedModels: makeValidConfig().supportedModels }, isPending: false, isError: false, isFetching: false, refetch: async () => ({}) },
    mutateCalls,
  })
  const invalidHtml = renderToStaticMarkup(React.createElement(invalidHarness.AdminAiManagementPage))
  assert.ok(!invalidHtml.includes('admin-ai-config'))

  const validConfig = makeValidConfig()
  const validHarness = createPageHarness({
    configQuery: { data: validConfig, isPending: false, isError: false, isFetching: false, refetch: async () => ({}) },
    mutateCalls,
    componentOverrides: {
      AdminAiRuntimeConfig: {
        AdminAiRuntimeConfig: (props) => {
          capturedRuntimeSave = props.onSave
          return AdminAiRuntimeConfig(props)
        },
      },
    },
  })
  const validHtml = renderToStaticMarkup(React.createElement(validHarness.AdminAiManagementPage))
  assert.ok(validHtml.includes(enContent.header.healthy))
  assert.equal(typeof capturedRuntimeSave, 'function')
  capturedRuntimeSave({ activeProvider: 'OPENAI', geminiModel: 'gemini-3.5-flash', openAiModel: 'gpt-5.5' })
  assert.equal(mutateCalls.length, 1)
  assert.deepEqual(mutateCalls[0].payload, {
    activeProvider: 'OPENAI',
    geminiModel: 'gemini-3.5-flash',
    openAiModel: 'gpt-5.5',
  })
})

test('AdminAiManagementPage renders valid payload cleanly with deduplicated models, form options, and localized copy', () => {
  const valid = makeValidConfig()
  valid.supportedModels.OPENAI.push({ id: 'gemini-3.5-flash', name: 'Duplicate ID Model', isDefault: false })

  let capturedModels = null
  const { AdminAiManagementPage } = createPageHarness({
    configQuery: { data: valid, isPending: false, isError: false, isFetching: false, refetch: async () => ({}) },
    localeContent: viContent,
    componentOverrides: {
      AdminAiUsageLogs: {
        AdminAiUsageLogs: (props) => {
          capturedModels = props.models
          return AdminAiUsageLogs(props)
        },
      },
    },
  })

  const html = renderToStaticMarkup(React.createElement(AdminAiManagementPage))
  assert.ok(html.includes(viContent.header.healthy))
  assert.ok(html.includes('admin-ai-config__workspace'))
  assert.ok(html.includes('Gemini 3.5 Flash · Default'))
  assert.ok(html.includes('Gemini 3.5 Pro'))
  assert.ok(html.includes(viContent.config.save))
  assert.ok(!html.includes(viContent.config.loadErrorTitle))
  assert.deepEqual(
    Array.from(capturedModels, (m) => m.id),
    ['gemini-3.5-flash', 'gemini-3.5-pro', 'gpt-5.5', 'gpt-5.5-mini'],
  )
})

test('AdminAiManagementPage keeps loading skeleton when pending before config arrives', () => {
  const { AdminAiManagementPage } = createPageHarness({
    configQuery: { data: undefined, isPending: true, isError: false, isFetching: true, refetch: async () => ({}) },
  })
  const html = renderToStaticMarkup(React.createElement(AdminAiManagementPage))
  assert.ok(html.includes(`data-skeleton="${enContent.config.title}"`))
  assert.ok(html.includes(enContent.header.unknown))
  assert.ok(!html.includes(enContent.config.loadErrorTitle))
})

test('AdminAiOverview does not crash when config is undefined, null, missing currentConfig, or has invalid activeProvider', () => {
  const summaryRows = [
    {
      provider: 'GEMINI',
      model: 'gemini-3.5-flash',
      totalRequests: 10,
      succeededRequests: 9,
      failedRequests: 1,
      inputTokens: 1000,
      outputTokens: 500,
      totalTokens: 1500,
      estimatedCostUsd: '0.0125',
      pricing: null,
    },
  ]

  for (const badConfig of [
    undefined,
    null,
    {},
    { supportedModels: makeValidConfig().supportedModels },
    { currentConfig: null },
    { currentConfig: {} },
    { currentConfig: { activeProvider: 'UNKNOWN' } },
    { currentConfig: { activeProvider: 42 } },
  ]) {
    const html = renderToStaticMarkup(
      React.createElement(AdminAiOverview, {
        config: badConfig,
        content: enContent,
        data: summaryRows,
        isError: false,
        isLoading: false,
        onRetry: () => {},
      }),
    )
    assert.ok(html.includes(enContent.summary.title))
    assert.ok(html.includes('$0.0125'))
    // Overview section heading must not render a provider pill for missing/invalid config
    const headingMatch = html.match(/<header class="admin-ai-section-heading">.*?<\/header>/)
    assert.ok(headingMatch && !headingMatch[0].includes('admin-ai-provider-pill'))
  }

  const validHtml = renderToStaticMarkup(
    React.createElement(AdminAiOverview, {
      config: makeValidConfig(),
      content: enContent,
      data: summaryRows,
      isError: false,
      isLoading: false,
      onRetry: () => {},
    }),
  )
  assert.ok(validHtml.includes('admin-ai-provider-pill--gemini'))
})

test('AdminAiRuntimeConfig guards direct invalid config renders and handles model lookup / invalid updatedAt safely', () => {
  let saveCalls = 0
  for (const invalidConfig of [
    null,
    {},
    { supportedModels: makeValidConfig().supportedModels },
    { currentConfig: makeValidConfig().currentConfig },
    {
      currentConfig: makeValidConfig().currentConfig,
      supportedModels: { GEMINI: null, OPENAI: [] },
    },
    {
      currentConfig: { ...makeValidConfig().currentConfig, activeProvider: 'INVALID' },
      supportedModels: makeValidConfig().supportedModels,
    },
  ]) {
    const html = renderToStaticMarkup(
      React.createElement(AdminAiRuntimeConfig, {
        config: invalidConfig,
        content: enContent,
        isPending: false,
        onSave: () => {
          saveCalls += 1
        },
      }),
    )
    assert.ok(html.includes('role="alert"'))
    assert.ok(html.includes(enContent.config.loadErrorTitle))
    assert.ok(!html.includes(enContent.config.save))
  }
  assert.equal(saveCalls, 0)

  const configWithBadDateAndEmptyModels = makeValidConfig({
    currentConfig: {
      activeProvider: 'OPENAI',
      geminiModel: 'gemini-3.5-flash',
      openAiModel: 'gpt-5.5',
      updatedByUserId: null,
      updatedAt: 'not-a-valid-date',
    },
    supportedModels: {
      GEMINI: [],
      OPENAI: [],
    },
  })
  const safeHtml = renderToStaticMarkup(
    React.createElement(AdminAiRuntimeConfig, {
      config: configWithBadDateAndEmptyModels,
      content: enContent,
      isPending: false,
      onSave: () => {},
    }),
  )
  assert.ok(safeHtml.includes('admin-ai-provider-pill--openai'))
  assert.ok(safeHtml.includes(enContent.config.neverUpdated))
})
