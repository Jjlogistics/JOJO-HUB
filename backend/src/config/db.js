import { MongoClient } from 'mongodb'
import { TEST_DATABASE_NAME } from './mongoTestConfig.js'

let client = null
let db = null
let connectionStartedAt = null

const endedSessions = new WeakSet()

function safeErrorIdentity(error) {
  return {
    name: error?.name || 'Error',
    ...(typeof error?.code === 'string' || typeof error?.code === 'number'
      ? { code: error.code }
      : {}),
    ...(typeof error?.codeName === 'string' ? { codeName: error.codeName } : {}),
  }
}

export function getMongoConnectionErrorDetails(error) {
  const details = safeErrorIdentity(error)
  if (details.code === undefined) details.code = 'DATABASE_CONNECTION_FAILED'
  const servers = error?.reason?.servers
  if (servers instanceof Map) {
    details.topologyType = error.reason.type || 'unknown'
    details.serverCount = servers.size
    details.serverErrors = [...servers.values()]
      .map((server) => server?.error)
      .filter(Boolean)
      .map(safeErrorIdentity)
  }
  return details
}

function buildClientOptions(env) {
  return {
    serverSelectionTimeoutMS: env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
    connectTimeoutMS: env.MONGODB_CONNECT_TIMEOUT_MS,
    maxPoolSize: env.MONGODB_MAX_POOL_SIZE,
    minPoolSize: env.MONGODB_MIN_POOL_SIZE,
    maxIdleTimeMS: env.MONGODB_MAX_IDLE_TIME_MS,
    socketTimeoutMS: env.MONGODB_SOCKET_TIMEOUT_MS,
    waitQueueTimeoutMS: env.MONGODB_WAIT_QUEUE_TIMEOUT_MS,
    retryWrites: true,
    retryReads: true,
  }
}

async function connect(uri, databaseName, env) {
  if (db) return db
  client = new MongoClient(uri, buildClientOptions(env))
  await client.connect()
  db = client.db(databaseName)
  connectionStartedAt = Date.now()
  await db.command({ ping: 1 })
  return db
}

export async function connectDatabase(env) {
  return connect(env.MONGODB_URI, env.MONGODB_DATABASE, env)
}

export async function connectTestDatabase(env) {
  if (typeof env?.MONGODB_URI_TEST !== 'string' || !env.MONGODB_URI_TEST.trim()) {
    throw new Error('MONGODB_URI_TEST is required to connect the sandbox database.')
  }
  if (env.MONGODB_DATABASE_TEST !== TEST_DATABASE_NAME) {
    throw new Error(`MONGODB_DATABASE_TEST must be ${TEST_DATABASE_NAME}.`)
  }
  if (db && db.databaseName !== TEST_DATABASE_NAME) {
    throw new Error('The shared database is already connected to a non-test database.')
  }
  return connect(env.MONGODB_URI_TEST, env.MONGODB_DATABASE_TEST, env)
}

export function getDatabase() {
  if (!db) throw new Error('Database not connected')
  return db
}

export function isDatabaseConnected() {
  return db !== null
}

export function getConnectionStartedAt() {
  return connectionStartedAt
}

export async function closeDatabase() {
  if (client) {
    try {
      await client.close()
    } finally {
      client = null
      db = null
      connectionStartedAt = null
    }
  }
}

export function startSession() {
  if (!client) throw new Error('Database not connected')
  return client.startSession()
}

export function endSession(session) {
  if (!session) return
  try {
    session.endSession()
    endedSessions.add(session)
  } catch {}
}

export function isSessionEnded(session) {
  if (!session) return true
  return endedSessions.has(session)
}

export async function pingDatabase() {
  if (!client) throw new Error('Database not connected')
  await db.command({ ping: 1 })
  return true
}

export async function checkDatabaseAccess() {
  if (!client) throw new Error('Database not connected')
  await db.command({ ping: 1 })
  for (const collectionName of ['users', 'products', 'categories']) {
    await db.collection(collectionName).findOne({}, { projection: { _id: 1 } })
  }
  return true
}

const envDefaultMaxPoolSize = 10
const envDefaultMinPoolSize = 0
const envDefaultMaxIdleTimeMS = 30000
const envDefaultSocketTimeoutMS = 45000
const envDefaultServerSelectionTimeoutMS = 10000
const envDefaultConnectTimeoutMS = 10000
const envDefaultWaitQueueTimeoutMS = 5000

export function getConnectionPoolStats() {
  return {
    maxPoolSize: envDefaultMaxPoolSize,
    minPoolSize: envDefaultMinPoolSize,
    maxIdleTimeMS: envDefaultMaxIdleTimeMS,
    socketTimeoutMS: envDefaultSocketTimeoutMS,
    serverSelectionTimeoutMS: envDefaultServerSelectionTimeoutMS,
    connectTimeoutMS: envDefaultConnectTimeoutMS,
    waitQueueTimeoutMS: envDefaultWaitQueueTimeoutMS,
    retryWrites: true,
    retryReads: true,
    connected: client !== null,
    connectionStartedAt,
  }
}

export async function withTransaction(callback, options = {}) {
  if (!client) throw new Error('Database not connected')
  if (typeof callback !== 'function') {
    throw new Error('withTransaction requires a callback function')
  }
  const session = client.startSession()
  try {
    const result = await session.withTransaction(async () => {
      return await callback(session)
    }, options)
    return result
  } finally {
    endSession(session)
  }
}
