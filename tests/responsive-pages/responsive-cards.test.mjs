import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)

function loadTs(file, mocks = {}, suffix = '') {
  const source = `${readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')}\n${suffix}`
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2023,
    },
  }).outputText
  const exports = {}
  const module = { exports }
  vm.runInNewContext(
    output,
    {
      URLSearchParams,
      exports,
      module,
      require: (id) => (id.endsWith('.css') ? {} : Object.hasOwn(mocks, id) ? mocks[id] : require(id)),
    },
    { filename: file },
  )
  return module.exports
}

const { recruiterCandidates } = loadTs('src/i18n/locales/en/pages/recruiterCandidates.ts')
const { recruiterApplications } = loadTs('src/i18n/locales/en/pages/recruiterApplications.ts')
const { companies: companiesCopy } = loadTs('src/i18n/locales/en/pages/companies.ts')
const { common } = loadTs('src/i18n/locales/en/common.ts')
const jobRoutes = loadTs('src/pages/_utils/jobRoutes.ts')
const jobFormat = loadTs('src/pages/_utils/jobFormat.ts')

const recruiterCss = readFileSync(
  new URL('../../src/pages/RecruiterCandidatesPage/recruiter-candidates.css', import.meta.url),
  'utf8',
).replaceAll('\r\n', '\n')
const companiesCss = readFileSync(
  new URL('../../src/pages/CompaniesPage/companies.css', import.meta.url),
  'utf8',
).replaceAll('\r\n', '\n')

const candidateModule = loadTs(
  'src/pages/RecruiterCandidatesPage/index.tsx',
  {
    'react-router-dom': {
      Link: ({ to, children, ...props }) => React.createElement('a', { href: to, ...props }, children),
      useSearchParams: () => [new URLSearchParams(), () => {}],
    },
    'lucide-react': {
      Search: () => React.createElement('svg', { 'aria-hidden': 'true' }),
    },
    '../../i18n': {
      useLocale: () => ({ locale: 'en' }),
      useTranslations: () => ({
        pages: {
          recruiterCandidates,
          recruiterApplications,
        },
      }),
    },
    '../../lib/api/apiError': {
      getApiErrorEnvelope: () => null,
    },
    '../../services/application.service': {
      applicationService: {
        getRecruiterCandidates: async () => ({ data: [], meta: { page: 1, totalPages: 1, total: 0 } }),
        getRecruiterCandidate: async () => null,
      },
    },
    '../_components': {
      Button: ({ children, ...props }) => React.createElement('button', props, children),
      SelectField: ({ label, value }) => React.createElement('div', { 'data-select': label }, value),
    },
    '../_components/admin/AdminPagination': {
      AdminPagination: () => React.createElement('nav'),
    },
    '../_components/admin/AdminStatCard': {
      AdminStatCard: ({ label, value }) => React.createElement('article', null, `${label}:${value}`),
    },
  },
  'export const __test = { CandidateCard, CandidateDrawer, CandidateFilters };',
)

function createCompaniesModule(asyncState) {
  return loadTs('src/pages/CompaniesPage/index.tsx', {
    'lucide-react': new Proxy(
      {},
      {
        get: () => () => React.createElement('svg', { 'aria-hidden': 'true' }),
      },
    ),
    '../../hooks/useAsync': {
      useAsync: () => asyncState,
    },
    '../../i18n': {
      useLocale: () => ({ locale: 'en' }),
      useTranslations: () => ({
        common,
        pages: { companies: companiesCopy },
      }),
    },
    '../../services/job.service': {
      jobService: {
        getFeaturedCompanies: async () => [],
        getJobs: async () => ({ data: [] }),
      },
    },
    '../_components': {
      Button: ({ children, ...props }) => React.createElement('button', props, children),
      CompanyLogoMark: ({ alt, className, fallbackText }) =>
        React.createElement('span', { className, 'aria-label': alt }, fallbackText),
    },
    '../_utils/jobRoutes': jobRoutes,
    '../_utils/jobFormat': jobFormat,
  })
}

test('RecruiterCandidatesPage decouples stats from admin-users-stats and renders mobile field labels + non-stretched status', () => {
  const { CandidateCard, CandidateDrawer } = candidateModule.__test
  const sourceTsx = readFileSync(
    new URL('../../src/pages/RecruiterCandidatesPage/index.tsx', import.meta.url),
    'utf8',
  )
  assert.ok(!sourceTsx.includes('admin-users-stats'))
  assert.ok(sourceTsx.includes('className="recruiter-candidates-stats"'))

  const cardHtml = renderToStaticMarkup(
    React.createElement(CandidateCard, {
      candidate: {
        candidateId: 'cand-1',
        fullName: 'Nguyen Van A',
        email: 'a@example.com',
        headline: 'Backend Engineer',
        avatarUrl: null,
        skills: [{ name: 'TypeScript', level: 'ADVANCED' }],
        latestJobTitle: 'Senior Backend Platform Engineer With Very Long Title',
        latestStatus: 'OFFERED',
        lastAppliedAt: '2026-11-20T10:00:00.000Z',
        applicationCount: 2,
      },
      locale: 'en',
      onOpen: () => {},
      statusLabels: recruiterApplications.statusLabels,
      translations: recruiterCandidates,
    }),
  )

  assert.ok(cardHtml.includes(`class="recruiter-candidate-card__mobile-label">${recruiterCandidates.results.latestJob}</span>`))
  assert.ok(cardHtml.includes(`class="recruiter-candidate-card__mobile-label">${recruiterCandidates.filters.statusLabel}</span>`))
  assert.ok(cardHtml.includes(`class="recruiter-candidate-card__mobile-label">${recruiterCandidates.results.lastApplied}</span>`))
  assert.ok(cardHtml.includes('class="recruiter-candidate-card__status"'))
  assert.ok(cardHtml.includes('class="recruiter-application-status recruiter-application-status--OFFERED"'))

  const drawerHtml = renderToStaticMarkup(
    React.createElement(CandidateDrawer, {
      candidate: {
        candidateId: 'cand-1',
        fullName: 'Nguyen Van A',
        email: 'a@example.com',
        phone: null,
        location: 'Hanoi',
        headline: 'Backend Engineer',
        avatarUrl: null,
        lastAppliedAt: '2026-11-20T10:00:00.000Z',
        skills: [{ name: 'TypeScript', level: 'ADVANCED' }],
        applications: [
          {
            id: 'app-1',
            jobId: 'job-1',
            jobTitle: 'Backend Engineer',
            submittedAt: '2026-11-20T10:00:00.000Z',
            status: 'SUBMITTED',
          },
        ],
      },
      locale: 'en',
      onClose: () => {},
      statusLabels: recruiterApplications.statusLabels,
      translations: recruiterCandidates,
    }),
  )

  const summaryBlock = drawerHtml.match(/<dl class="recruiter-candidate-drawer__summary">([\s\S]*?)<\/dl>/)
  assert.ok(summaryBlock)
  assert.equal((summaryBlock[1].match(/<dt>/g) ?? []).length, 2)
})

test('RecruiterCandidatesPage CSS fixes laptop table overflow, filter tracks, status stretch, and 2-col drawer summary', () => {
  assert.ok(!recruiterCss.includes('minmax(17rem, 1.35fr)'))
  assert.ok(!recruiterCss.includes('minmax(14rem, 1fr)'))
  assert.ok(recruiterCss.includes('minmax(0, 1.55fr)'))
  assert.ok(recruiterCss.includes('minmax(12rem, 1.4fr)'))
  assert.ok(recruiterCss.includes('.recruiter-candidates-filters>* {\n  min-width: 0;\n}'))
  assert.ok(recruiterCss.includes('.recruiter-candidate-card .recruiter-application-status,\n.recruiter-candidate-history .recruiter-application-status {\n  justify-self: start;\n  max-width: 100%;\n  width: fit-content;\n}'))
  assert.ok(recruiterCss.includes('.recruiter-candidate-drawer__summary {\n  display: grid;\n  gap: 0.75rem;\n  grid-template-columns: repeat(2, minmax(0, 1fr));'))
  assert.ok(recruiterCss.includes('.recruiter-candidate-card__mobile-label {\n  display: none;\n}'))
  assert.ok(recruiterCss.includes('@media (max-width: 1100px)'))
  assert.ok(recruiterCss.includes('@media (max-width: 560px)'))
})

test('CompaniesPage renders compact header, preserved metadata/actions, and long text title attributes for 1-2 cards', () => {
  const longName = 'International Hyperion Quantum Distributed Engineering Corporation Vietnam LLC'
  const longJob = 'Principal Staff Site Reliability & Cloud Platform Infrastructure Engineer (Remote)'
  const { CompaniesPage } = createCompaniesModule({
    loading: false,
    error: null,
    data: {
      featuredCompanies: [
        {
          companyId: 'comp-1',
          companyName: longName,
          companyLogoUrl: null,
          activeJobCount: 3,
          latestPublishedAt: '2026-11-28T00:00:00.000Z',
        },
        {
          companyId: 'comp-2',
          companyName: 'Minimal Co',
          companyLogoUrl: null,
          activeJobCount: 0,
          latestPublishedAt: null,
        },
      ],
      jobs: [
        {
          id: 'job-1',
          companyId: 'comp-1',
          companyName: longName,
          companyLogoUrl: null,
          title: longJob,
          location: 'Ha Noi',
          workingType: 'HYBRID',
          publishedAt: '2026-11-28T00:00:00.000Z',
          skills: ['TypeScript', 'PostgreSQL', 'Docker'],
        },
      ],
    },
  })

  const html = renderToStaticMarkup(React.createElement(CompaniesPage))
  assert.ok(html.includes('class="company-card-header"'))
  assert.ok(html.includes('class="company-card-identity"'))
  assert.ok(html.includes('class="company-card-verified"'))
  assert.ok(html.includes(`title="${longName}"`))
  assert.ok(html.includes(`title="${longJob.replaceAll('&', '&amp;')}"`))
  assert.ok(html.includes(companiesCopy.actions.viewCompany))
  assert.ok(html.includes(companiesCopy.actions.viewJobs))
  assert.ok(html.includes(companiesCopy.card.locations))
  assert.ok(html.includes(companiesCopy.card.workModes))
  assert.ok(html.includes(companiesCopy.card.latestHiring))
  assert.ok(html.includes(companiesCopy.card.noJobs))
  assert.equal((html.match(/class="company-directory-card"/g) ?? []).length, 2)
})

test('CompaniesPage CSS enforces bounded 3/2/1 grid, lighter metadata, ellipsis links, and bottom-aligned actions', () => {
  assert.ok(!companiesCss.includes('auto-fit'))
  assert.ok(companiesCss.includes('grid-template-columns: repeat(3, minmax(0, 1fr));'))
  assert.ok(companiesCss.includes('@media (max-width: 68rem)'))
  assert.ok(companiesCss.includes('grid-template-columns: repeat(2, minmax(0, 1fr));'))
  assert.ok(companiesCss.includes('@media (max-width: 44rem)'))
  assert.ok(companiesCss.includes('grid-template-columns: minmax(0, 1fr);'))
  assert.ok(companiesCss.includes('margin-top: auto;'))
  assert.ok(companiesCss.includes('text-overflow: ellipsis;'))
  assert.ok(companiesCss.includes('-webkit-line-clamp: 2;'))
  assert.ok(companiesCss.includes('@media (max-width: 24rem)'))
})

test('CompaniesPage CSS prevents search/select overflow and badge title squeezing on mobile and desktop', () => {
  assert.ok(companiesCss.includes('grid-template-columns: minmax(0, 1fr) minmax(25.5rem, 0.46fr);'))
  assert.ok(companiesCss.includes('.companies-filter-panel {\n  align-self: center;'))
  assert.ok(companiesCss.includes('grid-template-columns: minmax(0, 1fr);\n  min-width: 0;'))
  assert.ok(companiesCss.includes('.companies-input-wrap {\n  align-items: center;\n  background: var(--color-surface-subtle);\n  border: var(--rule-home-hair) solid var(--color-border-default);\n  border-radius: var(--radius-home-sm);\n  box-sizing: border-box;\n  display: flex;\n  gap: var(--space-xs);\n  max-width: 100%;\n  min-height: 3.25rem;\n  min-width: 0;\n  padding-inline: var(--space-md);'))
  assert.ok(companiesCss.includes('.companies-input-wrap input {\n  background: transparent;\n  border: 0;\n  flex: 1 1 0%;\n  min-width: 0;\n  outline: none;\n  width: 100%;\n}'))
  assert.ok(companiesCss.includes('flex: 1 1 11rem;'))
  assert.ok(companiesCss.includes('@media (max-width: 78rem)'))
  assert.ok(companiesCss.includes('@media (max-width: 24rem) {\n  .company-card-header {\n    align-items: flex-start;\n    flex-direction: column;\n  }\n\n  .company-card-identity {\n    flex: 0 0 auto;\n    width: 100%;\n  }'))
})

test('MainLayout and RecruiterLayout narrow mobile header CSS prevents 320px shell overflow', () => {
  const indexCss = readFileSync(
    new URL('../../src/styles/index.css', import.meta.url),
    'utf8',
  ).replaceAll('\r\n', '\n')
  const mainLayoutCss = readFileSync(
    new URL('../../src/layouts/main-layout.css', import.meta.url),
    'utf8',
  ).replaceAll('\r\n', '\n')
  const recruiterLayoutCss = readFileSync(
    new URL('../../src/layouts/recruiter-layout.css', import.meta.url),
    'utf8',
  ).replaceAll('\r\n', '\n')
  const recruiterLayoutTsx = readFileSync(
    new URL('../../src/layouts/RecruiterLayout.tsx', import.meta.url),
    'utf8',
  )

  assert.ok(!indexCss.includes('min-width: 320px;'))
  assert.ok(!indexCss.includes('.recruiter-topbar__heading {'))
  assert.ok(recruiterLayoutTsx.includes("import './recruiter-layout.css'"))
  assert.ok(recruiterLayoutCss.includes('.recruiter-topbar__heading h1 {'))
  assert.ok(recruiterLayoutCss.includes('overflow-wrap: anywhere;'))
  assert.ok(recruiterLayoutCss.includes('@media (max-width: 560px)'))
  assert.ok(mainLayoutCss.includes('.main-header .main-header-inner {\n    gap: 0.5rem;\n    padding-inline: 0.75rem;\n  }'))
  assert.ok(mainLayoutCss.includes('@media (max-width: 360px)'))
  assert.ok(mainLayoutCss.includes('.main-register-link {\n    display: none;\n  }'))
})
