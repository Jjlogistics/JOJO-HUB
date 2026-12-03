import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

// Verifies the startup strategy in src/index.js:
//   - Outside test mode a failed required database connection is fatal (start()
//     rejects) so the host reports a failed deploy instead of a half-live service.
//   - In test mode startup continues (degraded) so the suite can exercise the
//     dbRequiredMiddleware / 503 readiness path.
// Each scenario runs in an isolated child process with a mocked MongoDB driver
// that always fails to connect, so no real database is touched.

const BASE_ENV = {
  JWT_SECRET: 'test-access-secret-0123456789abcdef',
  JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef',
  MONGODB_URI: 'mongodb://u:p@host.invalid/app',
  MONGODB_DATABASE: 'app',
  CORS_ORIGIN: 'http://localhost:5173',
}

function runIsolated(script, extraEnv) {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: new URL('..', import.meta.url),
    encoding: 'utf8',
    env: { ...process.env, ...BASE_ENV, ...extraEnv },
  })
  return result
}

const FAILING_DRIVER = `
  const { MongoClient } = await import('mongodb')
  MongoClient.prototype.connect = async function () { throw Object.assign(new Error('connect failed'), { name: 'MongoParseError', code: 'DATABASE_CONNECTION_FAILED' }) }
  MongoClient.prototype.db = function (name) { return { databaseName: name, async command() { return { ok: 1 } } } }
  MongoClient.prototype.close = async function () {}
`

const WORKING_DRIVER = `
  const { MongoClient } = await import('mongodb')
  MongoClient.prototype.connect = async function () {}
  MongoClient.prototype.db = function (name) {
    return {
      databaseName: name,
      async command() { return { ok: 1 } },
      collection() { return { async findOne() { return null } } },
    }
  }
  MongoClient.prototype.close = async function () {}
`

test('non-test startup rejects when the required database connection fails', () => {
  const result = runIsolated(`
    ${FAILING_DRIVER}
    const mod = await import('./src/index.js')
    let rejected = false
    try {
      await mod.start(0)
    } catch (error) {
      rejected = true
      if (error?.name !== 'MongoParseError') throw error
    }
    if (!rejected) { console.error('STARTUP DID NOT REJECT'); process.exit(1) }
    console.log('REJECTED')
    process.exit(0)
  `, {
    NODE_ENV: 'production',
    CORS_ORIGIN: 'https://store.example.test',
    EMAIL_HOST: 'smtp.example.test',
    EMAIL_PORT: '587',
    EMAIL_USER: 'noreply@example.test',
    EMAIL_PASS: 'test-password',
    FRONTEND_BASE_URL: 'https://store.example.test',
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.match(result.stdout, /REJECTED/)
})

test('test-mode startup continues in degraded mode when the database is unavailable', () => {
  const result = runIsolated(`
    ${FAILING_DRIVER}
    const mod = await import('./src/index.js')
    const server = await mod.start(0)
    const address = server.address()
    const port = typeof address === 'object' ? address.port : address
    const health = await fetch('http://127.0.0.1:' + port + '/api/health')
    const live = await fetch('http://127.0.0.1:' + port + '/api/health/live')
    const healthBody = await health.json()
    if (health.status !== 503) { console.error('EXPECTED 503 GOT ' + health.status); process.exit(1) }
    if (live.status !== 200) { console.error('EXPECTED LIVE 200 GOT ' + live.status); process.exit(1) }
    if (healthBody.database !== 'disconnected') { console.error('EXPECTED disconnected'); process.exit(1) }
    server.close()
    process.exit(0)
  `, { NODE_ENV: 'test' })
  assert.equal(result.status, 0, result.stderr || result.stdout)
})

test('development startup uses the configured CORS origin', () => {
  const result = runIsolated(`
    ${WORKING_DRIVER}
    const mod = await import('./src/index.js')
    const server = await mod.start(0)
    const address = server.address()
    const port = typeof address === 'object' ? address.port : address
    const response = await fetch('http://127.0.0.1:' + port + '/api/auth/register', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        'x-forwarded-for': '198.51.100.42',
        'content-type': 'application/json',
      },
      body: '{}',
    })
    const body = await response.json()
    if (response.status !== 400 || body.error?.code !== 'EMAIL_REQUIRED') {
      console.error('SIGNUP DID NOT REACH REGISTRATION HANDLER', response.status, JSON.stringify(body))
      process.exit(1)
    }
    const disallowed = await fetch('http://127.0.0.1:' + port + '/api/auth/register', {
      method: 'POST',
      headers: {
        origin: 'https://unauthorized.example.invalid',
        'content-type': 'application/json',
      },
      body: '{}',
    })
    if (disallowed.status !== 403) {
      console.error('UNCONFIGURED ORIGIN WAS ACCEPTED', disallowed.status)
      process.exit(1)
    }
    await new Promise((resolve) => server.close(resolve))
    console.log('SIGNUP ORIGIN ACCEPTED')
    process.exit(0)
  `, { NODE_ENV: 'development', CORS_ORIGIN: 'http://localhost:5173' })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.match(result.stdout, /SIGNUP ORIGIN ACCEPTED/)
  assert.doesNotMatch(result.stderr, /ERR_ERL_UNEXPECTED_X_FORWARDED_FOR/)
})

test('repeated startup replaces address and reconciliation route mounts', () => {
  const result = runIsolated(`
    ${WORKING_DRIVER}
    const mod = await import('./src/index.js')
    const firstServer = await mod.start(0)
    const firstRouters = [
      mod.app._addressRouter,
      mod.app._adminOrderExpiryRouter,
      mod.app._adminPaymentReconciliationRouter,
    ]
    const secondServer = await mod.start(0)
    const currentRouters = [
      mod.app._addressRouter,
      mod.app._adminOrderExpiryRouter,
      mod.app._adminPaymentReconciliationRouter,
    ]
    const stack = mod.app._router.stack
    for (let index = 0; index < currentRouters.length; index += 1) {
      if (stack.some((layer) => layer.handle === firstRouters[index])) {
        console.error('STALE ROUTER REMAINS MOUNTED')
        process.exit(1)
      }
      if (stack.filter((layer) => layer.handle === currentRouters[index]).length !== 1) {
        console.error('CURRENT ROUTER IS NOT MOUNTED ONCE')
        process.exit(1)
      }
    }
    await Promise.all([
      new Promise((resolve) => firstServer.close(resolve)),
      new Promise((resolve) => secondServer.close(resolve)),
    ])
    console.log('ROUTERS REPLACED')
    process.exit(0)
  `, { NODE_ENV: 'test' })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.match(result.stdout, /ROUTERS REPLACED/)
})