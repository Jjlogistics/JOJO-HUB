export const TEST_DATABASE_NAME = 'jojohub_test'

function parseMongoTarget(uri, { requireCredentials = false } = {}) {
  if (typeof uri !== 'string' || !uri.trim()) return null
  try {
    const parsed = new URL(uri)
    if (!['mongodb:', 'mongodb+srv:'].includes(parsed.protocol)) return null
    const rawAuthority = uri.trim().slice(uri.trim().indexOf('://') + 3).split(/[/?#]/, 1)[0]
    const atIndex = rawAuthority.lastIndexOf('@')
    const rawCredentials = atIndex >= 0 ? rawAuthority.slice(0, atIndex) : ''
    let username = ''
    let password = ''
    if (rawCredentials) {
      const separator = rawCredentials.indexOf(':')
      if (separator <= 0) return null
      username = decodeURIComponent(rawCredentials.slice(0, separator))
      password = decodeURIComponent(rawCredentials.slice(separator + 1))
    }
    if (requireCredentials && (!username || !password)) return null
    if (!parsed.hostname || parsed.hostname.includes(',')) return null

    const path = parsed.pathname.replace(/^\/+|\/+$/g, '')
    if (path.includes('/') || path.includes('%')) return null

    return {
      host: parsed.hostname.toLowerCase().replace(/\.$/, ''),
      username,
      database: path,
    }
  } catch {
    return null
  }
}

export function resolveMongoTestConfig(env = process.env) {
  const testUri = typeof env.MONGODB_URI_TEST === 'string' ? env.MONGODB_URI_TEST.trim() : ''
  const regularUri = typeof env.MONGODB_URI === 'string' ? env.MONGODB_URI.trim() : ''
  const testDatabase = typeof env.MONGODB_DATABASE_TEST === 'string'
    ? env.MONGODB_DATABASE_TEST.trim()
    : ''
  const regularDatabase = typeof env.MONGODB_DATABASE === 'string'
    ? env.MONGODB_DATABASE.trim()
    : ''
  const expectedHost = typeof env.MONGODB_TEST_EXPECTED_HOST === 'string'
    ? env.MONGODB_TEST_EXPECTED_HOST.trim().toLowerCase().replace(/\.$/, '')
    : ''
  const testTarget = parseMongoTarget(testUri, { requireCredentials: true })
  const regularTarget = parseMongoTarget(regularUri)

  if (!testTarget || !testTarget.username) {
    throw new Error('A valid authenticated MONGODB_URI_TEST is required.')
  }
  if (testDatabase !== TEST_DATABASE_NAME) {
    throw new Error(`MONGODB_DATABASE_TEST must be ${TEST_DATABASE_NAME}.`)
  }
  if (testTarget.database && testTarget.database !== TEST_DATABASE_NAME) {
    throw new Error(`The database in MONGODB_URI_TEST must be ${TEST_DATABASE_NAME}.`)
  }
  if (!regularDatabase || regularDatabase === TEST_DATABASE_NAME) {
    throw new Error('MONGODB_DATABASE must be configured separately from the test database.')
  }
  if (!regularTarget) {
    throw new Error('A valid regular MONGODB_URI is required to distinguish test and regular targets.')
  }
  if (!expectedHost || testTarget.host !== expectedHost) {
    throw new Error('MONGODB_TEST_EXPECTED_HOST must match the test URI host.')
  }
  if (testUri === regularUri) {
    throw new Error('MONGODB_URI_TEST must not reuse MONGODB_URI.')
  }
  if (testTarget.username === regularTarget.username) {
    throw new Error('The MongoDB test URI must use a dedicated database user.')
  }

  return Object.freeze({
    uri: testUri,
    databaseName: TEST_DATABASE_NAME,
    host: testTarget.host,
  })
}
