import { MongoClient } from 'mongodb'

let client = null
let db = null

const endedSessions = new WeakSet()

export async function connectDatabase(env) {
  if (db) return db
  client = new MongoClient(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  })
  await client.connect()
  db = client.db(env.MONGODB_DATABASE)
  await db.command({ ping: 1 })
  return db
}

export function getDatabase() {
  if (!db) throw new Error('Database not connected')
  return db
}

export async function closeDatabase() {
  if (client) {
    await client.close()
    client = null
    db = null
  }
}

export function isDatabaseConnected() {
  return db !== null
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
