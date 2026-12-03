import 'dotenv/config'
import { connectTestDatabase, closeDatabase } from '../src/config/db.js'
import { resolveMongoTestConfig } from '../src/config/mongoTestConfig.js'
import { assertUserIdentityPreflight } from '../src/repositories/userIdentityPreflight.js'
import { BaseRepository } from '../src/repositories/baseRepository.js'

const COLLECTION = 'users'
const APPROVED_INDEXES = Object.freeze([
  Object.freeze({ key: Object.freeze({ email: 1 }), unique: true }),
  Object.freeze({ key: Object.freeze({ emailNormalized: 1 }), unique: true, sparse: true }),
])

function keysMatch(left, right) {
  return JSON.stringify(Object.entries(left || {})) === JSON.stringify(Object.entries(right || {}))
}

function opt(value) {
  return value === true
}

function indexSpec(index) {
  return { name: index?.name, key: index?.key, unique: opt(index?.unique), sparse: opt(index?.sparse) }
}

function approvedIndexReport(existingIndexes, required) {
  const sameKey = existingIndexes.filter((index) => keysMatch(index.key, required.key))
  const compatible = sameKey.find(
    (index) => opt(index.unique) === opt(required.unique) && opt(index.sparse) === opt(required.sparse),
  )
  if (compatible) {
    return { key: required.key, action: 'already-present', existing: indexSpec(compatible), incompatible: false }
  }
  if (sameKey.length > 0) {
    return { key: required.key, action: 'incompatible-existing', existing: sameKey.map(indexSpec), incompatible: true }
  }
  return { key: required.key, action: 'create', existing: null, incompatible: false }
}

function summarizePreflight(report) {
  return {
    totalUsers: report.totalRecords,
    duplicateEmailGroups: report.duplicates.email.length,
    caseInsensitiveEmailCollisions: report.duplicates.emailCaseInsensitive.length,
    duplicateEmailNormalizedGroups: report.duplicates.emailNormalized.length,
    missingEmail: report.missing.email,
    missingEmailNormalized: report.missing.emailNormalized,
    invalidEmailRecords: report.invalid.filter((entry) => (entry.fields || []).includes('email')).length,
    normalizedEmailMismatches: report.mismatchedEmailNormalized.count,
    nullValues: report.nullValues,
    emptyValues: report.emptyValues,
    totalBlockingRecords: report.blockingRecordIds.length,
  }
}

function hasBlockingConflicts(preflight) {
  return (
    preflight.duplicateEmailGroups > 0
    || preflight.caseInsensitiveEmailCollisions > 0
    || preflight.duplicateEmailNormalizedGroups > 0
    || preflight.invalidEmailRecords > 0
    || preflight.normalizedEmailMismatches > 0
    || preflight.nullValues.email > 0 || preflight.nullValues.emailNormalized > 0
    || preflight.emptyValues.email > 0 || preflight.emptyValues.emailNormalized > 0
    || preflight.totalBlockingRecords > 0
  )
}

function fail(reason, extra = {}) {
  console.log(JSON.stringify({ ok: false, stopped: true, reason, ...extra }))
  process.exitCode = 1
}

async function main() {
  if (!process.argv.includes('--target-test')) {
    throw Object.assign(new Error('Explicit --target-test flag is required.'), { code: 'TARGET_FLAG_REQUIRED' })
  }

  const target = resolveMongoTestConfig(process.env)
  if (target.databaseName !== 'jojohub_test') {
    throw Object.assign(new Error('Resolved database must be jojohub_test.'), { code: 'TARGET_DATABASE_INVALID' })
  }

  const db = await connectTestDatabase(process.env)
  if (db.databaseName !== 'jojohub_test') {
    fail('Connected database is not jojohub_test.', {
      target: { resolvedDatabase: target.databaseName, connectedDatabase: db.databaseName },
    })
    return
  }

  const targetInfo = {
    resolvedDatabase: target.databaseName,
    connectedDatabase: db.databaseName,
    collection: COLLECTION,
  }

  // 1) Read-only preflight immediately before creating indexes
  const preflightReport = summarizePreflight(await assertUserIdentityPreflight(db.collection(COLLECTION)).catch((error) => {
    if (error?.code === 'USER_IDENTITY_PREFLIGHT_FAILED' && error.report) {
      return error.report
    }
    throw error
  }))
  if (hasBlockingConflicts(preflightReport)) {
    fail('User identity preflight reported blocking conflicts.', { target: targetInfo, preflight: preflightReport })
    return
  }

  // 2) Inspect existing indexes and build an approved-only plan
  const existingIndexes = await db.collection(COLLECTION).listIndexes().toArray()
  const planned = APPROVED_INDEXES.map((required) => approvedIndexReport(existingIndexes, required))
  const incompatible = planned.filter((entry) => entry.incompatible)
  if (incompatible.length > 0) {
    fail('Incompatible existing index(es) detected; indexes were not dropped, rebuilt, or replaced.', {
      target: targetInfo,
      preflight: preflightReport,
      planned,
    })
    return
  }

  const toCreate = planned.filter((entry) => entry.action === 'create').map((entry) => {
    const def = APPROVED_INDEXES.find((candidate) => keysMatch(candidate.key, entry.key))
    return { key: def.key, unique: def.unique, sparse: def.sparse }
  })

  // 3) Create only approved indexes (BaseRepository never drops/rebuilds and re-checks)
  if (toCreate.length > 0) {
    const repo = new BaseRepository(db, COLLECTION)
    await repo.ensureIndexes(toCreate)
  }

  // 4) Post-migration verification via listIndexes()
  const finalIndexes = await db.collection(COLLECTION).listIndexes().toArray()
  const verification = APPROVED_INDEXES.map((required) => {
    const match = finalIndexes.find((index) => keysMatch(index.key, required.key))
    const actual = match ? indexSpec(match) : null
    const correct = !!(
      match
      && opt(match.unique) === opt(required.unique)
      && opt(match.sparse) === opt(required.sparse)
    )
    const plan = planned.find((entry) => keysMatch(entry.key, required.key))
    return {
      key: required.key,
      required: { unique: opt(required.unique), sparse: opt(required.sparse) },
      action: plan?.action === 'already-present' ? 'already-existed' : 'created',
      actual,
      correct,
    }
  })

  const verificationPassed = verification.every((entry) => entry.correct)
  console.log(JSON.stringify({
    ok: verificationPassed,
    target: targetInfo,
    preflight: preflightReport,
    indexCreation: verification.map(({ key, action, required, correct }) => ({ key, action, required, correct })),
    postMigrationVerification: { passed: verificationPassed, indexes: verification },
    safety: {
      customerRecordsModified: false,
      onlyApprovedUserIndexesTargeted: true,
      otherCollectionIndexesCreated: false,
      indexesDroppedOrRebuilt: false,
    },
  }))
  if (!verificationPassed) process.exitCode = 1
}

try {
  await main()
} catch (error) {
  fail('Migration stopped safely.', { code: error?.code || 'MIGRATION_STOPPED' })
} finally {
  await closeDatabase()
}
