import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../../src/services/job.service.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
})

function loadJobService(payload) {
  const exports = {}
  vm.runInNewContext(outputText, {
    exports,
    require: () => ({ apiClient: { get: async () => ({ data: payload }) } }),
  })
  return exports.jobService
}

const locations = [null, undefined, '', '  ', '  Hà Nội  ']
const expected = ['Chưa cập nhật', 'Chưa cập nhật', 'Chưa cập nhật', 'Chưa cập nhật', 'Hà Nội']

test('public job lists normalize missing locations and retain pagination', async () => {
  const data = locations.map((location, id) => ({ id, location }))
  const meta = { page: 1, limit: 5, total: 5, totalPages: 1 }
  const service = loadJobService({ success: true, data, meta })
  for (const response of [await service.getJobs(), await service.getJobsByCompany('company')]) {
    assert.deepEqual(Array.from(response.data, (job) => job.location), expected)
    assert.deepEqual(Array.from(response.data, (job) => job.id), [0, 1, 2, 3, 4])
    assert.equal(response.meta, meta)
  }
  assert.equal(data[0].location, null)
})

test('public job detail normalizes location and retains detail fields', async () => {
  for (const [index, location] of locations.entries()) {
    const data = { id: 'job', description: 'Job description', ...(location === undefined ? {} : { location }) }
    const job = await loadJobService({ success: true, data }).getJobById(data.id)
    assert.equal(job.location, expected[index])
    assert.equal(job.description, data.description)
  }
})
