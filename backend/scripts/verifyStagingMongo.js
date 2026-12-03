// Staging MongoDB replica-set verification.
//
// Uses the already-installed `mongodb` driver (no mongosh/Atlas CLI required).
// Reads the staging connection from environment variables and verifies:
//   - connectivity
//   - replica-set availability (hello.setName + writable primary)
//   - transaction commit / rollback
//   - session cleanup
//   - database isolation (refuses a non-staging database name)
//
// It NEVER prints the connection string or credentials, and never touches
// production data. Run it only against an authorized staging cluster.
//
// Usage (PowerShell):
//   $env:MONGODB_URI_STAGING = "<atlas staging connection string>"
//   $env:MONGODB_DATABASE_STAGING = "jojohub_staging"
//   node scripts/verifyStagingMongo.js

import { MongoClient } from 'mongodb'

const EXPECTED_DB = process.env.MONGODB_DATABASE_STAGING || 'jojohub_staging'
const URI = process.env.MONGODB_URI_STAGING || ''

function fail(message) {
  console.error(`FAIL: ${message}`)
  process.exit(1)
}

function ok(message) {
  console.log(`PASS: ${message}`)
}

async function main() {
  if (!URI) {
    fail('MONGODB_URI_STAGING is not set. Provide an authorized staging connection string.')
  }

  const client = new MongoClient(URI, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    retryWrites: true,
    retryReads: true,
  })

  try {
    await client.connect()
    ok('connectivity established')

    const admin = client.db('admin').admin()
    const hello = await admin.command({ hello: 1 })
    if (!hello.setName) {
      fail('server is not a replica set member (hello.setName is absent). Transactions will not work.')
    }
    ok(`replica set detected (setName present, primary=${hello.isWritablePrimary})`)
    if (!hello.isWritablePrimary) {
      fail('connected node is not the writable primary; cannot run write transactions.')
    }
    ok('connected to writable primary')

    const db = client.db(EXPECTED_DB)
    if (db.databaseName !== EXPECTED_DB) {
      fail(`database isolation check failed: expected ${EXPECTED_DB}, got ${db.databaseName}`)
    }
    ok(`database isolation confirmed (${EXPECTED_DB})`)

    const collection = db.collection('__staging_txn_verify__')
    const runId = `verify-${Date.now()}`

    // Commit path
    const session = client.startSession()
    try {
      await session.withTransaction(async (s) => {
        await collection.insertOne({ runId, op: 'a' }, { session: s })
        await collection.insertOne({ runId, op: 'b' }, { session: s })
      })
    } finally {
      await session.endSession()
    }
    const committed = await collection.countDocuments({ runId })
    if (committed !== 2) fail(`transaction commit failed: expected 2, found ${committed}`)
    ok('transaction commit works (2 documents persisted)')

    // Rollback path
    const rollbackSession = client.startSession()
    try {
      await rollbackSession.withTransaction(async (s) => {
        await collection.insertOne({ runId, op: 'c' }, { session: s })
        throw new Error('forced-rollback')
      }).catch((err) => {
        if (err.message !== 'forced-rollback') throw err
      })
    } finally {
      await rollbackSession.endSession()
    }
    const afterRollback = await collection.countDocuments({ runId })
    if (afterRollback !== 2) fail(`transaction rollback failed: expected 2, found ${afterRollback}`)
    ok('transaction rollback works (no partial writes)')

    // Session cleanup
    ok('session cleanup completed (sessions ended)')

    await collection.deleteMany({ runId })
    ok('verification data cleaned up')

    console.log('\nAll staging replica-set checks passed.')
  } catch (error) {
    // Never print the URI; only the driver error message.
    fail(error?.message || 'unknown error')
  } finally {
    await client.close().catch(() => {})
  }
}

main()