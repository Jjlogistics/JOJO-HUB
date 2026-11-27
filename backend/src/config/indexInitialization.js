import { BaseRepository } from '../repositories/baseRepository.js'
import {
  assertUserIdentityPreflight,
  UserIdentityPreflightError,
} from '../repositories/userIdentityPreflight.js'
import * as addressModel from '../models/addressModel.js'
import * as adminModel from '../models/adminModel.js'
import * as cartModel from '../models/cartModel.js'
import * as categoryModel from '../models/categoryModel.js'
import * as couponModel from '../models/couponModel.js'
import * as notificationModel from '../models/notificationModel.js'
import * as productModel from '../models/productModel.js'
import * as reviewModel from '../models/reviewModel.js'
import * as supplierModel from '../models/supplierModel.js'
import * as supplierProductModel from '../models/supplierProductModel.js'
import * as userModel from '../models/userModel.js'
import * as wishlistModel from '../models/wishlistModel.js'

export const ENABLED_INDEX_COLLECTIONS = Object.freeze([
  'users',
  'products',
  'categories',
  'admins',
  'carts',
  'wishlists',
  'addresses',
  'notifications',
  'coupons',
  'reviews',
  'suppliers',
  'supplierProducts',
])

export const DISABLED_INDEX_COLLECTIONS = Object.freeze(['orders', 'payments'])

const enabledCollections = new Set(ENABLED_INDEX_COLLECTIONS)
const disabledCollections = new Set(DISABLED_INDEX_COLLECTIONS)

export class IndexPlanError extends Error {
  constructor(message, { collectionName } = {}) {
    super(message)
    this.name = 'IndexPlanError'
    this.code = 'INDEX_PLAN_REJECTED'
    this.collectionName = collectionName
  }
}

function normalizePlanEntry(entry) {
  if (entry && typeof entry === 'object' && typeof entry.collection === 'string') {
    return {
      collection: entry.collection,
      indexes: Array.isArray(entry.indexes) ? entry.indexes : [],
    }
  }
  if (entry && typeof entry === 'object' && typeof entry.COLLECTION === 'string') {
    return {
      collection: entry.COLLECTION,
      indexes: Array.isArray(entry.indexes) ? entry.indexes : [],
    }
  }
  throw new IndexPlanError('Index plan entries must declare a collection name.')
}

function assertAllowedCollection(collectionName) {
  if (disabledCollections.has(collectionName)) {
    throw new IndexPlanError(
      `Index initialization is disabled for collection "${collectionName}".`,
      { collectionName },
    )
  }
  if (!enabledCollections.has(collectionName)) {
    throw new IndexPlanError(
      `Index initialization is not approved for collection "${collectionName}".`,
      { collectionName },
    )
  }
}

export function resolveIndexPlans(plans = []) {
  if (!Array.isArray(plans)) {
    throw new IndexPlanError('Index initialization plans must be provided as an array.')
  }
  const seen = new Set()
  const resolved = []
  for (const entry of plans) {
    const plan = normalizePlanEntry(entry)
    assertAllowedCollection(plan.collection)
    if (seen.has(plan.collection)) {
      throw new IndexPlanError(
        `Index initialization plan contains duplicate collection "${plan.collection}".`,
        { collectionName: plan.collection },
      )
    }
    seen.add(plan.collection)
    resolved.push(Object.freeze({
      collection: plan.collection,
      indexes: plan.indexes,
    }))
  }
  return Object.freeze(resolved)
}

function buildDefaultIndexPlans() {
  const plans = resolveIndexPlans([
    userModel,
    productModel,
    categoryModel,
    adminModel,
    cartModel,
    wishlistModel,
    addressModel,
    notificationModel,
    couponModel,
    reviewModel,
    supplierModel,
    supplierProductModel,
  ])
  const collections = plans.map((plan) => plan.collection)
  for (const name of ENABLED_INDEX_COLLECTIONS) {
    if (!collections.includes(name)) {
      throw new IndexPlanError(
        `Default index initialization plan is missing approved collection "${name}".`,
        { collectionName: name },
      )
    }
  }
  for (const name of DISABLED_INDEX_COLLECTIONS) {
    if (collections.includes(name)) {
      throw new IndexPlanError(
        `Default index initialization plan must not include "${name}".`,
        { collectionName: name },
      )
    }
  }
  return plans
}

export const INDEX_PLANS = buildDefaultIndexPlans()

const initializationStates = new WeakMap()

export class ApplicationIndexInitializationError extends Error {
  constructor(cause) {
    super('Application index initialization failed.', { cause })
    this.name = 'ApplicationIndexInitializationError'
    this.code = 'APPLICATION_INDEX_INITIALIZATION_FAILED'
    this.causeCode = cause?.code
    this.collectionName = cause?.collectionName
    this.indexKey = cause?.indexKey
  }
}

async function runInitialization(db, plans, runPreflight) {
  if (runPreflight) {
    const userPlan = plans.find((plan) => plan.collection === userModel.COLLECTION)
    if (userPlan) await assertUserIdentityPreflight(db.collection(userModel.COLLECTION))
  }

  const initializedCollections = []
  for (const plan of plans) {
    const repository = new BaseRepository(db, plan.collection)
    await repository.ensureIndexes(plan.indexes)
    initializedCollections.push(plan.collection)
  }
  return { initializedCollections }
}

export function initializeIndexes(db, { plans = INDEX_PLANS, runPreflight = true } = {}) {
  if (!db || typeof db.collection !== 'function') {
    return Promise.reject(new ApplicationIndexInitializationError(
      new Error('A database handle is required for index initialization.'),
    ))
  }

  let effectivePlans
  try {
    effectivePlans = resolveIndexPlans(plans)
  } catch (error) {
    if (error instanceof IndexPlanError) return Promise.reject(error)
    return Promise.reject(new ApplicationIndexInitializationError(error))
  }

  const existing = initializationStates.get(db)
  if (existing) return existing.promise

  const operation = runInitialization(db, effectivePlans, runPreflight)
  const tracked = operation.catch((error) => {
    if (initializationStates.get(db)?.promise === tracked) initializationStates.delete(db)
    if (
      error instanceof ApplicationIndexInitializationError
      || error instanceof UserIdentityPreflightError
      || error instanceof IndexPlanError
    ) {
      throw error
    }
    throw new ApplicationIndexInitializationError(error)
  })
  initializationStates.set(db, { promise: tracked })
  return tracked
}

export function clearIndexInitializationState(db) {
  if (db && typeof db === 'object') initializationStates.delete(db)
}
