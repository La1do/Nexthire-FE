import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/lib/api/axios.customize.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source.replace('import.meta.env.VITE_API_BASE_URL', 'undefined'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2023 },
}).outputText

function fixture() {
  const storage = () => {
    const values = new Map()
    return { getItem: key => values.get(key) ?? null, setItem: (key, val) => values.set(key, val), removeItem: key => values.delete(key) }
  }
  const localStorage = storage()
  const sessionStorage = storage()
  const window = Object.assign(new EventTarget(), { localStorage, sessionStorage })
  const exports = {}
  const handlers = {}
  let created = 0
  let requests = 0
  let resolveRefresh
  const axios = { create() {
    if (created++) {
      return { post: () => {
        requests++
        return new Promise(resolve => { resolveRefresh = resolve })
      } }
    }
    return {
      interceptors: {
        request: { use: fn => { handlers.request = fn } },
        response: { use: (_fn, fn) => { handlers.reject = fn } },
      },
    }
  } }
  vm.runInNewContext(compiled, {
    exports, window, localStorage, sessionStorage, CustomEvent,
    require(name) {
      return name === 'axios' ? axios : { getApiErrorEnvelope: error => error.response?.data }
    },
  })
  exports.authTokenStorage.setTokens({
    accessToken: 'old-access', refreshToken: 'old-refresh', accessTokenExpiresIn: 900,
    refreshTokenExpiresIn: 604800,
  }, 'session')
  const sign = url => handlers.request({ url, headers: {} })
  const error = (url, status, code, message) => ({
    config: sign(url),
    response: { status, data: { success: false, error: { code, message } } },
  })
  return { ...exports, handlers, sign, error, requests: () => requests, completeRefresh: data => resolveRefresh(data) }
}

for (const [url, code] of [
  ['/recruiter/jobs', 'AUTH.ACCOUNT_NOT_ACTIVE'],
  ['/candidates/me', 'AUTH.ACCOUNT_BANNED'],
]) {
  test(`clears the session for ${url} and reports the admin reason without refreshing`, async () => {
    const f = fixture()
    const notices = []
    const unsubscribe = f.subscribeToSessionRevocation(notice => notices.push(notice))
    await assert.rejects(f.handlers.reject(f.error(url, 403, code, 'Manual review')))
    assert.equal(f.requests(), 0)
    assert.equal(f.authTokenStorage.getAccessToken(), null)
    assert.equal(f.authTokenStorage.getRefreshToken(), null)
    assert.equal(notices[0].code, code)
    assert.equal(notices[0].reason, 'Manual review')
    unsubscribe()
  })
}

test('a late refresh response cannot restore a revoked session', async () => {
  const f = fixture()
  const pending = f.handlers.reject(f.error('/candidates/me', 401, 'COMMON.UNAUTHENTICATED'))
  const done = assert.rejects(pending)
  assert.equal(f.requests(), 1)
  await assert.rejects(f.handlers.reject(f.error('/candidates/me', 403, 'AUTH.ACCOUNT_BANNED', 'Manual review')))
  f.completeRefresh({ data: { data: { tokens: { accessToken: 'late', refreshToken: 'late-refresh' } } } })
  await done
  assert.equal(f.authTokenStorage.getAccessToken(), null)
  assert.equal(f.sign('/auth/login').headers.Authorization, undefined)
})
