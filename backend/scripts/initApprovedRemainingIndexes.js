import 'dotenv/config'
import { connectTestDatabase, closeDatabase } from '../src/config/db.js'
import { resolveMongoTestConfig } from '../src/config/mongoTestConfig.js'
import { inspectUserIdentityCollection } from '../src/repositories/userIdentityPreflight.js'
import { BaseRepository, indexDefinitionsCompatible } from '../src/repositories/baseRepository.js'
import { resolveIndexPlans, DISABLED_INDEX_COLLECTIONS } from '../src/config/indexInitialization.js'
import * as addressModel from '../src/models/addressModel.js'
import * as adminModel from '../src/models/adminModel.js'
import * as cartModel from '../src/models/cartModel.js'
import * as categoryModel from '../src/models/categoryModel.js'
import * as couponModel from '../src/models/couponModel.js'
import * as notificationModel from '../src/models/notificationModel.js'
import * as productModel from '../src/models/productModel.js'
import * as reviewModel from '../src/models/reviewModel.js'
import * as wishlistModel from '../src/models/wishlistModel.js'

const APPROVED_PLAN_MODELS = Object.freeze([
  productModel,      // 3
  categoryModel,     // 2
  adminModel,        // 1
  cartModel,         // 1
  wishlistModel,     // 1
  addressModel,      // 1
  notificationModel, // 1
  couponModel,       // 1
  reviewModel,       // 1
])

const REQUIRED_USERS_IDENTITY = Object.freeze([
  Object.freeze({ key: Object.freeze({ email: 1 }), unique: true, sparse: false }),
  Object.freeze({ key: Object.freeze({ emailNormalized: 1 }), unique: true, sparse: true }),
])

function keysMatch(left, right) {
  return JSON.stringify(Object.entries(left || {})) === JSON.stringify(Object.entries(right || {}))
}
function opt(v) { return v === true }
function spec(i) {
  return {
    name: i?.name,
    key: i?.key,
    unique: opt(i?.unique),
    sparse: opt(i?.sparse),
    ...(i?.weights && typeof i.weights === 'object' ? { textFields: Object.keys(i.weights).sort() } : {}),
  }
}
function requiredOpt(index, name) {
  if (name === 'sparse') return index.sparse === true
  if (name === 'unique') return index.unique === true
  return false
}
function requiredSpec(index) {
  return { key: index.key, unique: requiredOpt(index, 'unique'), sparse: requiredOpt(index, 'sparse') }
}
function compatibleIndex(current, req) {
  return (current || []).find((existing) => indexDefinitionsCompatible(existing, requiredSpec(req)))
}
function sameKeyIndex(current, req) {
  // Text-aware "same logical key" detection for conflict/naming reporting.
  return (current || []).filter((existing) => {
    const def = requiredSpec(req)
    if (Object.values(req?.key || {}).some((d) => d === 'text')) {
      return indexDefinitionsCompatible(existing, { ...def, options: undefined }) || (existing?.weights && typeof existing.weights === 'object')
    }
    return keysMatch(existing.key, req.key)
  })
}

export function safeErrorMessage(error) {
  return String(error?.message || 'Unknown error')
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, '[REDACTED_URI]')
    .replace(/(password|pwd|token|secret|authorization)\s*[:=]\s*\S+/gi, '$1=[REDACTED]')
    .slice(0, 240)
}

export function safeDiagnostic(error) {
  return {
    code: error?.code || 'MIGRATION_STOPPED',
    originalCode: error?.originalCode ?? error?.cause?.code ?? error?.code,
    codeName: error?.cause?.codeName,
    collectionName: error?.collectionName,
    indexKey: error?.indexKey,
    message: safeErrorMessage(error),
  }
}

function stop(reason, extra = {}, diagnostic = null) {
  const payload = { ok: false, stopped: true, reason, ...extra }
  if (diagnostic) payload.diagnostic = safeDiagnostic(diagnostic)
  console.log(JSON.stringify(payload))
  process.exitCode = 1
}

async function main() {
  // When imported (e.g. by diagnostic tests), do nothing unless explicitly invoked via --target-test.
  if (!process.argv.includes('--target-test')) return
  const target = resolveMongoTestConfig(process.env)
  if (target.databaseName !== 'jojohub_test') {
    throw Object.assign(new Error('Resolved database must be jojohub_test.'), { code: 'TARGET_DATABASE_INVALID' })
  }
  const db = await connectTestDatabase(process.env)
  if (db.databaseName !== 'jojohub_test') {
    stop('Connected database is not jojohub_test.', { resolvedDatabase: target.databaseName, connectedDatabase: db.databaseName })
    return
  }

  // Resolve/validate approved scope via guarded allowlist (no weakening). Must be exactly 12 indexes, 9 collections, no orders/payments.
  const plans = resolveIndexPlans(APPROVED_PLAN_MODELS)
  const totalIndexes = plans.reduce((n, p) => n + p.indexes.length, 0)
  const collections = plans.map((p) => p.collection)
  const hasDisabled = collections.some((c) => DISABLED_INDEX_COLLECTIONS.includes(c))
  if (totalIndexes !== 12 || collections.length !== 9 || hasDisabled) {
    stop('Migration scope is not exactly the approved 12 indexes across approved collections (excluding orders/payments).', {
      collections, totalIndexes, disabledExcluded: !hasDisabled,
    })
    return
  }

  const targetInfo = {
    resolvedDatabase: target.databaseName,
    connectedDatabase: db.databaseName,
    approvedIndexCount: 12,
    approvedCollections: collections,
    ordersPaymentsExcluded: true,
  }

  // Pre-migration: read-only identity/data-integrity preflight
  const preflightRaw = await inspectUserIdentityCollection(db.collection('users')).catch((error) => {
    if (error?.code === 'USER_IDENTITY_PREFLIGHT_FAILED' && error.report) return error.report
    throw error
  })
  const preflight = summarizePreflight(preflightRaw)
  if (hasBlockingConflicts(preflight)) {
    stop('User identity/data-integrity preflight reported blocking conflicts.', { target: targetInfo, preflight })
    return
  }

  // Inspect existing indexes; confirm both users identity indexes remain compatible; detect incompatibilities/naming conflicts; compute creates/skips
  const existingNames = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name))
  const planEntries = []
  const incompatibilities = []
  const namingConflicts = []

  // users identity (must remain compatible/unchanged)
  if (existingNames.has('users')) {
    const usersIdx = await db.collection('users').listIndexes().toArray()
    for (const req of REQUIRED_USERS_IDENTITY) {
      const compat = compatibleIndex(usersIdx, req)
      if (!compat) incompatibilities.push({ collection: 'users', key: req.key, reason: 'existing identity index missing or incompatible' })
    }
  } else {
    incompatibilities.push({ collection: 'users', key: '_collection', reason: 'users collection missing; cannot confirm identity indexes' })
  }

  for (const plan of plans) {
    const coll = db.collection(plan.collection)
    const exists = existingNames.has(plan.collection)
    const current = exists ? await coll.listIndexes().toArray() : []
    for (const req of plan.indexes) {
      const required = requiredSpec(req)
      const compat = compatibleIndex(current, req)
      if (compat) {
        const sameKey = sameKeyIndex(current, req)
        const names = sameKey.map((i) => i.name)
        if (new Set(names).size !== names.length) namingConflicts.push({ collection: plan.collection, key: req.key, names })
        planEntries.push({ collection: plan.collection, key: req.key, required, action: 'skip-compatible', existing: spec(compat) })
        continue
      }
      const sameKey = sameKeyIndex(current, req)
      if (sameKey.length > 0) {
        incompatibilities.push({ collection: plan.collection, key: req.key, required, existing: sameKey.map(spec) })
        planEntries.push({ collection: plan.collection, key: req.key, required, action: 'incompatible' })
        continue
      }
      planEntries.push({ collection: plan.collection, key: req.key, required, action: 'create' })
    }
  }

  if (incompatibilities.length > 0 || namingConflicts.length > 0) {
    stop('Incompatible indexes or naming conflicts detected; no indexes created/dropped/rebuilt.', {
      target: targetInfo, preflight, incompatibilities, namingConflicts, planEntries,
    })
    return
  }

  // Controlled execution: create only missing approved indexes per collection. BaseRepository never drops/rebuilds and re-checks.
  let createdCount = 0
  let skippedCount = 0
  for (const plan of plans) {
    const toCreate = planEntries
      .filter((e) => e.collection === plan.collection && e.action === 'create')
      .map((e) => plan.indexes.find((i) => keysMatch(i.key, e.key)))
      .filter(Boolean)
    const skipped = planEntries.filter((e) => e.collection === plan.collection && e.action === 'skip-compatible').length
    skippedCount += skipped
    if (toCreate.length > 0) {
      const repo = new BaseRepository(db, plan.collection)
      await repo.ensureIndexes(toCreate)
      createdCount += toCreate.length
    }
  }

  // Post-migration verification (listIndexes on every affected collection)
  const affected = {}
  const verification = []
  for (const plan of plans) {
    const final = await db.collection(plan.collection).listIndexes().toArray()
    affected[plan.collection] = final.map(spec)
    for (const req of plan.indexes) {
      const required = requiredSpec(req)
      const match = compatibleIndex(final, req)
      const actual = match ? spec(match) : null
      verification.push({ collection: plan.collection, key: req.key, required, actual, correct: !!match })
    }
  }
  // users identity unchanged
  const usersFinal = await db.collection('users').listIndexes().toArray().then((a) => a.map(spec))
  const usersIdentityUnchanged = REQUIRED_USERS_IDENTITY.every((req) => !!compatibleIndex(usersFinal, req))
  // no orders/payments indexes created
  const ordersPaymentsCreated = []
  for (const name of DISABLED_INDEX_COLLECTIONS) {
    const exists = (await db.listCollections({ name }, { nameOnly: true }).toArray()).length > 0
    if (!exists) continue
    const idx = await db.collection(name).listIndexes().toArray()
    const nonId = idx.filter((i) => i.name !== '_id_')
    if (nonId.length) ordersPaymentsCreated.push({ collection: name, indexes: nonId.map(spec) })
  }
  // no unexpected indexes on affected approved collections beyond _id_ + required
  const unexpected = []
  for (const plan of plans) {
    const final = affected[plan.collection] || []
    for (const idx of final) {
      if (idx.name === '_id_') continue
      const isRequired = plan.indexes.some((r) => !!compatibleIndex([idx], r))
      if (!isRequired) unexpected.push({ collection: plan.collection, index: idx })
    }
  }

  const all12Correct = verification.every((v) => v.correct) && verification.length === 12
  const ok = all12Correct && usersIdentityUnchanged && ordersPaymentsCreated.length === 0 && unexpected.length === 0
  console.log(JSON.stringify({
    ok,
    target: targetInfo,
    migrationCommand: 'node scripts/initApprovedRemainingIndexes.js --target-test (cwd: backend)',
    createdCount,
    skippedCompatibleCount: skippedCount,
    approvedIndexVerification: verification,
    usersIdentityIndexes: { unchanged: usersIdentityUnchanged, indexes: usersFinal.filter((i) => REQUIRED_USERS_IDENTITY.some((r) => !!compatibleIndex([i], r))) },
    ordersPaymentsExcluded: ordersPaymentsCreated.length === 0,
    ordersPaymentsNonIdIndexes: ordersPaymentsCreated,
    unexpectedIndexesOnAffectedCollections: unexpected,
    preflight,
    safety: { recordsInsertedUpdatedDeletedBackfilled: false, indexesDroppedOrRebuilt: false, externalIdentityProviderAccessed: false, dummyDocumentsInserted: false },
  }, null, 2))
  if (!ok) process.exitCode = 1
}

try { await main() } catch (error) {
  stop('Migration stopped safely.', {}, error)
} finally { try { await closeDatabase() } catch {} }
