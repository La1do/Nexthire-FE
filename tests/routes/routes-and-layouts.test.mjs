import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, matchRoutes } from 'react-router-dom'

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
      window: globalThis.window,
      document: globalThis.document,
      URLSearchParams,
      Intl,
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

const { common: viCommon } = loadTs('src/i18n/locales/vi/common.ts')
const { common: enCommon } = loadTs('src/i18n/locales/en/common.ts')
const { common: jaCommon } = loadTs('src/i18n/locales/ja/common.ts')
const { adminAiManagement: viAi } = loadTs('src/i18n/locales/vi/pages/adminAiManagement.ts')
const { adminAiManagement: enAi } = loadTs('src/i18n/locales/en/pages/adminAiManagement.ts')
const { adminAiManagement: jaAi } = loadTs('src/i18n/locales/ja/pages/adminAiManagement.ts')
const { adminUsers: viAdminUsers } = loadTs('src/i18n/locales/vi/pages/adminUsers.ts')
const { adminDashboard: viAdminDashboard } = loadTs('src/i18n/locales/vi/pages/adminDashboard.ts')
const { adminSettings: viAdminSettings } = loadTs('src/i18n/locales/vi/pages/adminSettings.ts')
const { profile: viProfile } = loadTs('src/i18n/locales/vi/pages/profile.ts')
const { candidateCvs: viCandidateCvs } = loadTs('src/i18n/locales/vi/pages/candidateCvs.ts')
const { candidateSettings: viCandidateSettings } = loadTs('src/i18n/locales/vi/pages/candidateSettings.ts')
const { recruiterHome: viRecruiterHome } = loadTs('src/i18n/locales/vi/pages/recruiterHome.ts')
const { adminJobs: viAdminJobs } = loadTs('src/i18n/locales/vi/pages/adminJobs.ts')
const { recruiterJobs: viRecruiterJobs } = loadTs('src/i18n/locales/vi/pages/recruiterJobs.ts', { './adminJobs': { adminJobs: viAdminJobs } })
const { recruiterApplications: viRecruiterApps } = loadTs('src/i18n/locales/vi/pages/recruiterApplications.ts')
const { comingSoon: viComingSoon } = loadTs('src/i18n/locales/vi/pages/comingSoon.ts')

function makeTranslations(locale = 'vi') {
  const common = locale === 'en' ? enCommon : locale === 'ja' ? jaCommon : viCommon
  const adminAiManagement = locale === 'en' ? enAi : locale === 'ja' ? jaAi : viAi
  const stub = new Proxy({}, { get: (_t, prop) => (prop === 'routeLabel' ? String(prop) : stub) })
  return {
    common,
    pages: new Proxy(
      {
        adminAiManagement,
        adminDashboard: viAdminDashboard,
        adminSettings: viAdminSettings,
        adminUsers: viAdminUsers,
        profile: viProfile,
        candidateCvs: viCandidateCvs,
        candidateSettings: viCandidateSettings,
        recruiterHome: viRecruiterHome,
        recruiterJobs: viRecruiterJobs,
        recruiterApplications: viRecruiterApps,
        comingSoon: viComingSoon,
      },
      {
        get(target, prop) {
          if (Object.hasOwn(target, prop)) return target[prop]
          return {
            routeLabel: String(prop),
            pageTitle: String(prop),
            pageSubtitle: String(prop),
            sidebarLabel: String(prop),
            form: { createTitle: 'createTitle', editTitle: 'editTitle' },
            detail: { routeLabel: 'detail', pageTitle: 'detail' },
            detailRouteLabel: 'detail',
            candidate: { routeLabel: 'candidate' },
            recruiter: { routeLabel: 'recruiter' },
            hero: { title: String(prop) },
            pages: new Proxy({}, { get: () => ({ hero: { title: 'info' } }) }),
          }
        },
      },
    ),
  }
}

function createSharedMocks({
  locale = 'vi',
  user = null,
  accessToken = null,
} = {}) {
  const t = makeTranslations(locale)
  const toastCalls = []
  const logoutCalls = []
  const navigateCalls = []
  const rrd = require('react-router-dom')

  const componentsMock = {
    BrandMark: ({ label }) => React.createElement('span', { className: 'brand-mark-mock' }, label),
    LanguageSwitch: () => React.createElement('div', { className: 'language-switch-mock' }, locale),
    ConfirmModal: ({ isOpen, title }) =>
      isOpen ? React.createElement('div', { role: 'dialog' }, title) : null,
  }

  const contextMock = {
    useAuth: () => ({
      user,
      isAuthenticated: Boolean(user),
      isHydratingUser: false,
      logout: async () => {
        logoutCalls.push(true)
      },
    }),
    useToast: () => ({
      success: (msg) => toastCalls.push({ kind: 'success', msg }),
      warning: (msg, opts) => toastCalls.push({ kind: 'warning', msg, opts }),
    }),
    getAuthUserDisplayName: (u) => u?.fullName ?? u?.email ?? 'User',
    getInitials: (name) => (name ? name[0].toUpperCase() : '?'),
  }

  const i18nMock = {
    useTranslations: () => t,
    useLocale: () => ({ locale, setLocale: () => {}, translations: t }),
  }

  const apiMock = {
    authTokenStorage: {
      getAccessToken: () => accessToken,
    },
  }

  const adminProfileMenuMock = {
    AdminProfileMenu: ({ user: u }) =>
      React.createElement('div', { className: 'admin-profile-menu-mock' }, u?.email ?? 'guest'),
  }

  const adminNotificationPopoverMock = {
    AdminNotificationPopover: () => React.createElement('div', { className: 'admin-notif-mock' }),
  }

  const userNotificationPopoverMock = {
    UserNotificationPopover: () => React.createElement('div', { className: 'user-notif-mock' }),
  }

  const adminTopbarSearchMod = loadTs('src/layouts/components/AdminTopbarSearch.tsx', {
    'react-router-dom': rrd,
    '../../assets/icons/admin': {
      DismissIcon: () => React.createElement('span'),
      SearchIcon: () => React.createElement('span'),
    },
  })

  const aiManagementLayoutMod = loadTs('src/layouts/AiManagementLayout.tsx', {
    'react-router-dom': rrd,
    '../context': contextMock,
    '../i18n': i18nMock,
    '../pages/_components': componentsMock,
    './components/AdminProfileMenu': adminProfileMenuMock,
  })

  const adminLayoutMod = loadTs('src/layouts/AdminLayout.tsx', {
    'react-router-dom': rrd,
    '../context': contextMock,
    '../i18n': i18nMock,
    '../pages/_components': componentsMock,
    './components/AdminNotificationPopover': adminNotificationPopoverMock,
    './components/AdminProfileMenu': adminProfileMenuMock,
    './components/AdminTopbarSearch': adminTopbarSearchMod,
  })

  const candidateLayoutMod = loadTs('src/layouts/CandidateLayout.tsx', {
    'react-router-dom': rrd,
    '../context': contextMock,
    '../i18n': i18nMock,
    '../pages/_components': componentsMock,
    './components/UserNotificationPopover': userNotificationPopoverMock,
    '../pages/_utils/userAvatar': { getUserAvatarSources: () => [], getUserInitials: () => 'U' },
    '../hooks/useResolvedAvatar': { useResolvedAvatar: () => ({ src: null, onError: () => {} }) },
  })

  const recruiterLayoutMod = loadTs('src/layouts/RecruiterLayout.tsx', {
    'react-router-dom': rrd,
    '../context': contextMock,
    '../i18n': i18nMock,
    '../pages/_components': componentsMock,
    './components/UserNotificationPopover': userNotificationPopoverMock,
  })

  const blankLayoutMod = loadTs('src/layouts/BlankLayout.tsx')

  const pageStub = (name) => () => React.createElement('div', { 'data-page': name }, name)
  const routeObjectsMod = loadTs('src/app/routes/routeObjects.tsx', {
    'react-router-dom': rrd,
    '../../layouts/AdminLayout': adminLayoutMod,
    '../../layouts/AiManagementLayout': aiManagementLayoutMod,
    '../../layouts/AuthLayout': { AuthLayout: blankLayoutMod.BlankLayout },
    '../../layouts/BlankLayout': blankLayoutMod,
    '../../layouts/CandidateLayout': candidateLayoutMod,
    '../../layouts/MainLayout': { MainLayout: blankLayoutMod.BlankLayout },
    '../../layouts/RecruiterLayout': recruiterLayoutMod,
    '../../pages/AdminAiManagementPage': { AdminAiManagementPage: pageStub('AdminAiManagementPage') },
    '../../pages/AdminCompaniesPage': { AdminCompaniesPage: pageStub('AdminCompaniesPage') },
    '../../pages/AdminCompanyDetailPage': { AdminCompanyDetailPage: pageStub('AdminCompanyDetailPage') },
    '../../pages/AdminDashboardPage': { AdminDashboardPage: pageStub('AdminDashboardPage') },
    '../../pages/AdminCvTemplatesPage': { AdminCvTemplatesPage: pageStub('AdminCvTemplatesPage') },
    '../../pages/AdminCvTemplateEditorPage': { AdminCvTemplateEditorPage: pageStub('AdminCvTemplateEditorPage') },
    '../../pages/AdminJobsPage': { AdminJobsPage: pageStub('AdminJobsPage') },
    '../../pages/AdminJobModerationPoliciesPage': { AdminJobModerationPoliciesPage: pageStub('AdminJobModerationPoliciesPage') },
    '../../pages/AdminSettingsPage': { AdminSettingsPage: pageStub('AdminSettingsPage') },
    '../../pages/AdminUsersPage': { AdminUsersPage: pageStub('AdminUsersPage') },
    '../../pages/AdminUserDetailPage': { AdminUserDetailPage: pageStub('AdminUserDetailPage') },
    '../../pages/CareerGuidePage': { CareerGuidePage: pageStub('CareerGuidePage') },
    '../../pages/CareerGuideDetailPage': { CareerGuideDetailPage: pageStub('CareerGuideDetailPage') },
    '../../pages/CompaniesPage': { CompaniesPage: pageStub('CompaniesPage') },
    '../../pages/CompanyDetailPage': { CompanyDetailPage: pageStub('CompanyDetailPage') },
    '../../pages/CvBuilderPage': { CvBuilderPage: pageStub('CvBuilderPage') },
    '../../pages/CvTemplatesPage': { CvTemplatesPage: pageStub('CvTemplatesPage') },
    '../../pages/ForgotPasswordPage': { ForgotPasswordPage: pageStub('ForgotPasswordPage') },
    '../../pages/HomePage': { HomePage: pageStub('HomePage') },
    '../../pages/InfoPage': { InfoPage: pageStub('InfoPage') },
    '../../pages/JobDetailPage': { JobDetailPage: pageStub('JobDetailPage') },
    '../../pages/LoginPage': {
      AdminLoginPage: pageStub('AdminLoginPage'),
      CandidateLoginPage: pageStub('CandidateLoginPage'),
      RecruiterLoginPage: pageStub('RecruiterLoginPage'),
    },
    '../../pages/CandidateJobsPage': { CandidateJobsPage: pageStub('CandidateJobsPage') },
    '../../pages/CandidateCvsPage': { CandidateCvsPage: pageStub('CandidateCvsPage') },
    '../../pages/ProfileApplicationsPage': { ProfileApplicationsPage: pageStub('ProfileApplicationsPage') },
    '../../pages/ProfilePage': { ProfilePage: pageStub('ProfilePage') },
    '../../pages/CandidateSettingsPage': { CandidateSettingsPage: pageStub('CandidateSettingsPage') },
    '../../pages/RecruiterApplicationsPage': { RecruiterApplicationsPage: pageStub('RecruiterApplicationsPage') },
    '../../pages/RecruiterCandidatesPage': { RecruiterCandidatesPage: pageStub('RecruiterCandidatesPage') },
    '../../pages/RecruiterCompanyPage': { RecruiterCompanyPage: pageStub('RecruiterCompanyPage') },
    '../../pages/RecruiterHomePage': { RecruiterHomePage: pageStub('RecruiterHomePage') },
    '../../pages/RecruiterJobCreatePage': { RecruiterJobCreatePage: pageStub('RecruiterJobCreatePage') },
    '../../pages/RecruiterJobsPage': {
      RecruiterJobDetailPage: pageStub('RecruiterJobDetailPage'),
      RecruiterJobsPage: pageStub('RecruiterJobsPage'),
    },
    '../../pages/RecruiterSettingsPage': { RecruiterSettingsPage: pageStub('RecruiterSettingsPage') },
    '../../pages/RecruiterVerificationPage': { RecruiterVerificationPage: pageStub('RecruiterVerificationPage') },
    '../../pages/RegisterPage': {
      CandidateRegisterPage: pageStub('CandidateRegisterPage'),
      RecruiterRegisterPage: pageStub('RecruiterRegisterPage'),
    },
    '../../pages/SearchPage': { SearchPage: pageStub('SearchPage') },
  })

  const rrdNavigateProbe = {
    ...rrd,
    Navigate: ({ to, replace }) =>
      React.createElement('div', {
        'data-navigate-replace': String(Boolean(replace)),
        'data-navigate-to': String(to),
      }),
    useNavigate: () => (to, opts) => navigateCalls.push({ to, opts }),
  }

  const routeGuardMod = loadTs('src/app/routes/RouteGuard.tsx', {
    'react-router-dom': rrdNavigateProbe,
    '../../context': contextMock,
    '../../i18n': i18nMock,
    '../../lib/api': apiMock,
  })

  return {
    t,
    rrd,
    toastCalls,
    logoutCalls,
    navigateCalls,
    AiManagementLayout: aiManagementLayoutMod.AiManagementLayout,
    AdminLayout: adminLayoutMod.AdminLayout,
    CandidateLayout: candidateLayoutMod.CandidateLayout,
    RecruiterLayout: recruiterLayoutMod.RecruiterLayout,
    AdminTopbarSearch: adminTopbarSearchMod.AdminTopbarSearch,
    BlankLayout: blankLayoutMod.BlankLayout,
    getRoutes: routeObjectsMod.getRoutes,
    RouteGuard: routeGuardMod.RouteGuard,
  }
}

test('route table registers /ai-management standalone, redirects /admin/ai-management, and removes placeholder/skill routes', () => {
  const env = createSharedMocks()
  const routes = env.getRoutes(env.t)
  const paths = routes.map((r) => r.path)

  assert.ok(paths.includes('/ai-management'))
  assert.ok(paths.includes('/admin/ai-management'))
  assert.ok(!paths.includes('/profile/messages'))
  assert.ok(!paths.includes('/recruiter/messages'))
  assert.ok(!paths.includes('/admin/skill-dictionary'))

  const aiRoute = routes.find((r) => r.path === '/ai-management')
  assert.equal(aiRoute.layout, env.AiManagementLayout)
  assert.deepEqual(JSON.parse(JSON.stringify(aiRoute.access)), {
    kind: 'protected',
    roles: ['ADMIN'],
    loginPath: '/admin/login',
  })

  const legacyAiRoute = routes.find((r) => r.path === '/admin/ai-management')
  assert.equal(legacyAiRoute.layout, env.BlankLayout)
  assert.deepEqual(JSON.parse(JSON.stringify(legacyAiRoute.access)), {
    kind: 'protected',
    roles: ['ADMIN'],
    loginPath: '/admin/login',
  })
  assert.equal(legacyAiRoute.element.type, env.rrd.Navigate)
  assert.equal(legacyAiRoute.element.props.to, '/ai-management')
  assert.equal(legacyAiRoute.element.props.replace, true)
})

test('a recruiter can preview public job content in the recruiter layout', () => {
  const user = { id: 'recruiter-1', role: 'RECRUITER' }
  const env = createSharedMocks({ user, accessToken: 'fixture-token' })
  const routes = env.getRoutes(env.t)
  const route = routes.find(({ path }) => path === '/recruiter/jobs/:id/preview')
  assert.equal(route.layout, env.RecruiterLayout)
  assert.equal(route.element.props.recruiterPreview, true)
  assert.equal(route.businessGate.kind, 'recruiter-company-required')
  const output = renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries: ['/recruiter/jobs/job-1/preview'] },
      React.createElement(env.RouteGuard, { access: route.access }, route.element)),
  )
  assert.match(output, /JobDetailPage/)
  assert.equal(env.logoutCalls.length, 0)
  const publicRoute = routes.find(({ path }) => path === '/jobs/:id')
  assert.deepEqual(Array.from(publicRoute.access.roles), ['CANDIDATE'])
  assert.equal(publicRoute.element.props.recruiterPreview, undefined)
})

test('removed routes fall back to root catch-all and are absent from matchRoutes', () => {
  const env = createSharedMocks()
  const routes = env.getRoutes(env.t)

  for (const removedPath of ['/profile/messages', '/recruiter/messages', '/admin/skill-dictionary']) {
    assert.equal(matchRoutes(routes, removedPath), null, `expected ${removedPath} to be removed`)
  }
  assert.ok(matchRoutes(routes, '/ai-management'))
  assert.ok(matchRoutes(routes, '/admin/ai-management'))
})

test('RouteGuard blocks unauthenticated and non-ADMIN access to /ai-management and /admin/ai-management', () => {
  for (const targetPath of ['/ai-management', '/admin/ai-management']) {
    const guestEnv = createSharedMocks({ user: null, accessToken: null })
    const guestRoute = guestEnv.getRoutes(guestEnv.t).find((r) => r.path === targetPath)
    const guestHtml = renderToStaticMarkup(
      React.createElement(
        guestEnv.rrd.MemoryRouter,
        { initialEntries: [targetPath] },
        React.createElement(
          guestEnv.RouteGuard,
          { access: guestRoute.access },
          React.createElement(guestRoute.layout, null, guestRoute.element),
        ),
      ),
    )
    assert.ok(
      guestHtml.includes(`data-navigate-to="/admin/login?redirect=${encodeURIComponent(targetPath)}&amp;requiredRole=ADMIN&amp;reason=auth-required"`),
      `guest visiting ${targetPath} should redirect to admin login`,
    )
    assert.ok(!guestHtml.includes('AdminAiManagementPage'))
    assert.ok(!guestHtml.includes('ai-standalone-shell'))

    for (const nonAdminRole of ['CANDIDATE', 'RECRUITER']) {
      const roleEnv = createSharedMocks({
        user: { id: 'u-1', role: nonAdminRole, email: 'user@example.com' },
        accessToken: 'tok-1',
      })
      const roleRoute = roleEnv.getRoutes(roleEnv.t).find((r) => r.path === targetPath)
      const roleHtml = renderToStaticMarkup(
        React.createElement(
          roleEnv.rrd.MemoryRouter,
          { initialEntries: [targetPath] },
          React.createElement(
            roleEnv.RouteGuard,
            { access: roleRoute.access },
            React.createElement(roleRoute.layout, null, roleRoute.element),
          ),
        ),
      )
      assert.equal(roleHtml, '', `${nonAdminRole} visiting ${targetPath} must not render page or standalone shell`)
    }
  }
})

test('authenticated ADMIN on /ai-management renders standalone layout without admin sidebar/menu and preserves return to admin', () => {
  for (const [locale, expectedBackText] of [
    ['vi', 'Quay lại trang quản trị'],
    ['en', 'Back to admin'],
    ['ja', '管理画面に戻る'],
  ]) {
    const adminEnv = createSharedMocks({
      locale,
      user: { id: 'admin-1', role: 'ADMIN', email: 'admin@nexhire.vn', fullName: 'Admin User' },
      accessToken: 'admin-token',
    })
    const aiRoute = adminEnv.getRoutes(adminEnv.t).find((r) => r.path === '/ai-management')
    const html = renderToStaticMarkup(
      React.createElement(
        adminEnv.rrd.MemoryRouter,
        { initialEntries: ['/ai-management'] },
        React.createElement(
          adminEnv.RouteGuard,
          { access: aiRoute.access },
          React.createElement(aiRoute.layout, null, aiRoute.element),
        ),
      ),
    )

    assert.ok(html.includes('class="ai-standalone-shell"'))
    assert.ok(html.includes('data-page="AdminAiManagementPage"'))
    assert.ok(html.includes('href="/admin/dashboard"'))
    assert.ok(html.includes(expectedBackText))
    assert.ok(html.includes('language-switch-mock'))
    assert.ok(html.includes('admin-profile-menu-mock'))
    assert.ok(!html.includes('admin-sidebar'))
    assert.ok(!html.includes('admin-topbar-search-wrap'))
    assert.ok(!html.includes('/admin/skill-dictionary'))
  }
})

test('layouts remove messages, skill-dictionary, and AI sidebar/quick-navigation entries', () => {
  const env = createSharedMocks({
    user: { id: 'admin-1', role: 'ADMIN', email: 'admin@nexhire.vn' },
    accessToken: 'admin-token',
  })

  const adminHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/admin/dashboard'] },
      React.createElement(env.AdminLayout, null, React.createElement('div', null, 'body')),
    ),
  )
  assert.ok(!adminHtml.includes('/ai-management'))
  assert.ok(!adminHtml.includes('/admin/ai-management'))
  assert.ok(!adminHtml.includes(env.t.pages.adminAiManagement.sidebarLabel))
  assert.ok(!adminHtml.includes('/admin/skill-dictionary'))
  assert.ok(!adminHtml.includes('Từ điển kỹ năng'))

  const adminSkillTitleHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/admin/skill-dictionary'] },
      React.createElement(env.AdminLayout, null, React.createElement('div', null, 'body')),
    ),
  )
  assert.ok(!adminSkillTitleHtml.includes('<h1 class="admin-topbar__title">Từ điển kỹ năng</h1>'))

  const candidateHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/profile'] },
      React.createElement(env.CandidateLayout, null, React.createElement('div', null, 'body')),
    ),
  )
  assert.ok(!candidateHtml.includes('/profile/messages'))
  assert.ok(candidateHtml.includes('href="/profile/settings"'))

  const recruiterHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/recruiter'] },
      React.createElement(env.RecruiterLayout, null, React.createElement('div', null, 'body')),
    ),
  )
  assert.ok(!recruiterHtml.includes('/recruiter/messages'))
  assert.ok(recruiterHtml.includes('href="/recruiter/settings"'))

  const topbarSearchSource = readFileSync(
    path.resolve(feRoot, 'src/layouts/components/AdminTopbarSearch.tsx'),
    'utf8',
  )
  assert.ok(!topbarSearchSource.includes('/ai-management'))
  assert.ok(!topbarSearchSource.includes('/admin/ai-management'))
  assert.ok(!topbarSearchSource.includes('/admin/skill-dictionary'))
  assert.ok(!topbarSearchSource.includes('quickAi'))
})

test('redirect chain from /admin/ai-management to /ai-management and /admin/login guard terminates without redirect loop', () => {
  const adminEnv = createSharedMocks({
    user: { id: 'admin-1', role: 'ADMIN', email: 'admin@nexhire.vn' },
    accessToken: 'admin-token',
  })
  const adminRoutes = adminEnv.getRoutes(adminEnv.t)
  const legacyRoute = adminRoutes.find((r) => r.path === '/admin/ai-management')
  const standaloneRoute = adminRoutes.find((r) => r.path === '/ai-management')

  // Simulate RouteGuard + BlankLayout + Navigate probe for /admin/ai-management as authenticated ADMIN
  const legacyElementWithProbe = React.createElement(adminEnv.rrd.Navigate, legacyRoute.element.props)
  const legacyGuardHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/admin/ai-management'] },
      React.createElement(
        adminEnv.RouteGuard,
        { access: legacyRoute.access },
        React.createElement(legacyRoute.layout, null, legacyElementWithProbe),
      ),
    ),
  )
  // RouteGuard passes and legacy route resolves to a single replace redirect to /ai-management
  assert.ok(!legacyGuardHtml.includes('/admin/login'))
  assert.equal(legacyRoute.element.props.to, '/ai-management')
  assert.equal(legacyRoute.element.props.replace, true)

  // Target /ai-management renders standalone page & layout with no Navigate redirect
  const standaloneHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/ai-management'] },
      React.createElement(
        adminEnv.RouteGuard,
        { access: standaloneRoute.access },
        React.createElement(standaloneRoute.layout, null, standaloneRoute.element),
      ),
    ),
  )
  assert.ok(standaloneHtml.includes('data-page="AdminAiManagementPage"'))
  assert.ok(!standaloneHtml.includes('data-navigate-to'))

  // Guest redirected to /admin/login?redirect=/ai-management renders AdminLoginPage without looping
  const guestEnv = createSharedMocks({ user: null, accessToken: null })
  const adminLoginRoute = guestEnv.getRoutes(guestEnv.t).find((r) => r.path === '/admin/login')
  const loginHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/admin/login?redirect=%2Fai-management&requiredRole=ADMIN&reason=auth-required'] },
      React.createElement(
        guestEnv.RouteGuard,
        { access: adminLoginRoute.access },
        React.createElement(adminLoginRoute.layout, null, adminLoginRoute.element),
      ),
    ),
  )
  assert.ok(loginHtml.includes('data-page="AdminLoginPage"'))
  assert.ok(!loginHtml.includes('data-navigate-to'))
})

test('AppRoutes catch-all pattern and preserved feature source files remain intact', () => {
  const appSource = readFileSync(path.resolve(feRoot, 'src/app/App.tsx'), 'utf8')
  assert.ok(appSource.includes('<Route element={<Navigate replace to="/" />} path="*" />'))

  for (const preserved of [
    'src/pages/AdminSkillDictionaryPage/index.tsx',
    'src/pages/ComingSoonPage/index.tsx',
    'src/services/admin/adminSkillDictionary.service.ts',
    'src/pages/AdminAiManagementPage/index.tsx',
  ]) {
    assert.ok(existsSync(path.resolve(feRoot, preserved)), `expected ${preserved} to remain preserved`)
  }
})

test('admin CV template gallery and editor routes enforce ADMIN access and AdminLayout titles', () => {
  const env = createSharedMocks({
    user: { id: 'admin-1', role: 'ADMIN', email: 'admin@nexhire.vn' },
    accessToken: 'admin-token',
  })
  const routes = env.getRoutes(env.t)

  for (const pathPattern of [
    '/admin/cv-templates',
    '/admin/cv-templates/new',
    '/admin/cv-templates/:presetId/edit',
  ]) {
    const route = routes.find((r) => r.path === pathPattern)
    assert.ok(route, `missing route ${pathPattern}`)
    assert.equal(route.layout, env.AdminLayout)
    assert.deepEqual(JSON.parse(JSON.stringify(route.access)), {
      kind: 'protected',
      roles: ['ADMIN'],
      loginPath: '/admin/login',
    })
  }

  const candidateEnv = createSharedMocks({
    user: { id: 'c-1', role: 'CANDIDATE', email: 'c@example.com' },
    accessToken: 'tok',
  })
  const createRoute = candidateEnv.getRoutes(candidateEnv.t).find((r) => r.path === '/admin/cv-templates/new')
  const blockedHtml = renderToStaticMarkup(
    React.createElement(
      candidateEnv.rrd.MemoryRouter,
      { initialEntries: ['/admin/cv-templates/new'] },
      React.createElement(
        candidateEnv.RouteGuard,
        { access: createRoute.access },
        React.createElement(createRoute.layout, null, createRoute.element),
      ),
    ),
  )
  assert.equal(blockedHtml, '')
})
