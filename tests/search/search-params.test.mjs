import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

function loadTsModule(relativeUrl, requireMap = {}) {
  const source = readFileSync(new URL(relativeUrl, import.meta.url), 'utf8')
  const exports = {}
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2023,
    },
  }).outputText
  vm.runInNewContext(transpiled, {
    URLSearchParams,
    exports,
    require: (id) => {
      if (id in requireMap) {
        return requireMap[id]
      }
      throw new Error(`Unexpected require: ${id}`)
    },
  })
  return exports
}

const searchParamsMod = loadTsModule('../../src/pages/SearchPage/utils/searchParams.ts')
const searchQueryMod = loadTsModule('../../src/pages/SearchPage/utils/searchQuery.ts', {
  './searchParams': searchParamsMod,
})
const plain = (value) => JSON.parse(JSON.stringify(value))

test('getSearchParams normalizes workMode, level, and page from query strings', () => {
  const parsed = plain(
    searchParamsMod.getSearchParams(
      '?keyword=%20React%20&location=H%C3%A0%20N%E1%BB%99i&workMode=Remote&level=Senior&salary=25000000&page=3',
    ),
  )
  assert.deepEqual(parsed, {
    field: '',
    keyword: 'React',
    level: 'SENIOR',
    location: 'Hà Nội',
    page: 3,
    salary: '25000000',
    sort: '',
    workMode: 'REMOTE',
  })
})

test('getSearchParams falls back to safe defaults for invalid enum and page values', () => {
  const parsed = searchParamsMod.getSearchParams('?workMode=invalid&level=unknown&page=-2')
  assert.equal(parsed.workMode, '')
  assert.equal(parsed.level, '')
  assert.equal(parsed.page, 1)
})

test('toUrlSearchParams omits empty values and page=1 while keeping page>1', () => {
  const page1 = searchParamsMod.toUrlSearchParams({
    ...searchParamsMod.emptySearchParams,
    keyword: 'Backend',
    level: 'SENIOR',
    page: 1,
    workMode: 'REMOTE',
  })
  assert.equal(page1.toString(), 'keyword=Backend&workMode=REMOTE&level=SENIOR')

  const page2 = searchParamsMod.toUrlSearchParams({
    ...searchParamsMod.emptySearchParams,
    keyword: 'Backend',
    page: 2,
  })
  assert.equal(page2.toString(), 'keyword=Backend&page=2')
})

test('getActiveSearchLabels resolves category name, salary, level, and workMode labels', () => {
  const labels = searchParamsMod.getActiveSearchLabels(
    {
      field: 'cat-uuid-123',
      keyword: 'Node.js',
      level: 'SENIOR',
      location: 'TP. Hồ Chí Minh',
      page: 2,
      salary: '25000000',
      sort: 'latest',
      workMode: 'HYBRID',
    },
    {
      fieldOptions: [{ label: 'Công nghệ thông tin', value: 'cat-uuid-123' }],
      levelOptions: [{ label: 'Senior', value: 'SENIOR' }],
      salaryOptions: [{ label: 'Từ 25 triệu', value: '25000000' }],
      workModeOptions: [{ label: 'Hybrid', value: 'HYBRID' }],
    },
  )

  assert.deepEqual(plain(labels), [
    'Node.js',
    'TP. Hồ Chí Minh',
    'Công nghệ thông tin',
    'Hybrid',
    'Senior',
    'Từ 25 triệu',
  ])
})

test('toJobListQuery maps all valid filters including experienceLevel, salaryCurrency, and pagination', () => {
  const query = plain(
    searchQueryMod.toJobListQuery({
      field: 'cat-1',
      keyword: 'C++ Developer',
      level: 'SENIOR',
      location: 'Hà Nội',
      page: 2,
      salary: '25000000',
      sort: 'salary_desc',
      workMode: 'REMOTE',
    }),
  )

  assert.deepEqual(query, {
    categoryId: 'cat-1',
    experienceLevel: 'SENIOR',
    limit: searchQueryMod.DEFAULT_SEARCH_PAGE_SIZE,
    location: 'Hà Nội',
    page: 2,
    q: 'C++ Developer',
    salaryCurrency: 'VND',
    salaryMin: 25000000,
    sort: 'salary_desc',
    workingType: 'REMOTE',
  })
})
