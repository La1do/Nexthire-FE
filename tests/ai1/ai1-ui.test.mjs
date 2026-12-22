import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

// Existing TypeScript compiler + React SSR; no new test runner/dependencies.
const require = createRequire(import.meta.url)
function loadTs(file, mocks = {}) {
  const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2023 } }).outputText
  const exports = {}
  vm.runInNewContext(output, { exports, require: (id) => id.endsWith('.css') ? {} : Object.hasOwn(mocks, id) ? mocks[id] : require(id) }, { filename: file })
  return exports
}
const { parseHrReviewEnvelope } = loadTs('src/types/hr-review.types.ts')
const { ai1Copy } = loadTs('src/pages/RecruiterApplicationsPage/components/ai1/ai1Copy.ts')
const evidenceDisplay = loadTs('src/pages/RecruiterApplicationsPage/components/ai1/evidenceDisplay.ts')
const { Ai1EvidenceView } = loadTs('src/pages/RecruiterApplicationsPage/components/ai1/Ai1EvidenceView.tsx', { './evidenceDisplay': evidenceDisplay })
const fixtures = JSON.parse(readFileSync(new URL('./fixtures/ai1-hr-review.synthetic.json', import.meta.url), 'utf8'))
function parse(review) { return parseHrReviewEnvelope({ success: true, data: review }, review.applicationId, review.jobId) }
function render(state, locale = 'vi', isMatching = false) {
  return renderToStaticMarkup(React.createElement(Ai1EvidenceView, { state, copy: ai1Copy[locale], isMatching, onRefresh() {} }))
}
const ready = () => structuredClone(fixtures.find((row) => row.scenario === 'CONFIRMED_POSTGRES_AWS').review)

test('all 10 saved synthetic main-worker projections parse (actual contract fixtures)', () => {
  for (const fixture of fixtures) assert.equal(parse(fixture.review).resultId, fixture.review.resultId)
  assert.equal(parseHrReviewEnvelope({ success: true, data: null }, 'a', 'j'), null)
})
test('reject foreign application/job and invalid/safety-unsafe envelopes', () => {
  const source = ready()
  assert.throws(() => parseHrReviewEnvelope({ success: true, data: source }, 'foreign', source.jobId))
  assert.throws(() => parseHrReviewEnvelope({ success: true, data: source }, source.applicationId, 'foreign'))
  for (const mutation of [
    { candidateSupportVerified: true }, { automaticallyReject: true }, { overallFitScore: 90 },
    { hiringDecision: 'SHORTLIST' }, { schemaVersion: 'unknown' }, { baselineDiagnostics: { totalScore: 99 } },
  ]) assert.throws(() => parse({ ...source, ...mutation }))
  assert.throws(() => parseHrReviewEnvelope({ success: false, data: source }, source.applicationId, source.jobId))
})
test('reject out-of-range similarity, support assertion and corrupt component references', () => {
  let value = ready(); value.requirements[0].evidence[0].similarityScore = 101; assert.throws(() => parse(value))
  value = ready(); value.requirements[0].modelSuggestion = 'matched'; assert.throws(() => parse(value))
  value = ready(); value.requirements[0].allOf = [['missing']]; assert.throws(() => parse(value))
  value = ready(); value.assessmentStatus = 'UNAVAILABLE'; assert.throws(() => parse(value))
})
test('null support stays pending, quote/source exact, technical similarity hidden', () => {
  const review = parse(ready())
  review.requirements = [review.requirements[0]]
  review.requirements[0].evidence = review.requirements[0].evidence.slice(0, 1)
  review.requirements[0].evidence[0].text = 'Used PostgreSQL.\nNo AWS experience. <script>alert(1)</script>'
  const html = render({ status: 'loaded', review })
  assert.ok(html.includes('Used PostgreSQL.\nNo AWS experience. &lt;script&gt;alert(1)&lt;/script&gt;'))
  assert.ok(html.includes(ai1Copy.vi.pending))
  assert.ok(!html.includes(' / 100'))
  assert.ok(!html.includes('ai1-evidence__provenance'))
  assert.ok(!html.includes('is-success') && !html.includes('<script>'))
})
test('AND groups, OR alternatives and joint-context warning render faithfully', () => {
  const review = ready(); const q = review.requirements.find((item) => item.components?.length >= 2)
  assert.ok(q)
  review.requirements = [q]
  q.allOf = [[q.components[0].componentId, q.components[1].componentId], [q.components[0].componentId]]
  q.jointContextRequired = true
  const html = render({ status: 'loaded', review: parse(review) }, 'en')
  assert.ok(html.includes(ai1Copy.en.allGroups) && html.includes(ai1Copy.en.oneOf))
  assert.equal((html.match(/One of these items:/g) ?? []).length, 1)
  for (const part of q.components) assert.ok(html.includes(part.text))
  assert.ok(html.includes(ai1Copy.en.joint))
})
test('no current confirmation or save controls rendered in AI1 evidence panel', () => {
  for (const status of ['UNPREPARED', 'DRAFT', 'HR_CONFIRMED', 'STALE', null]) {
    const review = ready(); review.planStatus = status
    const html = render({ status: 'loaded', review: parse(review) })
    assert.ok(html.includes(ai1Copy.vi.pending))
    assert.ok(!html.includes('type="submit"'))
  }
})
test('loading/empty/forbidden/network/invalid/not-performed/unavailable explicit in three locales', () => {
  for (const locale of ['vi', 'en', 'ja']) {
    const copy = ai1Copy[locale]
    assert.ok(render({ status: 'loading' }, locale).includes(copy.loading))
    assert.ok(render({ status: 'loaded', review: null }, locale).includes(copy.empty))
    for (const kind of ['error', 'forbidden', 'invalid']) assert.ok(render({ status: 'error', kind }, locale).includes(copy[kind]))
    for (const [status, label] of [['NOT_PERFORMED', 'notPerformed'], ['UNAVAILABLE', 'unavailable']]) {
      const review = ready(); review.assessmentStatus = status; review.requirements = []
      assert.ok(render({ status: 'loaded', review: parse(review) }, locale).includes(copy[label]))
    }
  }
})
test('overview notices stay visible while passage notices and raw codes stay hidden', () => {
  const review = ready(); review.retrievalWarnings = ['M1_CONTEXT_TRUNCATED', 'FUTURE_WARNING']
  review.requirements = [review.requirements[0]]
  review.requirements[0].evidence[0].reasonCodes = ['EXPLICIT_NEGATION_CUE']
  const html = render({ status: 'loaded', review: parse(review) }, 'en', true)
  assert.ok(!html.includes(ai1Copy.en.warningText.EXPLICIT_NEGATION_CUE))
  assert.ok(html.includes(ai1Copy.en.warningText.M1_CONTEXT_TRUNCATED))
  assert.ok(html.includes(ai1Copy.en.unknownNotice))
  assert.ok(!html.includes('FUTURE_WARNING'))
  assert.ok(html.includes(ai1Copy.en.busy))
})
test('no-evidence and empty-requirements do not imply rejection', () => {
  const review = ready(); review.requirements.forEach((q) => { q.evidence = []; q.components = null; q.allOf = null })
  assert.ok(render({ status: 'loaded', review: parse(review) }).includes(ai1Copy.vi.noEvidence))
  review.requirements = []
  assert.ok(render({ status: 'loaded', review: parse(review) }).includes(ai1Copy.vi.noRequirements))
})

test('new copy preserves Unicode, source semantics and plan-unavailable evidence', () => {
  assert.equal(ai1Copy.vi.navigation, 'Yêu cầu JD')
  assert.equal(ai1Copy.vi.sources.profile, 'Giới thiệu bản thân')
  assert.equal(ai1Copy.ja.navigation, '求人要件')
  for (const locale of ['vi', 'en', 'ja']) for (const value of Object.values(ai1Copy[locale].sources)) assert.ok(!value.includes('?') && !value.includes('\ufffd'))
  for (const [source, evidenceId, expected] of [['project','uuid-opaque/technologies/2',ai1Copy.vi.sources.technology], ['unknown','opaque',ai1Copy.vi.sources.unknown]]) {
    const value = ready(); value.requirements[0].evidence = value.requirements[0].evidence.slice(0, 1)
    Object.assign(value.requirements[0].evidence[0], {source, evidenceId})
    assert.ok(render({status:'loaded', review:parse(value)}).includes(expected))
  }
  const review = ready(); review.planStatus = 'UNAVAILABLE'; review.requirements = [review.requirements[0]]
  const html = render({ status: 'loaded', review: parse(review) })
  assert.ok(html.includes(ai1Copy.vi.planUnavailable) && html.includes('<blockquote>'))
  for (const status of ['NOT_PERFORMED', 'UNAVAILABLE']) {
    review.assessmentStatus = status; review.requirements = []
    assert.ok(!render({ status: 'loaded', review: parse(review) }).includes(ai1Copy.vi.pending))
  }
})
test('identical quotes combine visually without technical scores or raw IDs', () => {
  const review = ready(); const q = review.requirements[0]
  q.evidence.forEach((hit, i) => { hit.text = 'Identical exact text'; hit.similarityScore = 90 - i; hit.evidenceId = `source-${i}` })
  q.evidence[2].reasonCodes = ['EXPLICIT_NEGATION_CUE']
  q.reasonCodes = ['RETRIEVAL_IS_NOT_ENTAILMENT']; q.components = null; q.allOf = null
  review.requirements = [q]
  const html = render({ status: 'loaded', review: parse(review) })
  assert.equal((html.match(/<blockquote>/g) ?? []).length, 1)
  assert.ok(html.includes('Cùng nội dung tại') && html.includes('3 vị trí'))
  assert.ok(!html.includes(' / 100') && !html.includes('source-0'))
  assert.ok(!html.includes(ai1Copy.vi.warningText.EXPLICIT_NEGATION_CUE))
  assert.ok(!html.includes(ai1Copy.vi.warningText.RETRIEVAL_IS_NOT_ENTAILMENT))
  assert.ok(!html.includes('RETRIEVAL_IS_NOT_ENTAILMENT'))
})

test('selected source disclosure opens readable occurrence labels; technical disclosures hidden', () => {
  const review = ready(); const q = review.requirements[0]; q.components = null; q.allOf = null
  q.evidence.forEach((hit, i) => { hit.text = 'Same quote'; hit.evidenceId = `opaque-${i}`; hit.reasonCodes = ['NEW_UNKNOWN_CODE'] })
  review.requirements = [q]
  for (const locale of ['vi','en','ja']) {
    const html = render({status:'loaded', review:parse(review)}, locale)
    const sources = html.match(/<details class="ai1-evidence__sources" open="">(.*?)<\/details>/s)?.[1]
    assert.ok(sources?.includes(ai1Copy[locale].cvSources))
    assert.equal((sources.match(/<li>/g) ?? []).length, 3)
    assert.ok(!sources.includes('opaque-') && !sources.includes('NEW_UNKNOWN_CODE'))
    assert.ok(!html.includes('NEW_UNKNOWN_CODE'))
    const quote = html.match(/<div class="ai1-evidence__quote"[^>]*>[\s\S]*?<details class="ai1-evidence__sources"/)
    assert.ok(quote && !quote[0].includes(ai1Copy[locale].unknownNotice))
    assert.ok(!html.includes('ai1-evidence__provenance'))
  }
})
test('source paths and importance map without guessing unknown values in all locales', () => {
  const paths = [['profile/summary','summary'],['profile/headline','headline'],['skills/uuid','skill'],['experiences/0','experience'],['projects/0','project'],['projects/0/technologies/1','technology'],['educations/0','education'],['certifications/0','certification'],['opaque-uuid','unknown']]
  for (const locale of ['vi','en','ja']) {
    for (const [id,label] of paths) {
      const review=ready(); review.requirements = [review.requirements[0]]
      review.requirements[0].evidence = review.requirements[0].evidence.slice(0, 1)
      Object.assign(review.requirements[0].evidence[0],{source:'FUTURE_SECTION',evidenceId:id})
      const html=render({status:'loaded',review:parse(review)},locale)
      assert.ok(html.includes(ai1Copy[locale].sources[label]))
    }
    for (const importance of ['core','preferred','supplementary','FUTURE_IMPORTANCE']) {
      const review=ready(); review.requirements = [review.requirements[0]]
      review.requirements[0].components[0].importance=importance
      const html=render({status:'loaded',review:parse(review)},locale)
      assert.ok(html.includes(ai1Copy[locale].importance[importance] ?? ai1Copy[locale].importance.unknown))
    }
    for (const code of ['UNREVIEWED_DESCRIPTION_FALLBACK','INCOMPLETE_SEMANTIC_SCORING']) {
      const review=ready(); review.requirements = [review.requirements[0]]
      review.requirements[0].reasonCodes=[code]
      assert.ok(!render({status:'loaded',review:parse(review)},locale).includes(ai1Copy[locale].warningText[code]))
    }
  }
})

test('whole Node.js component and its identical evidence render once, with no one-item logic UI', () => {
  const review = ready(); const q = review.requirements[0]
  const part = structuredClone(q.components[0])
  q.text = part.text = 'Node.js'
  q.evidence = [q.evidence[0]]
  q.evidence[0].text = 'Built a Node.js API.'
  q.evidence[0].similarityScore = 99.99999403953552
  part.evidence = structuredClone(q.evidence)
  part.modelSuggestion = q.modelSuggestion
  part.retrievalStatus = q.retrievalStatus
  part.reasonCodes = structuredClone(q.reasonCodes ?? [])
  part.importance = 'core'
  q.components = [part]; q.allOf = [[part.componentId]]
  review.requirements = [q]
  for (const locale of ['vi', 'en', 'ja']) {
    const html = render({ status: 'loaded', review: parse(review) }, locale)
    assert.equal((html.match(/ai1-evidence__passages/g) ?? []).length, 1)
    assert.equal((html.match(/<blockquote>/g) ?? []).length, 1)
    assert.ok(!html.includes('ai1-evidence__components') && !html.includes('ai1-evidence__logic'))
    assert.ok(html.includes(ai1Copy[locale].importance.core))
    const sourceBody = html.match(/<details class="ai1-evidence__sources"[^>]*>(.*?)<\/details>/s)?.[1]
    assert.ok(sourceBody && !sourceBody.includes('99.99999403953552'))
    assert.ok(!html.includes('100.0 / 100'))
  }
})

test('same passages are referenced without repeating quotes and distinct evidence remains', () => {
  const review = ready(); const q = review.requirements[0]
  const part = structuredClone(q.components[0])
  q.evidence = [q.evidence[0]]; q.evidence[0].text = 'Parent evidence.'
  part.text = 'Different scoped criterion'
  part.evidence = structuredClone(q.evidence); part.reasonCodes = ['EXPLICIT_NEGATION_CUE']
  q.components = [part]; q.allOf = [[part.componentId]]; review.requirements = [q]
  let html = render({ status: 'loaded', review: parse(review) })
  assert.equal((html.match(/ai1-evidence__passages/g) ?? []).length, 1)
  assert.ok(html.includes(ai1Copy.vi.sharedEvidence))
  assert.ok(!html.includes(ai1Copy.vi.warningText.EXPLICIT_NEGATION_CUE))
  assert.ok(html.includes(part.text))
  part.evidence = [{ ...q.evidence[0], evidenceId: 'distinct-evidence', text: 'Different component evidence.' }]
  q.components = [part]
  html = render({ status: 'loaded', review: parse(review) })
  assert.equal((html.match(/ai1-evidence__passages/g) ?? []).length, 2)
  assert.ok(html.includes('Parent evidence.') && html.includes('Different component evidence.'))
  q.evidence = []; part.evidence = []; q.components = [part]
  html = render({ status: 'loaded', review: parse(review) })
  assert.ok(!html.includes(ai1Copy.vi.sharedEvidence))
  assert.ok(html.includes(ai1Copy.vi.noEvidence))
})

test('skill requirement filters out irrelevant passages and highlights exact skill match in skills section', () => {
  const review = ready()
  const q = review.requirements[0]
  q.requirementId = 'skills/0'
  q.text = 'FastAPI'
  q.evidence = [
    { evidenceId: 'skills/fastapi', source: 'skill', text: 'FastAPI', similarityScore: 98.2,
      scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY' },
    // BE sets LEXICAL_ABSENT_PENALTY when keyword is absent → FE filters it out
    { evidenceId: 'projects/0/technologies/1', source: 'project', text: 'GitLab CI', similarityScore: 43.3,
      scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY', reasonCodes: ['LEXICAL_ABSENT_PENALTY'] },
  ]
  q.components = null; q.allOf = null
  review.requirements = [q]

  const html = render({ status: 'loaded', review: parse(review) })
  // Passage 2 ('GitLab CI') must be filtered out — LEXICAL_ABSENT_PENALTY means keyword absent
  assert.ok(html.includes('FastAPI'))
  assert.ok(!html.includes('GitLab CI'))
  // Prominently highlight "✓ Tìm thấy trong mục Kỹ năng"
  assert.ok(html.includes(ai1Copy.vi.foundInSkills))
})

test('filter bar shows intuitive status pills and avoids confusing unprepared/technical tags', () => {
  const review = ready()
  review.planStatus = 'UNPREPARED'
  const html = render({ status: 'loaded', review: parse(review) })
  assert.ok(html.includes(ai1Copy.vi.filterAll))
  assert.ok(html.includes(ai1Copy.vi.filterMatched))
  assert.ok(html.includes(ai1Copy.vi.filterWarning))
  assert.ok(html.includes(ai1Copy.vi.filterMissing))
  assert.ok(!html.includes(ai1Copy.vi.unprepared))
  assert.ok(!html.includes(ai1Copy.vi.technical))
  assert.ok(!html.includes(ai1Copy.vi.how))
})

test('grouped requirement list separates matched and need-review items without technical scores', () => {
  const review = ready()
  const q1 = structuredClone(review.requirements[0])
  q1.requirementId = 'req-1'
  q1.text = 'PostgreSQL'
  q1.retrievalStatus = 'CANDIDATE_EVIDENCE'
  q1.reasonCodes = ['RETRIEVAL_IS_NOT_ENTAILMENT', 'PAIR_THRESHOLD_NOT_RETRIEVAL_CALIBRATED']
  q1.components = null
  q1.allOf = null
  q1.jointContextRequired = false
  q1.evidence = [{ evidenceId: 'experiences/0', source: 'experience', text: 'Managed PostgreSQL databases in production.', similarityScore: 88.0, scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY' }]

  const q2 = structuredClone(review.requirements[0])
  q2.requirementId = 'req-2'
  q2.text = 'Kubernetes'
  q2.retrievalStatus = 'NO_EVIDENCE'
  q2.evidence = []
  q2.components = null
  q2.allOf = null

  const q3 = structuredClone(q1)
  q3.requirementId = 'req-3'
  q3.evidence[0].reasonCodes = ['EXPLICIT_NEGATION_CUE']
  q3.evidence[0].text = 'Never managed PostgreSQL databases in production.'
  review.requirements = [q1, q2, q3]
  const html = render({ status: 'loaded', review: parse(review) })

  assert.match(html, /Đáp ứng<\/span><span class="ai1-evidence__filter-count">1<\/span>/)
  assert.match(html, /Cần lưu ý<\/span><span class="ai1-evidence__filter-count">1<\/span>/)
  assert.match(html, /Chưa đạt<\/span><span class="ai1-evidence__filter-count">1<\/span>/)
  assert.ok(html.includes(ai1Copy.vi.hasEvidenceGroup))
  assert.ok(html.includes(ai1Copy.vi.needReviewGroup))
  assert.ok(html.indexOf(ai1Copy.vi.hasEvidenceGroup) < html.indexOf(ai1Copy.vi.needReviewGroup))
  const matchedDetail = render({ status: 'loaded', review: parse({ ...review, requirements: [q1] }) })
  const warningDetail = render({ status: 'loaded', review: parse({ ...review, requirements: [q3] }) })
  assert.ok(!warningDetail.includes(ai1Copy.vi.warningText.EXPLICIT_NEGATION_CUE))
  assert.ok(!matchedDetail.includes(ai1Copy.vi.warningText.RETRIEVAL_IS_NOT_ENTAILMENT))
  assert.ok(!matchedDetail.includes(ai1Copy.vi.warningText.PAIR_THRESHOLD_NOT_RETRIEVAL_CALIBRATED))
  assert.ok(!html.includes('88.0 / 100'))
  assert.ok(!html.includes(ai1Copy.vi.technical))
})

const workspaceLocaleContext = React.createContext({ locale: 'vi' })
const applicationDetailCopy = loadTs('src/pages/RecruiterApplicationsPage/components/applicationDetailCopy.ts', {
  '../../../i18n/localeContext': { LocaleContext: workspaceLocaleContext },
})
const { findSkillOccurrence, createLatestRequestGuard, ApplicationReviewWorkspace } = loadTs('src/pages/RecruiterApplicationsPage/components/ApplicationReviewWorkspace.tsx', {
  '../../../services/application.service': { applicationService: { getRecruiterApplicationCv: async () => ({}), getRecruiterApplicationMatchingEvidence: async () => ({}) } },
  '../../../services/job.service': { jobService: { getRecruiterJobById: async () => ({}) } },
  '../../../lib/api/apiError': { getApiErrorEnvelope: () => null },
  '../../../types/hr-review.types': { parseHrReviewEnvelope },
  '../../../i18n/localeContext': { LocaleContext: workspaceLocaleContext },
  './applicationDetailCopy': applicationDetailCopy,
  './ai1/Ai1EvidenceView': { Ai1EvidenceView },
  './ai1/ai1Copy': { ai1Copy },
  './PdfCvViewer': { PdfCvViewer: () => React.createElement('div', { className: 'pdf-cv-viewer-mock' }) },
  './HrReviewNotebook': { HrReviewNotebook: () => null },
})

test('source occurrence ignores similarity and does not infer a verified skill', () => {
  const review = ready()
  const qFastApi = structuredClone(review.requirements[0])
  qFastApi.requirementId = 'skills/0'
  qFastApi.text = 'FastAPI'
  qFastApi.evidence = [
    { evidenceId: 'experiences/0', source: 'experience', text: 'Built APIs with FastAPI', similarityScore: 100.0, scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY' },
  ]
  qFastApi.components = null
  qFastApi.allOf = null
  qFastApi.componentAnalysis = 'NOT_PERFORMED'

  const qReact = structuredClone(review.requirements[0])
  qReact.requirementId = 'skills/1'
  qReact.text = 'React'
  qReact.evidence = [
    { evidenceId: 'skills/react', source: 'skill', text: 'React', similarityScore: 92.5, scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY' },
  ]
  qReact.components = null
  qReact.allOf = null
  qReact.componentAnalysis = 'NOT_PERFORMED'

  const qDocker = structuredClone(review.requirements[0])
  qDocker.requirementId = 'skills/2'
  qDocker.text = 'Docker'
  qDocker.evidence = [
    { evidenceId: 'experiences/1', source: 'experience', text: 'Basic container knowledge', similarityScore: 55.0, scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY' },
  ]
  qDocker.components = null
  qDocker.allOf = null
  qDocker.componentAnalysis = 'NOT_PERFORMED'

  review.requirements = [qFastApi, qReact, qDocker]
  const parsed = parse(review)

  assert.equal(findSkillOccurrence('FastAPI', parsed), false) // even similarity 100 is not presence
  assert.equal(findSkillOccurrence('React', parsed), true) // exact literal skills-source occurrence only
  assert.equal(findSkillOccurrence('Docker', parsed), false)
  assert.equal(findSkillOccurrence('Ruby on Rails', parsed), false)
  parsed.requirements[1].evidence[0].similarityScore = 0
  assert.equal(findSkillOccurrence('React', parsed), true) // zero is never upgraded to 100
  assert.equal(findSkillOccurrence('React Native', parsed), false)
  parsed.requirements[1].evidence[0].reasonCodes = ['LEXICAL_ABSENT_PENALTY']
  assert.equal(findSkillOccurrence('React', parsed), false)
})

test('workspace keeps PDF search but never converts retrieval or legacy skills into fit claims', () => {
  const review = ready()
  const qFastApi = structuredClone(review.requirements[0])
  qFastApi.requirementId = 'skills/0'
  qFastApi.text = 'FastAPI'
  qFastApi.evidence = [
    { evidenceId: 'experiences/0', source: 'experience', text: 'Built REST APIs with FastAPI', similarityScore: 100.0, scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY' },
  ]
  qFastApi.components = null
  qFastApi.allOf = null
  qFastApi.componentAnalysis = 'NOT_PERFORMED'

  const qReact = structuredClone(review.requirements[0])
  qReact.requirementId = 'skills/1'
  qReact.text = 'React'
  qReact.evidence = [
    { evidenceId: 'skills/react', source: 'skill', text: 'React', similarityScore: 100.0, scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY' },
  ]
  qReact.components = null
  qReact.allOf = null
  qReact.componentAnalysis = 'NOT_PERFORMED'

  review.requirements = [qFastApi, qReact]
  const parsedReview = parse(review)

  const application = {
    id: 'app-sync-1',
    jobId: 'job-sync-1',
    candidateName: 'Test Candidate',
    skills: [], // empty application.skills!
    matchMatchedSkills: [],
  }

  const job = {
    id: 'job-sync-1',
    title: 'Senior Backend Engineer',
    skills: ['FastAPI', 'React', 'Kubernetes'],
    requirements: 'Requirements text',
    description: 'Job description',
  }

  const html = renderToStaticMarkup(
    React.createElement(ApplicationReviewWorkspace, {
      application,
      job,
      hrReview: parsedReview,
      initialTab: 'criteria',
    }),
  )

  assert.ok(html.includes('Từ khóa để đối chiếu (3)'))
  assert.ok(html.includes('Có từ khóa trong nguồn'))
  assert.ok(html.includes('Cần đối chiếu'))
  for (const unsafe of ['67%', 'Khá phù hợp', 'Rất phù hợp', 'Đã tìm thấy trên CV', 'Kỹ năng đáp ứng yêu cầu', 'Độ khớp AI1:', 'recruiter-match-score-card']) assert.ok(!html.includes(unsafe), unsafe)
  assert.ok(html.includes('recruiter-criteria-skill-pill__soi-btn'))
  assert.ok(html.includes('Tìm trên PDF'))
  const legacyHtml = renderToStaticMarkup(React.createElement(ApplicationReviewWorkspace, {
    application: { ...application, matchMatchedSkills: ['Kubernetes'] }, job, hrReview: null, initialTab: 'criteria',
  }))
  assert.ok(!legacyHtml.includes('Có từ khóa trong nguồn'))
  assert.ok(!legacyHtml.includes('67%'))

  // Fallback labels for cross-check avoid alarming raw "Chưa có dữ liệu"
  assert.ok(html.includes('Xem chi tiết trong CV'))
  assert.ok(html.includes('Thỏa thuận theo năng lực'))
})

test('latest resource requests ignore stale async success, errors and finally after navigation/retry/unmount', async () => {
  const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
  for (const resource of ['cv', 'job']) {
    const guard = createLatestRequestGuard()
    const state = { data: null, error: null, loading: false }
    const read = async request => {
      const current = guard.start(); state.loading = true
      try { const data = await request.promise; if (current()) state.data = data }
      catch { if (current()) state.error = 'failed' }
      finally { if (current()) state.loading = false }
    }
    const a = deferred(), b = deferred()
    const first = read(a), second = read(b)
    b.resolve(`${resource}-B`); await second
    a.resolve(`${resource}-A`); await first
    assert.equal(state.data, `${resource}-B`)
    const retryA = deferred(), retryB = deferred()
    const old = read(retryA), latest = read(retryB)
    retryA.reject(new Error('old')); await old
    assert.equal(state.loading, true); assert.equal(state.error, null)
    guard.invalidate(); retryB.resolve('unmounted'); await latest
    assert.equal(state.data, `${resource}-B`)
  }
})

test('ApplicationReviewWorkspace displays live evidence callout with highlighted snippet in CV tab when jumpTarget is provided', () => {
  const application = {
    id: 'app-callout-1',
    jobId: 'job-callout-1',
    candidateName: 'Test Candidate',
    skills: ['React'],
    matchMatchedSkills: ['React'],
  }

  const html = renderToStaticMarkup(
    React.createElement(ApplicationReviewWorkspace, {
      application,
      initialTab: 'cv',
      jumpTarget: {
        phrase: 'React',
        snippetText: 'Contributed to frontend development using React 18 and TypeScript.',
        source: 'Dự án',
      },
    }),
  )

  // Renders the callout box
  assert.ok(html.includes('recruiter-cv-workspace__evidence-callout'))
  assert.ok(html.includes('Bằng chứng trích xuất từ CV:'))
  assert.ok(html.includes('React'))
  // Snippet text has highlighted mark
  assert.ok(html.includes('<mark class="ai1-evidence__span-highlight">React</mark>'))
  // Guidance for automated PDF highlight
  assert.ok(html.includes('Tìm nguyên văn trên PDF'))
  assert.ok(html.includes('Kết quả tìm và highlight'))
})



const { findPdfTextMatches, findPartialPdfQuote, findPdfLexicalRegions } = loadTs('src/pages/RecruiterApplicationsPage/components/pdfTextSearch.ts')
test('lexical regions derive terms from arbitrary passages, not a technology list', () => {
  for (const [text, query] of [
    ['Managed warehouse inventory reconciliation and coordinated supplier deliveries.', 'Supplier coordination, warehouse inventory, reconciliation workflows.'],
    ['Studied marine biodiversity and coastal habitat restoration.', 'Coastal habitat restoration with biodiversity studies in marine environments.'],
    ['Đối soát chứng từ kế toán và tổng hợp báo cáo doanh thu.', 'Báo cáo doanh thu, chứng từ và đối soát kế toán.'],
  ]) {
    assert.ok(findPdfLexicalRegions(text, query).length > 0)
  }
  assert.equal(findPdfLexicalRegions('Objective design system experience skills', 'system design experience skills').length, 0)
  assert.equal(findPdfLexicalRegions('inventory ' + 'unrelated '.repeat(60) + 'supplier ' + 'unrelated '.repeat(60) + 'reconciliation', 'inventory supplier reconciliation').length, 0)
  assert.equal(findPdfLexicalRegions('wholesale inventories', 'sale inventory reconciliation').length, 0)
})
test('partial PDF location requires majority coverage in ordered substantial runs', () => {
  const quote = 'Backend Developer with practical experience building maintainable APIs and real-time systems. Focused on system design, database management, and writing clean, scalable code for real-world software architecture.'
  const text = quote.replace('Focused on system design', 'Focused on continuously improving knowledge in system design')
  const matches = findPartialPdfQuote(text, quote)
  assert.ok(matches.length >= 2)
  assert.ok(matches.every(match => !text.slice(match.start, match.end).includes('continuously improving')))
  assert.equal(findPartialPdfQuote('Objective: system design and database management.', quote).length, 0)
  assert.equal(findPartialPdfQuote('database management system design', 'system design').length, 0)
})
const { getBestSearchPhrase } = loadTs('src/pages/RecruiterApplicationsPage/components/ai1/Ai1EvidenceView.tsx', { './evidenceDisplay': evidenceDisplay })
test('PDF exact quote normalization keeps specificity, Unicode and all occurrences', () => {
  const count = (text, quote) => findPdfTextMatches(text, quote).length
  assert.equal(count('Objective design. MSSQL (SQL Server)', 'MSSQL (SQL Server)'), 1)
  assert.equal(count('Objective design.', 'relational database design'), 0)
  assert.equal(count('MSSQL (SQL Server) MSSQL (SQL Server)', 'MSSQL (SQL Server)'), 2)
  assert.equal(count(`Distributed data-
base systems`, 'Distributed database systems'), 1)
  assert.equal(count(`SQL
 Server`, 'SQL Server'), 1)
  assert.equal(count('Café ﬁle “SQL”', 'Café file "SQL"'), 1)
  assert.equal(count('cafe', 'café'), 0)
  assert.equal(count('redesign', 'design'), 0)
  assert.equal(count('Architected a mono repo micro-services system with independent NestJSservices and schema-per-service database design.', 'Architected a monorepo microservices system with independent NestJS services and schema-per-service database design.'), 1)
  assert.equal(count('Architected another system with independent services.', 'Architected a monorepo microservices system with independent NestJS services and schema-per-service database design.'), 0)
  assert.equal(count('<img src=x onerror=alert(1)>', '<img src=x onerror=alert(1)>'), 1)
})
test('optional relevantSpan highlights an exact substring without changing evidence or support semantics', () => {
  const review = ready(); const q = review.requirements[0]
  const text = 'Context before. No AWS experience. Context after. <script>unsafe()</script>'
  q.evidence = [{ ...q.evidence[0], text, relevantSpan: 'AWS experience', similarityScore: 100 }]
  q.components = null; q.allOf = null; review.requirements = [q]
  const parsed = parse(review)
  assert.equal(parsed.requirements[0].evidence[0].text, text)
  assert.equal(parsed.requirements[0].evidence[0].similarityScore, 100)
  assert.equal(parsed.candidateSupportVerified, false)
  assert.equal(parsed.requirements[0].verifiedSupport, false)
  assert.equal(parsed.requirements[0].modelSuggestion, null)
  for (const locale of ['vi', 'en', 'ja']) {
    const html = render({ status: 'loaded', review: parsed }, locale)
    assert.ok(html.includes('Context before. No <mark class="ai1-evidence__span-highlight">AWS experience</mark>. Context after. &lt;script&gt;unsafe()&lt;/script&gt;'))
    assert.ok(html.includes(ai1Copy[locale].pending))
    assert.ok(!html.includes('100.0 / 100') && !html.includes('100%'))
  }
})

test('missing, null, empty, malformed or non-exact spans gracefully leave the full quote unhighlighted', () => {
  const text = 'No AWS experience. Café\nSQL Server — full context.'
  for (const span of [undefined, null, '', ' ', '\n', 42, {}, ['AWS'], 'aws', 'Café', 'SQL  Server', 'No AWS experience. Invented text']) {
    const review = ready(); const q = review.requirements[0]
    q.evidence = [{ ...q.evidence[0], text }]
    if (span !== undefined) q.evidence[0].relevantSpan = span
    q.components = null; q.allOf = null; review.requirements = [q]
    const parsed = parse(review)
    assert.equal(parsed.requirements[0].evidence[0].relevantSpan, null)
    const html = render({ status: 'loaded', review: parsed })
    assert.ok(!html.includes('<mark class="ai1-evidence__span-highlight">'))
    assert.ok(html.includes(`<blockquote>${text}</blockquote>`))
  }
})

test('component spans and long-passage disclosures retain full context and escaped exact text', () => {
  const review = ready(); const q = review.requirements[0]
  const span = '<img src=x onerror=unsafe()>'
  const text = 'Context. '.repeat(80) + span + ' No experience claimed. Full ending.'
  q.evidence = []
  q.components = [{ ...q.components[0], text: 'Scoped criterion', evidence: [{ ...ready().requirements[0].evidence[0], text, relevantSpan: span }] }]
  q.allOf = [[q.components[0].componentId]]; review.requirements = [q]
  const html = render({ status: 'loaded', review: parse(review) })
  assert.ok(html.includes('<details class="ai1-evidence__full">'))
  assert.ok(html.includes('<mark class="ai1-evidence__span-highlight">&lt;img src=x onerror=unsafe()&gt;</mark> No experience claimed. Full ending.'))
  assert.ok(!html.includes('<img') && html.includes('Context. '.repeat(80)))
})

test('PDF query is full returned span/quote, never requirement keyword or prefix', () => {
  const hit = { text: 'Built relational systems using MSSQL (SQL Server) over multiple years.', relevantSpan: 'MSSQL (SQL Server)' }
  assert.equal(getBestSearchPhrase(hit), 'MSSQL (SQL Server)')
  assert.equal(getBestSearchPhrase({ ...hit, relevantSpan: 'missing quote' }), hit.text)
  assert.equal(getBestSearchPhrase({ ...hit, relevantSpan: null }), hit.text)
})

test('opens the contextual work passage and preserves the original ranks', () => {
  const review = ready()
  const q = review.requirements[0]
  q.text = 'Use Terraform to manage production AWS infrastructure.'
  q.components = null
  q.allOf = null
  q.evidence = [
    { evidenceId: 'skills/0', source: 'skill', text: 'Terraform', similarityScore: 92.5 },
    { evidenceId: 'projects/0/technologies/0', source: 'project', text: 'AWS ECS', similarityScore: 90 },
    { evidenceId: 'experiences/0', source: 'experience', text: 'Managed production AWS infrastructure with Terraform.', similarityScore: 76 },
  ].map(hit => ({ ...hit, scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY' }))
  review.requirements = [q]
  const html = render({ status: 'loaded', review: parse(review) }, 'en')
  assert.match(html, /aria-pressed="true">Passage 3</)
  assert.match(html, /<blockquote>Managed production AWS infrastructure with Terraform\.<\/blockquote>/)
  assert.ok(!html.includes('76.0 / 100') && html.includes('Passage 1') && html.includes('Passage 2'))
})

test('keeps unrelated quotes collapsed and passages selectable without a yellow notice', () => {
  const review = ready()
  const q = review.requirements[0]
  q.text = 'Prepare and file state sales tax returns.'
  q.evidence = [{ ...q.evidence[0], source: 'education', evidenceId: 'educations/0', text: 'Dental Assisting Diploma' }]
  q.components = null
  q.allOf = null
  review.requirements = [q]
  const html = render({ status: 'loaded', review: parse(review) }, 'en')
  assert.ok(!html.includes('ai1-evidence__notice--warning'))
  assert.match(html, /class="ai1-evidence__quote" hidden=""/)
  assert.match(html, /aria-pressed="false">Passage 1</)
  assert.ok(html.includes('Dental Assisting Diploma'))
})

test('only a skill requirement accepts a listed skill as sufficient context', () => {
  const q = ready().requirements[0]
  Object.assign(q, { requirementId: 'skills/0', text: 'TypeScript', retrievalStatus: 'CANDIDATE_EVIDENCE',
    reasonCodes: [], components: null, allOf: null, jointContextRequired: false, evidence: [
      { evidenceId: 'skills/typescript', source: 'skill', text: 'TypeScript', similarityScore: 100,
        scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY' },
    ] })
  for (const requirementId of ['skills/0', 'v2/skills/0/whole', 'requirements/0']) {
    const review = ready()
    review.requirements = [{ ...q, requirementId }]
    const html = render({ status: 'loaded', review: parse(review) })
    assert.ok(html.includes(requirementId === 'requirements/0' ? 'ai1-evidence__card--warning' : 'ai1-evidence__card--matched'))
  }
  const review = ready()
  review.requirements = [{ ...q, reasonCodes: ['TOOL_MENTION_WITH_NEGATION_REQUIRES_REVIEW'] }]
  assert.ok(render({ status: 'loaded', review: parse(review) }).includes('ai1-evidence__card--warning'))
})

test('REST endpoints can provide context for REST API without skipping work constraints', () => {
  const hit = { evidenceId: 'experiences/0', source: 'experience',
    text: 'Developed NestJS REST endpoints for order creation.', similarityScore: 72 }
  assert.equal(evidenceDisplay.selectEvidencePreview([hit], 'REST API', true).needsContext, false)
  assert.equal(evidenceDisplay.selectEvidencePreview([hit], 'Deploy REST APIs in production.').needsContext, true)
  assert.equal(evidenceDisplay.selectEvidencePreview([{ ...hit, text: 'Never developed REST endpoints.' }], 'REST API', true).needsContext, true)
})

test('a sandbox fragment is not prioritized and a leading limitation remains visible', () => {
  const makeHit = (evidenceId, source, text, reasonCodes = []) => ({ evidenceId, source, text, reasonCodes, similarityScore: 85 })
  const requirement = 'Use Terraform to manage production AWS infrastructure.'
  const tag = makeHit('skills/0', 'skill', 'Terraform')
  const limited = makeHit('experiences/0', 'experience', 'Never used Terraform to manage production AWS infrastructure.', ['EXPLICIT_NEGATION_CUE'])
  const work = makeHit('experiences/1', 'experience', 'Managed production AWS infrastructure with Terraform.')
  let result = evidenceDisplay.selectEvidencePreview([tag, limited], requirement)
  assert.equal(result.index, 0)
  assert.equal(result.needsContext, true)
  result = evidenceDisplay.selectEvidencePreview([limited, work], requirement)
  assert.equal(result.index, 0)
  assert.equal(result.needsContext, true)
})

test('later work evidence resolves a leading passage tool warning without changing retrieval gates', () => {
  const review = ready()
  const q = review.requirements[0]
  const hit = (evidenceId, source, text, similarityScore, reasonCodes = []) => ({
    evidenceId, source, text, similarityScore, reasonCodes,
    scoreMeaning: 'COSINE_RETRIEVAL_SIMILARITY_NOT_SUPPORT_PROBABILITY',
  })
  const topPassage = hit('experiences/0', 'experience', 'Built order processing services with NestJS.', 81)
  const skills = hit('skills/0', 'skill', 'REST API', 76)
  const positive = hit('experiences/1', 'experience', 'Developed REST endpoints for order processing with NestJS.', 72)
  const topWarning = 'TOP_PASSAGE_LACKS_REQUESTED_TOOL_MENTION'
  Object.assign(q, {
    requirementId: 'requirements/0', text: 'Build REST APIs for order processing with NestJS.',
    retrievalStatus: 'CANDIDATE_EVIDENCE', reasonCodes: [topWarning],
    components: null, allOf: null, jointContextRequired: false,
  })
  review.requirements = [q]
  const show = () => render({ status: 'loaded', review: parse(review) }, 'en')
  for (const [number, evidence] of [[2, [topPassage, positive]], [3, [topPassage, skills, positive]]]) {
    q.evidence = evidence
    const html = show()
    assert.match(html, /ai1-evidence__card--matched/)
    assert.ok(html.includes('aria-pressed="true">Passage ' + number + '<'))
    assert.doesNotMatch(html, /Detected keywords|ai1-evidence__keyword-tag/)
  }

  q.evidence = [topPassage, positive]
  for (const status of ['INSUFFICIENT_SIGNAL', 'REVIEW_REQUIRED']) {
    q.retrievalStatus = status
    assert.match(show(), /ai1-evidence__card--warning/)
  }
  q.retrievalStatus = 'CANDIDATE_EVIDENCE'
  q.reasonCodes = [topWarning, 'TOOL_MENTION_WITH_NEGATION_REQUIRES_REVIEW']
  assert.match(show(), /ai1-evidence__card--warning/)
  q.reasonCodes = [topWarning]
  q.evidence = [topPassage, skills]
  assert.match(show(), /ai1-evidence__card--warning/)
  q.evidence = [topPassage, { ...positive, text: 'Never developed REST endpoints for order processing with NestJS.' }]
  assert.match(show(), /ai1-evidence__card--warning/)
  q.evidence = [topPassage, { ...positive, reasonCodes: ['EXPLICIT_NEGATION_CUE'] }]
  assert.match(show(), /ai1-evidence__card--warning/)
})
