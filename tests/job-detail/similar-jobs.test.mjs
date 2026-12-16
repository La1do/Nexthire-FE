import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

function loadUtility(file) {
  const source = readFileSync(new URL(`../../src/pages/SearchPage/utils/${file}.ts`, import.meta.url), 'utf8')
  const exports = {}
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { exports, URLSearchParams })
  return exports
}

const { getAlternativeKeywords, mergeKeywordResults } = loadUtility('alternativeKeywords')
const { getSearchParams, serializeSearchParams, emptySearchParams } = loadUtility('searchParams')

test('OR search survives a URL round trip without changing ordinary keyword search', () => {
  const keyword = 'React | Spring Boot | React'
  const serialized = serializeSearchParams({ ...emptySearchParams, keyword, keywordMatch: 'any', page: 2 })
  const filters = getSearchParams(serialized)
  assert.equal(filters.page, 2)
  assert.deepEqual(Array.from(getAlternativeKeywords(filters)), ['React', 'Spring Boot'])
  assert.equal(getAlternativeKeywords({ ...filters, keywordMatch: undefined }).length, 0)
  assert.equal(serializeSearchParams({ ...filters, keyword: '' }), 'page=2')
})

test('OR includes jobs matching one group even when some jobs match every group', () => {
  const react = { id: 'react', publishedAt: '2026-10-01' }
  const spring = { id: 'spring', publishedAt: null }
  const both = { id: 'both', publishedAt: '2026-09-01' }
  const groups = [[react, both, react], [spring, both]]
  assert.deepEqual(Array.from(mergeKeywordResults(groups, 'relevance'), (job) => job.id), ['both', 'react', 'spring'])
  assert.deepEqual(Array.from(mergeKeywordResults(groups, 'latest'), (job) => job.id), ['react', 'both', 'spring'])
})
