/**
 * Temporary Nexthire-FE screenshot capture script.
 * Not committed to the repository — deleted after use.
 *
 * Captures clean recruiter-friendly screenshots at desktop resolution
 * (1440x900, deviceScaleFactor: 2) plus one mobile view (390x844).
 *
 * Strict rules:
 * - Never intercept page navigation: only 'fetch'/'xhr' resource types are mocked.
 * - All API responses match the exact envelope shape the Axios client expects:
 *   { success: true, data: ..., meta: ... } (ListEnvelope/Envelope).
 * - CV Builder is loaded with the built-in 'modern' template so the canvas shows
 *   a rich resume, not a blank page.
 * - Captures use viewport clipping (no fullPage: true on tall pages); scroll briefly
 *   to trigger animations, then scroll back to top.
 * - Mandatory DOM assertion before every screenshot: fails if body text contains
 *   any Vietnamese error fallback text or raw JSON.
 */

import { chromium } from 'playwright'
import { execSync } from 'child_process'
import { mkdirSync, existsSync } from 'fs'

const BASE_URL = 'http://127.0.0.1:5173'
const VIEWPORT = { width: 1440, height: 900, deviceScaleFactor: 2 }
const MOBILE_VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 2 }
const SCREEN_DIR = 'docs/screenshots'

const ERROR_TEXT = ['Không tải được', 'Chưa tải được', 'Đã có lỗi', 'Trang trắng']

// ---------------------------------------------------------------------------
// Mock API payloads — exact envelope shapes
// ---------------------------------------------------------------------------

const MOCK_JOBS = [
  {
    id: 'job-1',
    title: 'Senior Frontend Engineer',
    companyId: 'company-nexsoft',
    companyName: 'NexSoft Solutions',
    companyLogoUrl: null,
    companyLogoDocumentId: null,
    skills: ['React', 'TypeScript', 'Tailwind CSS', 'Vite'],
    categoryId: 'cat-it',
    employmentType: 'FULL_TIME',
    workingType: 'HYBRID',
    experienceLevel: 'SENIOR',
    location: 'Ho Chi Minh City, Vietnam',
    salaryMin: 25000000,
    salaryMax: 45000000,
    salaryCurrency: 'VND',
    isSalaryVisible: true,
    deadline: '2026-12-31T00:00:00.000Z',
    publishedAt: '2026-11-15T00:00:00.000Z',
  },
  {
    id: 'job-2',
    title: 'Backend Engineer (Node.js)',
    companyId: 'company-cloudscale',
    companyName: 'CloudScale Inc.',
    companyLogoUrl: null,
    companyLogoDocumentId: null,
    skills: ['Node.js', 'PostgreSQL', 'Redis', 'Docker'],
    categoryId: 'cat-it',
    employmentType: 'FULL_TIME',
    workingType: 'REMOTE',
    experienceLevel: 'MIDDLE',
    location: 'Remote',
    salaryMin: 20000000,
    salaryMax: 35000000,
    salaryCurrency: 'VND',
    isSalaryVisible: true,
    deadline: '2026-12-20T00:00:00.000Z',
    publishedAt: '2026-11-10T00:00:00.000Z',
  },
  {
    id: 'job-3',
    title: 'Product Designer',
    companyId: 'company-pixellabs',
    companyName: 'PixelLabs Studio',
    companyLogoUrl: null,
    companyLogoDocumentId: null,
    skills: ['Figma', 'UI Design', 'Prototyping', 'Design System'],
    categoryId: 'cat-design',
    employmentType: 'FULL_TIME',
    workingType: 'HYBRID',
    experienceLevel: 'MIDDLE',
    location: 'Ho Chi Minh City, Vietnam',
    salaryMin: 18000000,
    salaryMax: 30000000,
    salaryCurrency: 'VND',
    isSalaryVisible: true,
    deadline: '2027-01-10T00:00:00.000Z',
    publishedAt: '2026-11-12T00:00:00.000Z',
  },
  {
    id: 'job-4',
    title: 'DevOps Engineer',
    companyId: 'company-infrabase',
    companyName: 'InfraBase Systems',
    companyLogoUrl: null,
    companyLogoDocumentId: null,
    skills: ['AWS', 'Kubernetes', 'Terraform', 'CI/CD'],
    categoryId: 'cat-it',
    employmentType: 'FULL_TIME',
    workingType: 'REMOTE',
    experienceLevel: 'SENIOR',
    location: 'Remote',
    salaryMin: 30000000,
    salaryMax: 55000000,
    salaryCurrency: 'VND',
    isSalaryVisible: true,
    deadline: '2026-12-15T00:00:00.000Z',
    publishedAt: '2026-11-08T00:00:00.000Z',
  },
  {
    id: 'job-5',
    title: 'Fullstack Developer',
    companyId: 'company-nexsoft',
    companyName: 'NexSoft Solutions',
    companyLogoUrl: null,
    companyLogoDocumentId: null,
    skills: ['React', 'Node.js', 'MongoDB', 'GraphQL'],
    categoryId: 'cat-it',
    employmentType: 'FULL_TIME',
    workingType: 'HYBRID',
    experienceLevel: 'JUNIOR',
    location: 'Ho Chi Minh City, Vietnam',
    salaryMin: 15000000,
    salaryMax: 25000000,
    salaryCurrency: 'VND',
    isSalaryVisible: true,
    deadline: '2027-01-15T00:00:00.000Z',
    publishedAt: '2026-11-14T00:00:00.000Z',
  },
  {
    id: 'job-6',
    title: 'QA Engineer',
    companyId: 'company-cloudscale',
    companyName: 'CloudScale Inc.',
    companyLogoUrl: null,
    companyLogoDocumentId: null,
    skills: ['Playwright', 'Selenium', 'Cypress', 'API Testing'],
    categoryId: 'cat-it',
    employmentType: 'CONTRACT',
    workingType: 'REMOTE',
    experienceLevel: 'MIDDLE',
    location: 'Remote',
    salaryMin: 18000000,
    salaryMax: 28000000,
    salaryCurrency: 'VND',
    isSalaryVisible: true,
    deadline: '2026-12-25T00:00:00.000Z',
    publishedAt: '2026-11-09T00:00:00.000Z',
  },
]

const MOCK_JOB_DETAIL = {
  ...MOCK_JOBS[0],
  description:
    'We are looking for a Senior Frontend Engineer to join our product team at NexSoft Solutions. You will build responsive, performant web applications using React 19, TypeScript, and Tailwind CSS, collaborating closely with designers and backend engineers to ship features that help thousands of job seekers and employers connect every day.',
  requirements:
    '• 4+ years of professional frontend experience\n• Deep expertise in React and TypeScript\n• Experience with modern build tools (Vite, TanStack Query)\n• Strong grasp of responsive design and web accessibility\n• Nice to have: Tailwind CSS, Ant Design, Zustand state management',
  benefits:
    'Competitive salary (25–45M VND/month) · Health insurance · 14 annual leave days · Annual performance bonus · Remote work 3 days/week · Learning & conference budget · Modern MacBook Pro workstation',
  numberOfOpenings: 2,
  createdAt: '2026-11-15T00:00:00.000Z',
  updatedAt: '2026-11-20T00:00:00.000Z',
}

const MOCK_FEATURED_COMPANIES = [
  {
    companyId: 'company-nexsoft',
    companyName: 'NexSoft Solutions',
    companyLogoUrl: null,
    companyLogoDocumentId: null,
    activeJobCount: 2,
    latestPublishedAt: '2026-11-15T00:00:00.000Z',
  },
  {
    companyId: 'company-cloudscale',
    companyName: 'CloudScale Inc.',
    companyLogoUrl: null,
    companyLogoDocumentId: null,
    activeJobCount: 1,
    latestPublishedAt: '2026-11-10T00:00:00.000Z',
  },
  {
    companyId: 'company-pixellabs',
    companyName: 'PixelLabs Studio',
    companyLogoUrl: null,
    companyLogoDocumentId: null,
    activeJobCount: 1,
    latestPublishedAt: '2026-11-12T00:00:00.000Z',
  },
]

const MOCK_CATEGORIES = [
  { id: 'cat-it', name: 'Công nghệ thông tin', slug: 'it', description: null, activeJobCount: 5 },
  { id: 'cat-design', name: 'Thiết kế', slug: 'design', description: null, activeJobCount: 1 },
]

const MOCK_HOME_STATS = {
  publishedJobCount: 124,
  activeCompanyCount: 38,
  categoryCount: 6,
}

const MOCK_COMPANY_ME = {
  id: 'company-pro',
  name: 'Mock Pro Company',
  description: 'A leading technology company building modern recruitment platforms.',
  industry: 'Software',
  size: '11-50',
  address: '1 Mock Street, Ho Chi Minh City',
  website: null,
  taxCode: '0000000002',
  foundedYear: 2020,
  mission: null,
  culture: null,
  values: [],
  perks: [],
  status: 'APPROVED',
  completionPercent: 100,
  missingRequiredFields: [],
  canPostJobs: true,
  plan: 'PRO',
  logoUrl: null,
  logoDocumentId: null,
  heroImageUrl: null,
  heroImageDocumentId: null,
  contactEmail: 'contact@company-pro.mock.nexhire',
  contactPhone: null,
  createdAt: '2026-09-01T02:00:00.000Z',
  updatedAt: '2026-09-01T02:00:00.000Z',
  submittedAt: '2026-09-01T02:00:00.000Z',
}

const MOCK_RECRUITER_APPLICATIONS = {
  success: true,
  data: [
    {
      id: 'mock-app-pro-1',
      jobId: 'mock-job-pro-1',
      jobTitle: 'Senior Frontend Engineer',
      companyId: 'company-pro',
      companyName: 'Mock Pro Company',
      candidateId: 'mock-app-pro-1-candidate',
      candidateUserId: 'mock-user-candidate-alpha',
      candidateFullName: 'Candidate Alpha',
      candidateEmail: 'candidate.alpha@candidate.mock.nexhire',
      candidatePhone: null,
      candidateAvatarUrl: null,
      candidateAvatarDocumentId: null,
      cvDocumentId: 'mock-app-pro-1-cv-doc',
      cvFileName: 'candidate.alpha.pdf',
      cvMimeType: 'application/pdf',
      cvSize: 120000,
      cvTitle: 'Candidate Alpha CV',
      cvParseStatus: 'PARSED',
      coverLetter: null,
      status: 'SUBMITTED',
      statusNote: null,
      matchLevel: 'MEDIUM',
      matchScore: 68,
      handlerId: 'mock-user-pro-manager',
      handlerName: 'Pro Manager',
      decidedAt: null,
      createdAt: '2026-09-01T02:00:00.000Z',
      updatedAt: '2026-09-01T02:00:00.000Z',
      submittedAt: '2026-09-01T02:00:00.000Z',
    },
    {
      id: 'mock-app-pro-2',
      jobId: 'mock-job-pro-1',
      jobTitle: 'Senior Frontend Engineer',
      companyId: 'company-pro',
      companyName: 'Mock Pro Company',
      candidateId: 'mock-app-pro-2-candidate',
      candidateUserId: 'mock-user-candidate-beta',
      candidateFullName: 'Candidate Beta',
      candidateEmail: 'candidate.beta@candidate.mock.nexhire',
      candidatePhone: null,
      candidateAvatarUrl: null,
      candidateAvatarDocumentId: null,
      cvDocumentId: 'mock-app-pro-2-cv-doc',
      cvFileName: 'candidate.beta.pdf',
      cvMimeType: 'application/pdf',
      cvSize: 115000,
      cvTitle: 'Candidate Beta CV',
      cvParseStatus: 'PARSED',
      coverLetter: null,
      status: 'SUBMITTED',
      statusNote: null,
      matchLevel: 'HIGH',
      matchScore: 85,
      handlerId: 'mock-user-pro-staff-1',
      handlerName: 'Pro Staff One',
      decidedAt: null,
      createdAt: '2026-09-02T02:00:00.000Z',
      updatedAt: '2026-09-02T02:00:00.000Z',
      submittedAt: '2026-09-02T02:00:00.000Z',
    },
    {
      id: 'mock-app-pro-3',
      jobId: 'mock-job-pro-5',
      jobTitle: 'Product Designer',
      companyId: 'company-pro',
      companyName: 'Mock Pro Company',
      candidateId: 'mock-app-pro-3-candidate',
      candidateUserId: 'mock-user-candidate-gamma',
      candidateFullName: 'Candidate Gamma',
      candidateEmail: 'candidate.gamma@candidate.mock.nexhire',
      candidatePhone: null,
      candidateAvatarUrl: null,
      candidateAvatarDocumentId: null,
      cvDocumentId: 'mock-app-pro-3-cv-doc',
      cvFileName: 'candidate.gamma.pdf',
      cvMimeType: 'application/pdf',
      cvSize: 130000,
      cvTitle: 'Candidate Gamma CV',
      cvParseStatus: 'PARSED',
      coverLetter: null,
      status: 'SUBMITTED',
      statusNote: null,
      matchLevel: 'MEDIUM',
      matchScore: 72,
      handlerId: 'mock-user-pro-staff-3',
      handlerName: 'Pro Staff Three',
      decidedAt: null,
      createdAt: '2026-09-03T02:00:00.000Z',
      updatedAt: '2026-09-03T02:00:00.000Z',
      submittedAt: '2026-09-03T02:00:00.000Z',
    },
  ],
  meta: { page: 1, limit: 100, total: 3, totalPages: 1 },
}

const MOCK_RECRUITER_CANDIDATES = {
  success: true,
  data: [
    {
      id: 'mock-candidate-1',
      candidateId: 'mock-candidate-1',
      candidateUserId: 'mock-user-candidate-alpha',
      fullName: 'Candidate Alpha',
      email: 'candidate.alpha@candidate.mock.nexhire',
      phone: null,
      avatarUrl: null,
      avatarDocumentId: null,
      headline: 'Senior Frontend Engineer',
      location: 'Ho Chi Minh City, Vietnam',
      skills: [
        { name: 'React', level: 'Expert', yearsOfExperience: 5 },
        { name: 'TypeScript', level: 'Advanced', yearsOfExperience: 4 },
        { name: 'Tailwind CSS', level: 'Advanced', yearsOfExperience: 3 },
      ],
      latestApplicationId: 'mock-app-pro-1',
      latestJobId: 'mock-job-pro-1',
      latestJobTitle: 'Senior Frontend Engineer',
      latestStatus: 'SUBMITTED',
      applicationCount: 1,
      lastAppliedAt: '2026-09-01T02:00:00.000Z',
      bestMatchScore: 68,
      bestMatchLevel: 'MEDIUM',
      bestMatchedApplicationId: 'mock-app-pro-1',
      bestMatchedJobId: 'mock-job-pro-1',
      bestMatchedJobTitle: 'Senior Frontend Engineer',
    },
    {
      id: 'mock-candidate-2',
      candidateId: 'mock-candidate-2',
      candidateUserId: 'mock-user-candidate-beta',
      fullName: 'Candidate Beta',
      email: 'candidate.beta@candidate.mock.nexhire',
      phone: null,
      avatarUrl: null,
      avatarDocumentId: null,
      headline: 'Backend Engineer',
      location: 'Remote',
      skills: [
        { name: 'Node.js', level: 'Advanced', yearsOfExperience: 4 },
        { name: 'PostgreSQL', level: 'Intermediate', yearsOfExperience: 3 },
        { name: 'Docker', level: 'Intermediate', yearsOfExperience: 2 },
      ],
      latestApplicationId: 'mock-app-pro-2',
      latestJobId: 'mock-job-pro-1',
      latestJobTitle: 'Senior Frontend Engineer',
      latestStatus: 'SUBMITTED',
      applicationCount: 1,
      lastAppliedAt: '2026-09-02T02:00:00.000Z',
      bestMatchScore: 85,
      bestMatchLevel: 'HIGH',
      bestMatchedApplicationId: 'mock-app-pro-2',
      bestMatchedJobId: 'mock-job-pro-1',
      bestMatchedJobTitle: 'Senior Frontend Engineer',
    },
    {
      id: 'mock-candidate-3',
      candidateId: 'mock-candidate-3',
      candidateUserId: 'mock-user-candidate-gamma',
      fullName: 'Candidate Gamma',
      email: 'candidate.gamma@candidate.mock.nexhire',
      phone: null,
      avatarUrl: null,
      avatarDocumentId: null,
      headline: 'Product Designer',
      location: 'Ho Chi Minh City, Vietnam',
      skills: [
        { name: 'Figma', level: 'Expert', yearsOfExperience: 4 },
        { name: 'UI Design', level: 'Advanced', yearsOfExperience: 3 },
        { name: 'Prototyping', level: 'Intermediate', yearsOfExperience: 2 },
      ],
      latestApplicationId: 'mock-app-pro-3',
      latestJobId: 'mock-job-pro-5',
      latestJobTitle: 'Product Designer',
      latestStatus: 'SUBMITTED',
      applicationCount: 1,
      lastAppliedAt: '2026-09-03T02:00:00.000Z',
      bestMatchScore: 72,
      bestMatchLevel: 'MEDIUM',
      bestMatchedApplicationId: 'mock-app-pro-3',
      bestMatchedJobId: 'mock-job-pro-5',
      bestMatchedJobTitle: 'Product Designer',
    },
  ],
  meta: { page: 1, limit: 20, total: 3, totalPages: 1 },
}

const MOCK_JOB_STATUS_COUNTS = {
  success: true,
  data: {
    DRAFT: 2,
    PUBLISHED: 2,
    PENDING_APPROVAL: 1,
    RETURNED: 1,
  },
}

const MOCK_CV_PRESET_MODERN = {
  success: true,
  data: {
    id: 'modern',
    key: 'modern',
    name: { vi: 'Hiện đại', en: 'Modern', ja: 'モダン' },
    description: { vi: 'Sidebar tối 2 cột', en: 'Two-column modern layout', ja: '2カラムモダンレイアウト' },
    categories: ['it', 'hr'],
    accent: '#1f2937',
    thumbnailUrl: null,
    canvas: null,
    version: 1,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  },
}

const MOCK_AUTH_ME = {
  success: true,
  data: {
    id: 'candidate-mock-1',
    email: 'candidate.anh@mock.nexhire',
    fullName: 'Nguyễn Văn Anh',
    phone: '0901 234 567',
    role: 'CANDIDATE',
    language: 'vi',
    logoUrl: null,
    avatarUrl: null,
    avatarDocumentId: null,
  },
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function jsonResponse(data, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(data) }
}

/**
 * Route interceptor guard: only mock fetch/XHR API requests. Never intercept
 * page navigation (document) requests, otherwise the React app itself is
 * replaced by raw JSON.
 */
function apiRoute(handler) {
  return async (route) => {
    if (!['fetch', 'xhr'].includes(route.request().resourceType())) {
      await route.continue()
      return
    }
    await handler(route)
  }
}

async function injectMockAuth(page, role = 'CANDIDATE') {
  const user =
    role === 'CANDIDATE'
      ? {
          id: 'candidate-mock-1',
          email: 'candidate.anh@mock.nexhire',
          fullName: 'Nguyễn Văn Anh',
          phone: '0901 234 567',
          role: 'CANDIDATE',
          companyId: null,
          companyName: null,
          emailVerified: true,
          avatarUrl: null,
          candidateAvatarUrl: null,
          providerAvatarUrl: null,
          avatarDocumentId: null,
          logoUrl: null,
          language: 'vi',
        }
      : {
          id: 'recruiter-mock-1',
          email: 'owner.pro@mock.nexhire',
          fullName: 'Pro Owner',
          phone: null,
          role: 'RECRUITER',
          companyId: 'company-pro',
          companyName: 'Mock Pro Company',
          emailVerified: true,
          avatarUrl: null,
          candidateAvatarUrl: null,
          providerAvatarUrl: null,
          avatarDocumentId: null,
          logoUrl: null,
          language: 'vi',
          companyRole: 'OWNER',
          companyMemberStatus: 'ACTIVE',
        }

  await page.evaluate(({ user }) => {
    localStorage.setItem('nexhire_access_token', 'mock.access.token')
    localStorage.setItem('nexhire_refresh_token', 'mock.refresh.token')
    localStorage.setItem('nexhire_token_persistence', 'local')
    localStorage.setItem('nexhire_auth_user', JSON.stringify(user))
  }, { user })
}

async function assertCleanPage(page, pageName) {
  const bodyText = await page.evaluate(() => document.body.innerText || '')
  const lower = bodyText.toLowerCase()
  for (const token of ERROR_TEXT) {
    if (lower.includes(token.toLowerCase())) {
      throw new Error(`[${pageName}] Page contains error fallback text: "${token}"`)
    }
  }
  // Body must not be raw JSON (document navigation was intercepted)
  const trimmed = bodyText.trim()
  if (trimmed.startsWith('{') && trimmed.includes('"success"')) {
    throw new Error(`[${pageName}] Page body appears to be raw JSON — document navigation was intercepted`)
  }
  if (bodyText.length < 20) {
    throw new Error(`[${pageName}] Page body is suspiciously short (${bodyText.length} chars)`)
  }
  console.log(`  ✓ DOM assertion passed for ${pageName} (${bodyText.length} chars)`)
}

async function settle(page, ms = 1200) {
  try {
    await page.waitForLoadState('networkidle', { timeout: 20000 })
  } catch {
    // ignore
  }
  await page.waitForTimeout(ms)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

async function capture(page, name) {
  await settle(page)
  await assertCleanPage(page, name)
  await page.screenshot({ path: `${SCREEN_DIR}/${name}.png`, animations: 'disabled' })
  console.log(`✓ captured ${name}.png`)
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-font-subpixel-positioning'],
  })

  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: VIEWPORT.deviceScaleFactor,
  })

  const failedRequests = []
  context.on('requestfailed', (req) => {
    failedRequests.push({ url: req.url(), failure: req.failure?.errorText })
    console.log(`  ⚠ request failed: ${req.url()} — ${req.failure?.errorText}`)
  })
  context.on('console', (msg) => {
    if (msg.type() === 'error') {
      console.log(`  ⚠ console error: ${msg.text()}`)
    }
  })

  // ---- Route interception: mock ONLY fetch/XHR API calls ----

  await context.route('**/jobs', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({
      success: true,
      data: MOCK_JOBS,
      meta: { page: 1, limit: 20, total: MOCK_JOBS.length, totalPages: 1 },
    }))
  }))

  await context.route('**/jobs/*', apiRoute(async (route) => {
    const id = route.request().url().split('/').pop()
    if (id === 'demo') {
      // Sample job used directly by the frontend (no real API shape needed)
      await route.fulfill(jsonResponse({ success: true, data: { ...MOCK_JOB_DETAIL, id: 'demo' } }))
    } else if (id === MOCK_JOB_DETAIL.id) {
      await route.fulfill(jsonResponse({ success: true, data: MOCK_JOB_DETAIL }))
    } else {
      await route.fulfill(jsonResponse(
        { success: false, error: { code: 'JOB.NOT_FOUND', message: 'Job not found' } },
        404,
      ))
    }
  }))

  await context.route('**/jobs/home/stats', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({ success: true, data: MOCK_HOME_STATS }))
  }))

  await context.route('**/jobs/featured-companies', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({ success: true, data: MOCK_FEATURED_COMPANIES }))
  }))

  await context.route('**/jobs/companies/*', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({
      success: true,
      data: MOCK_JOBS.slice(0, 2),
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
    }))
  }))

  await context.route('**/categories', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({ success: true, data: MOCK_CATEGORIES }))
  }))

  await context.route('**/cv-template-presets', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({ success: true, data: [MOCK_CV_PRESET_MODERN.data] }))
  }))

  await context.route('**/cv-template-presets/*', apiRoute(async (route) => {
    const id = route.request().url().split('/').pop()
    if (id === 'modern') {
      await route.fulfill(jsonResponse(MOCK_CV_PRESET_MODERN))
    } else {
      await route.fulfill(jsonResponse(
        { success: false, error: { code: 'NOT_FOUND', message: 'Not found' } },
        404,
      ))
    }
  }))

  await context.route('**/auth/me', apiRoute(async (route) => {
    await route.fulfill(jsonResponse(MOCK_AUTH_ME))
  }))

  await context.route('**/companies/me', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({ success: true, data: MOCK_COMPANY_ME }))
  }))

  await context.route('**/recruiter/applications', apiRoute(async (route) => {
    await route.fulfill(jsonResponse(MOCK_RECRUITER_APPLICATIONS))
  }))

  await context.route('**/recruiter/candidates', apiRoute(async (route) => {
    await route.fulfill(jsonResponse(MOCK_RECRUITER_CANDIDATES))
  }))

  await context.route('**/recruiter/jobs/status-counts', apiRoute(async (route) => {
    await route.fulfill(jsonResponse(MOCK_JOB_STATUS_COUNTS))
  }))

  await context.route('**/saved-jobs', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({ success: true, data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } }))
  }))

  await context.route('**/applications/me', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({
      success: true,
      data: MOCK_RECRUITER_APPLICATIONS.data.map((a) => ({ ...a, handlerId: null })),
      meta: MOCK_RECRUITER_APPLICATIONS.meta,
    }))
  }))

  await context.route('**/api/v1/**', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({ success: true, data: null }))
  }))

  const page = await context.newPage()
  if (!existsSync(SCREEN_DIR)) mkdirSync(SCREEN_DIR, { recursive: true })

  // 1. Home page
  await page.goto(`${BASE_URL}/`)
  await capture(page, '00-home')

  // 2. Job search & filtering
  await page.goto(`${BASE_URL}/search?q=frontend&location=Ho%20Chi%20Minh`)
  await capture(page, '01-job-search')

  // 3. Job detail view — use /jobs/demo which the frontend renders from
  //    SAMPLE_JOB_DETAIL directly (no API dependency).
  await page.goto(`${BASE_URL}/jobs/demo`)
  await capture(page, '02-job-detail')

  // 4. CV templates page
  await page.goto(`${BASE_URL}/cv-templates`)
  await capture(page, '03-cv-templates')

  // 5. CV builder — load built-in 'modern' template so canvas shows a rich resume
  await page.goto(`${BASE_URL}/cv-builder/modern`)
  await capture(page, '04-cv-builder')

  // 6. Application tracking dashboard (protected candidate route) — inject mock auth
  await injectMockAuth(page, 'CANDIDATE')
  await page.goto(`${BASE_URL}/profile/applications`)
  await capture(page, '05-application-tracker')

  // 7. Recruiter dashboard (protected recruiter route)
  await injectMockAuth(page, 'RECRUITER')
  await page.goto(`${BASE_URL}/recruiter`)
  await capture(page, '06-recruiter-dashboard')

  // 8. Mobile responsive — job search on iPhone
  await context.close()
  const mobileContext = await browser.newContext({ viewport: MOBILE_VIEWPORT, deviceScaleFactor: MOBILE_VIEWPORT.deviceScaleFactor })
  await mobileContext.route('**/jobs', apiRoute(async (route) => {
    await route.fulfill(jsonResponse({
      success: true,
      data: MOCK_JOBS,
      meta: { page: 1, limit: 20, total: MOCK_JOBS.length, totalPages: 1 },
    }))
  }))
  const mobilePage = await mobileContext.newPage()
  await mobilePage.goto(`${BASE_URL}/search`)
  await capture(mobilePage, '07-mobile-search')

  await browser.close()

  if (failedRequests.length > 0) {
    console.log(`\n⚠ ${failedRequests.length} request(s) failed during capture (see above).`)
  } else {
    console.log('\n✅ All screenshots captured into docs/screenshots/')
  }
}

main().catch((err) => {
  console.error('Capture failed:', err)
  process.exit(1)
})
