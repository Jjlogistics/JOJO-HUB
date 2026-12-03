import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import dotenv from 'dotenv'
import { MongoClient } from 'mongodb'
import { resolveMongoTestConfig, TEST_DATABASE_NAME } from '../src/config/mongoTestConfig.js'

// Isolated test database. Production data must never be touched by tests.
const TEST_DB_NAME = TEST_DATABASE_NAME

// Load backend environment from the local .env without clobbering variables
// already set in the process (e.g. by the CI/shell environment).
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
dotenv.config({ path: join(dirname(fileURLToPath(import.meta.url)), '..', '.env') })

const testMongoConfig = resolveMongoTestConfig(process.env)
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim().length < 32) {
  throw new Error('JWT_SECRET is not configured')
}
if (!process.env.JWT_REFRESH_SECRET || process.env.JWT_REFRESH_SECRET.trim().length < 32) {
  throw new Error('JWT_REFRESH_SECRET is not configured')
}
if (process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET) {
  throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different')
}

// Point the Express app exclusively at the isolated test database.
process.env.MONGODB_URI = testMongoConfig.uri
process.env.MONGODB_DATABASE = testMongoConfig.databaseName
process.env.NODE_ENV = process.env.NODE_ENV || 'test'

export { TEST_DB_NAME }

export function assertTestDatabase(dbName) {
  assert.equal(dbName, TEST_DB_NAME, `Refusing to operate on non-test database: ${dbName}`)
}

// Generate a unique test identity so parallel tests never collide.
export function generateIdentity(suffix = '') {
  const stamp = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`
  return {
    email: `test-${stamp}${suffix ? `-${suffix}` : ''}@example.com`,
    password: `TestPass${stamp.slice(0, 8)}!A`,
    name: `Test User ${stamp}`,
  }
}

export async function connectTestDb({ MongoClientClass = MongoClient } = {}) {
  const client = new MongoClientClass(testMongoConfig.uri, {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
  })
  try {
    await client.connect()
    const db = client.db(TEST_DB_NAME)
    assertTestDatabase(db.databaseName)
    await db.command({ ping: 1 })
    return { client, db }
  } catch (error) {
    await client.close().catch(() => {})
    throw error
  }
}

export async function insertTestUser(db, attrs = {}) {
  const identity = generateIdentity(attrs.suffix)
  const doc = {
    email: attrs.email || identity.email,
    name: attrs.name || identity.name,
    passwordHash: attrs.passwordHash,
    role: attrs.role || 'customer',
    emailVerified: attrs.emailVerified ?? false,
    refreshTokens: attrs.refreshTokens ?? [],
    createdAt: new Date(),
    updatedAt: new Date(),
  }
  const result = await db.collection('users').insertOne(doc)
  return { ...doc, _id: result.insertedId, plainPassword: attrs.password || identity.password }
}

export async function findUserByEmail(db, email) {
  return db.collection('users').findOne({ email })
}

export async function cleanupTestUsers(db, emails) {
  if (!Array.isArray(emails) || emails.length === 0) return
  await db.collection('users').deleteMany({ email: { $in: emails } })
}

export async function countUsers(db) {
  return db.collection('users').countDocuments()
}

// Starts the Express backend bound to the isolated test database.
export async function startBackend({ port = 0, emailService } = {}) {
  const mod = await import('../src/index.js')
  const verificationEmails = []
  const testEmailService = emailService || {
    isConfigured: () => true,
    async sendVerificationEmail(to, token) {
      verificationEmails.push({ to, token })
    },
  }
  const server = await mod.start(port, { emailService: testEmailService })
  const address = server.address()
  const actualPort = typeof address === 'object' ? address.port : address
  // Force-close lingering connections on teardown
  const sockets = new Set()
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)) })
  return {
    app: mod.app,
    env: mod.env,
    server,
    baseUrl: `http://localhost:${actualPort}`,
    port: actualPort,
    verificationEmails,
    close: async () => {
      for (const s of sockets) s.destroy()
      await new Promise((resolve) => server.close(resolve))
      if (typeof mod.closeDatabase === 'function') {
        await mod.closeDatabase()
      } else {
        try {
          const dbMod = await import('../src/config/db.js')
          if (typeof dbMod.closeDatabase === 'function') {
            await dbMod.closeDatabase()
          }
        } catch {}
      }
    },
  }
}

export async function verifyTestEmail(backend, client, email) {
  const message = [...backend.verificationEmails].reverse().find((item) => item.to === email)
  assert.ok(message, `No verification email was sent to ${email}`)
  await client.request('/api/csrf-token')
  const response = await client.request('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token: message.token }),
  })
  assert.equal(response.status, 200, `email verification failed: ${JSON.stringify(response.body)}`)
  return response
}

// Cookie-aware HTTP client that preserves and merges cookies across requests.
export class CookieJar {
  #entries = new Map()

  setCookie(header) {
    if (!header) return
    const part = String(header).split(';')[0]
    const eq = part.indexOf('=')
    if (eq === -1) return
    const name = part.slice(0, eq).trim()
    const value = part.slice(eq + 1).trim()
    if (!name) return
    if (value) this.#entries.set(name, value)
    else this.#entries.delete(name)
  }

  get(name) {
    return this.#entries.get(name)
  }

  remove(name) {
    this.#entries.delete(name)
  }

  clear() {
    this.#entries.clear()
  }

  cookieHeader() {
    return [...this.#entries.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
  }
}

export function createClient(baseUrl) {
  const jar = new CookieJar()
  const allowedOrigin = String(process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .find(Boolean) || 'http://localhost:5173'

  async function request(path, opts = {}) {
    const headers = { ...opts.headers }
    const method = String(opts.method || 'GET').toUpperCase()
    const unsafeMethod = !['GET', 'HEAD', 'OPTIONS'].includes(method)

    if (opts.body && !Object.keys(headers).some((name) => name.toLowerCase() === 'content-type')) {
      headers['content-type'] = 'application/json'
    }

    const cookie = jar.cookieHeader()
    if (cookie) headers.cookie = cookie

    if (unsafeMethod && opts.browserMetadata !== false) {
      if (!headers.origin && !headers.referer && !headers.Origin && !headers.Referer) {
        headers.origin = allowedOrigin
        headers.referer = `${allowedOrigin}/`
      }
    }

    if (unsafeMethod && opts.csrfToken !== false) {
      const hasCsrfHeader = Object.keys(headers).some((name) => name.toLowerCase() === 'x-csrf-token')
      const csrfToken = jar.get('csrfToken')
      if (!hasCsrfHeader && csrfToken) headers['x-csrf-token'] = csrfToken
    }

    const res = await fetch(`${baseUrl}${path}`, { ...opts, headers, redirect: 'manual' })
    for (const setCookie of res.headers.getSetCookie?.() ?? []) {
      jar.setCookie(setCookie)
    }
    const contentType = res.headers.get('content-type') || ''
    let body = null
    if (contentType.includes('application/json')) {
      body = await res.json()
    } else {
      body = await res.text()
    }
    return { status: res.status, statusText: res.statusText, headers: res.headers, body, ok: res.ok }
  }

  return { request, jar }
}
