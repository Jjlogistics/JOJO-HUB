import { createHash } from 'node:crypto'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { Timestamp, getFirestore } from 'firebase-admin/firestore'
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { defineBoolean, defineSecret, defineString } from 'firebase-functions/params'
import {
  CallableProtectionError,
  consumeCallableRateLimit,
} from './callableProtection.js'
import {
  CatalogError,
  ID_PATTERN,
  assertAdmin,
  assertOnlyFields,
  assertPlainObject,
  archiveCatalogProduct,
  createCatalogDraft,
  listAdminCatalogRecords,
  normalizeEditable,
  publishCatalogProduct,
  toPublicCatalogProduct,
  updateCatalogProduct,
} from './catalogDomain.js'
import {
  OrderError,
  cancelCustomerOrder,
  createOrder,
  getCheckoutPromotionPreview,
  getCustomerOrderById,
  getCustomerOrders,
} from './orderDomain.js'
import {
  cancelCustomerOrder as cancelPendingCustomerOrder,
  expireUnpaidOrders,
  isWelcomeClaimAvailable,
  makeWelcomeClaimReservation,
  OrderLifecycleError,
  transitionOrderLifecycle,
} from './orderLifecycle.js'
import { gateOrderCreation } from './orderSubmission.js'
import {
  initiateKorapayPayment,
  KorapayPaymentError,
  processKorapayWebhook,
  toKorapayCheckoutAmount,
} from './korapayPayments.js'
import { InventoryReservationError, reserveTrackedInventory } from './inventoryReservation.js'
import {
  AddressError,
  addSavedAddress,
  assertAddressCapacity,
  deleteSavedAddress,
  setDefaultSavedAddress,
  updateSavedAddress,
} from './addressDomain.js'
import {
  createSupplierClient,
  isSupplierError,
  normalizeSupplierProductForDraft,
  supplierErrorCode,
} from './supplierDomain.js'
import {
  assertIsolatedProject,
  ProjectIsolationError,
  withProjectIsolation,
} from './sandboxIsolation.js'

initializeApp()
const db = getFirestore()
const orderSubmissionEnabled = defineBoolean('ORDER_SUBMISSION_ENABLED', {
  default: false,
  description: 'Controls whether authenticated customers may create orders.',
})
const appCheckEnforcementEnabled = defineBoolean('APP_CHECK_ENFORCEMENT_ENABLED', {
  default: false,
  description: 'Requires valid Firebase App Check tokens for callable Functions.',
})
const korapaySandboxPublicKey = defineString('KORAPAY_SANDBOX_PUBLIC_KEY', {
  default: '',
  description: 'Kora test-mode public key used only for Checkout Standard.',
})
const korapaySandboxSecretKey = defineSecret('KORAPAY_SANDBOX_SECRET_KEY')
const aliexpressAppKey = defineString('ALIEXPRESS_APP_KEY', {
  default: '',
  description: 'AliExpress Open Platform App Key (client ID).',
})
const aliexpressAppSecret = defineSecret('ALIEXPRESS_APP_SECRET')
const aliexpressAccessToken = defineSecret('ALIEXPRESS_ACCESS_TOKEN')

const repository = {
  async getProduct(id) {
    const snapshot = await db.collection('products').doc(id).get()
    return snapshot.exists ? { id: snapshot.id, ...snapshot.data() } : null
  },
  async createProduct(id, product) {
    const productRef = db.collection('products').doc(id)
    const publicProductRef = db.collection('publicProducts').doc(id)
    const slugRef = product.slug ? db.collection('productSlugs').doc(product.slug) : null
    await db.runTransaction(async (transaction) => {
      const productSnapshot = await transaction.get(productRef)
      const publicProductSnapshot = await transaction.get(publicProductRef)
      if (productSnapshot.exists) throw new CatalogError('already-exists', 'Product identifier is already in use.')
      if (slugRef) {
        const slugSnapshot = await transaction.get(slugRef)
        const matchingProducts = await transaction.get(db.collection('products').where('slug', '==', product.slug).limit(2))
        if (slugSnapshot.exists || !matchingProducts.empty) {
          throw new CatalogError('already-exists', 'Product slug is already in use.')
        }
      }
      transaction.create(productRef, product)
      if (publicProductSnapshot.exists) transaction.delete(publicProductRef)
      if (slugRef) transaction.create(slugRef, { productId: id })
    })
  },
  async updateProduct(id, changes, previousSlug, expected = {}) {
    const productRef = db.collection('products').doc(id)
    const publicProductRef = db.collection('publicProducts').doc(id)
    const nextSlug = Object.hasOwn(changes, 'slug') ? changes.slug : (previousSlug || '')
    const addSlugRef = nextSlug ? db.collection('productSlugs').doc(nextSlug) : null
    const removeSlugRef = previousSlug && previousSlug !== nextSlug
      ? db.collection('productSlugs').doc(previousSlug)
      : null

    await db.runTransaction(async (transaction) => {
      const productSnapshot = await transaction.get(productRef)
      const publicProductSnapshot = await transaction.get(publicProductRef)
      if (!productSnapshot.exists) throw new CatalogError('not-found', 'Product was not found.')
      const previousData = productSnapshot.data()
      const previousRevision = Number.isSafeInteger(previousData.revision) ? previousData.revision : 0
      if (previousRevision !== expected.revision || previousData.status !== expected.status) {
        throw new CatalogError('aborted', 'Product changed while this request was being processed. Reload and retry.')
      }
      const actualPreviousSlug = previousData.slug || ''
      const shouldReserveSlug = addSlugRef && nextSlug !== actualPreviousSlug
      let slugSnapshot = null
      let matchingProducts = null
      if (shouldReserveSlug) {
        slugSnapshot = await transaction.get(addSlugRef)
        matchingProducts = await transaction.get(db.collection('products').where('slug', '==', nextSlug).limit(2))
      }
      const oldSlugRef = actualPreviousSlug && actualPreviousSlug !== nextSlug
        ? db.collection('productSlugs').doc(actualPreviousSlug)
        : removeSlugRef
      let oldSlugSnapshot = null
      if (oldSlugRef) oldSlugSnapshot = await transaction.get(oldSlugRef)

      if (shouldReserveSlug && (slugSnapshot?.exists || matchingProducts?.docs.some((entry) => entry.id !== id))) {
        throw new CatalogError('already-exists', 'Product slug is already in use.')
      }
      const nextProduct = { id, ...previousData, ...changes }
      let publicProduct = null
      if (nextProduct.status === 'published') {
        // Projection validation happens before any writes. Firestore commits
        // canonical and public changes together or commits neither.
        publicProduct = toPublicCatalogProduct(nextProduct)
      }
      transaction.set(productRef, changes, { merge: true })
      if (publicProduct) transaction.set(publicProductRef, publicProduct)
      else if (publicProductSnapshot.exists) transaction.delete(publicProductRef)
      if (oldSlugRef && oldSlugSnapshot?.exists && oldSlugSnapshot.data().productId === id) transaction.delete(oldSlugRef)
      if (shouldReserveSlug) transaction.create(addSlugRef, { productId: id })
    })
  },
  async syncPublicProduct(id) {
    const productRef = db.collection('products').doc(id)
    const publicProductRef = db.collection('publicProducts').doc(id)
    await db.runTransaction(async (transaction) => {
      const [productSnapshot, publicProductSnapshot] = await Promise.all([
        transaction.get(productRef),
        transaction.get(publicProductRef),
      ])
      if (!productSnapshot.exists) throw new CatalogError('not-found', 'Product was not found.')
      const product = { id: productSnapshot.id, ...productSnapshot.data() }
      const publicProduct = product.status === 'published' ? toPublicCatalogProduct(product) : null
      if (publicProduct) transaction.set(publicProductRef, publicProduct)
      else if (publicProductSnapshot.exists) transaction.delete(publicProductRef)
    })
  },
  async listProducts() {
    const snapshot = await db.collection('products').get()
    return snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }))
      .sort((first, second) => String(first.name || '').localeCompare(String(second.name || '')))
  },

  async consumeCallableRateLimit({ uid, operation, limit, windowMs, now }) {
    const windowStartMs = Math.floor(now.getTime() / windowMs) * windowMs
    const uidDigest = createHash('sha256').update(uid).digest('hex').slice(0, 32)
    const bucketId = `${uidDigest}_${operation.replaceAll('.', '-')}_${windowStartMs}`
    const bucketRef = db.collection('callableRateLimits').doc(bucketId)
    return db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(bucketRef)
      const currentCount = snapshot.exists ? snapshot.data().count : 0
      if (!Number.isSafeInteger(currentCount) || currentCount < 0) {
        throw new Error('Callable rate limit bucket is invalid.')
      }
      if (currentCount >= limit) return false
      transaction.set(bucketRef, {
        count: currentCount + 1,
        operation,
        windowStartMs,
        expiresAt: Timestamp.fromMillis(windowStartMs + (windowMs * 2)),
      })
      return true
    })
  },

  async getUserProfile(uid) {
    const snapshot = await db.collection('users').doc(uid).get()
    return snapshot.exists ? snapshot.data() : null
  },

  async isWelcomePromotionEligible(uid) {
    const [claim, previousOrders] = await Promise.all([
      db.collection('customerPromotionClaims').doc(uid).get(),
      db.collection('orders')
        .where('customerId', '==', uid)
        .where('paymentStatus', '==', 'paid')
        .limit(1)
        .get(),
    ])
    const welcomeClaim = claim.data()?.welcome
    const claimIsAvailable = !claim.exists || welcomeClaim?.status === 'released'
    return claimIsAvailable && previousOrders.empty
  },

  async addSavedAddress(uid, address, maxAddresses, now) {
    const addressCollection = db.collection('users').doc(uid).collection('addresses')
    const countRef = db.collection('userAddressLimits').doc(uid)
    const addressRef = addressCollection.doc()
    await db.runTransaction(async (transaction) => {
      const addressSnapshot = await transaction.get(addressCollection)
      await transaction.get(countRef)
      const count = addressSnapshot.size
      assertAddressCapacity(count, maxAddresses)
      if (address.isDefault) {
        addressSnapshot.docs.forEach((entry) => {
          transaction.update(entry.ref, { isDefault: false, updatedAt: now })
        })
      }
      transaction.create(addressRef, { ...address, createdAt: now, updatedAt: now })
      transaction.set(countRef, { count: count + 1, updatedAt: now })
    })
    return { id: addressRef.id }
  },

  async updateSavedAddress(uid, addressId, address, now) {
    const addressCollection = db.collection('users').doc(uid).collection('addresses')
    const targetRef = addressCollection.doc(addressId)
    await db.runTransaction(async (transaction) => {
      const addressSnapshot = await transaction.get(addressCollection)
      const target = addressSnapshot.docs.find((entry) => entry.id === addressId)
      if (!target) throw new AddressError('not-found', 'Saved address was not found.')
      const targetData = target.data()
      addressSnapshot.docs.forEach((entry) => {
        if (address.isDefault) {
          transaction.update(entry.ref, {
            isDefault: entry.id === addressId,
            updatedAt: now,
          })
        }
      })
      transaction.update(targetRef, {
        ...address,
        createdAt: targetData.createdAt,
        updatedAt: now,
      })
    })
    return { id: addressId }
  },

  async deleteSavedAddress(uid, addressId, now) {
    const addressCollection = db.collection('users').doc(uid).collection('addresses')
    const targetRef = addressCollection.doc(addressId)
    const countRef = db.collection('userAddressLimits').doc(uid)
    await db.runTransaction(async (transaction) => {
      const addressSnapshot = await transaction.get(addressCollection)
      await transaction.get(countRef)
      const target = addressSnapshot.docs.find((entry) => entry.id === addressId)
      if (!target) throw new AddressError('not-found', 'Saved address was not found.')
      const count = addressSnapshot.size
      transaction.delete(targetRef)
      transaction.set(countRef, {
        count: Math.max(0, count - 1),
        updatedAt: now,
      })
      if (target.data().isDefault) {
        const nextDefault = addressSnapshot.docs.find((entry) => entry.id !== addressId)
        if (nextDefault) {
          transaction.update(nextDefault.ref, { isDefault: true, updatedAt: now })
        }
      }
    })
    return { id: addressId }
  },

  async setDefaultSavedAddress(uid, addressId, now) {
    const addressCollection = db.collection('users').doc(uid).collection('addresses')
    await db.runTransaction(async (transaction) => {
      const addressSnapshot = await transaction.get(addressCollection)
      const target = addressSnapshot.docs.find((entry) => entry.id === addressId)
      if (!target) throw new AddressError('not-found', 'Saved address was not found.')
      addressSnapshot.docs.forEach((entry) => {
        transaction.update(entry.ref, {
          isDefault: entry.id === addressId,
          updatedAt: now,
        })
      })
    })
    return { id: addressId }
  },

  async getOrderByIdempotencyKey(customerId, idempotencyKey) {
    const snapshot = await db.collection('orders')
      .where('customerId', '==', customerId)
      .where('idempotencyKey', '==', idempotencyKey)
      .limit(1)
      .get()
    return snapshot.empty ? null : { id: snapshot.docs[0].id, ...snapshot.docs[0].data() }
  },

  async cancelCustomerOrder(customerId, orderId, now) {
    try {
      return await cancelPendingCustomerOrder(db, customerId, orderId, now)
    } catch (error) {
      if (error instanceof OrderLifecycleError) {
        throw new OrderError(error.code, error.message)
      }
      throw error
    }
  },

  async transitionOrderLifecycle(event) {
    return transitionOrderLifecycle(db, event)
  },

  async createKorapayPaymentAttempt({ customerId, orderId, reference, now }) {
    const orderRef = db.collection('orders').doc(orderId)
    const paymentRef = db.collection('korapayPaymentReferences').doc(reference)
    return db.runTransaction(async (transaction) => {
      const orderSnapshot = await transaction.get(orderRef)
      if (!orderSnapshot.exists || orderSnapshot.data().customerId !== customerId) {
        throw new KorapayPaymentError('not-found', 'Order was not found.')
      }
      const order = { id: orderSnapshot.id, ...orderSnapshot.data() }
      const expiresAt = order.expiresAt?.toDate?.() || order.expiresAt
      const customerName = [order.customerSnapshot?.firstName, order.customerSnapshot?.lastName]
        .filter((part) => typeof part === 'string' && part.trim())
        .map((part) => part.trim())
        .join(' ')
      const customerEmail = order.customerSnapshot?.email
      if (
        order.status !== 'pending_payment' ||
        order.paymentStatus !== 'unpaid' ||
        order.inventoryReservationStatus !== 'reserved' ||
        !(expiresAt instanceof Date) ||
        expiresAt.getTime() <= now.getTime()
      ) {
        throw new KorapayPaymentError('failed-precondition', 'This order is no longer payable.')
      }
      if (
        order.currency !== 'NGN' ||
        !Number.isSafeInteger(order.totalKobo)
      ) {
        throw new KorapayPaymentError(
          'failed-precondition',
          'This order does not have a supported exact sandbox payment amount.',
        )
      }
      toKorapayCheckoutAmount(order.totalKobo)
      if (
        !customerName ||
        typeof customerEmail !== 'string' ||
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customerEmail)
      ) {
        throw new KorapayPaymentError(
          'failed-precondition',
          'The order does not have valid customer payment details.',
        )
      }
      const existingReference = order.payment?.korapay?.reference
      if (existingReference) {
        if (
          order.payment?.korapay?.environment !== 'sandbox' ||
          !/^JH-SBX-[A-F0-9]{24}$/.test(existingReference)
        ) {
          throw new KorapayPaymentError('failed-precondition', 'Order payment configuration is invalid.')
        }
        const existingPaymentRef = db.collection('korapayPaymentReferences').doc(existingReference)
        const existingPaymentSnapshot = await transaction.get(existingPaymentRef)
        if (
          !existingPaymentSnapshot.exists ||
          existingPaymentSnapshot.data().orderId !== orderId ||
          existingPaymentSnapshot.data().environment !== 'sandbox'
        ) {
          throw new KorapayPaymentError('failed-precondition', 'Order payment reference is unavailable.')
        }
        return { order, reference: existingReference }
      }

      const paymentSnapshot = await transaction.get(paymentRef)
      if (paymentSnapshot.exists) {
        throw new KorapayPaymentError('aborted', 'Payment reference could not be reserved. Retry.')
      }
      const payment = {
        provider: 'korapay',
        environment: 'sandbox',
        reference,
        initiatedAt: Timestamp.fromDate(now),
      }
      transaction.update(orderRef, { 'payment.korapay': payment })
      transaction.create(paymentRef, { orderId, environment: 'sandbox', createdAt: Timestamp.fromDate(now) })
      return { order: { ...order, payment: { ...order.payment, korapay: payment } }, reference }
    })
  },

  async getKorapayPayment(reference) {
    const paymentSnapshot = await db.collection('korapayPaymentReferences').doc(reference).get()
    if (!paymentSnapshot.exists || paymentSnapshot.data().environment !== 'sandbox') return null
    const { orderId } = paymentSnapshot.data()
    const orderSnapshot = await db.collection('orders').doc(orderId).get()
    return orderSnapshot.exists
      ? { order: { id: orderSnapshot.id, ...orderSnapshot.data() } }
      : null
  },

  async expireUnpaidOrders(now, batchSize) {
    return expireUnpaidOrders(db, now, batchSize)
  },

  async createOrder(orderId, order, customerId, idempotencyKey, validatedItems) {
    const orderRef = db.collection('orders').doc(orderId)
    const idempotencyRef = db.collection('orderIdempotencyKeys').doc(`${customerId}_${idempotencyKey}`)
    const promotionClaimRef = db.collection('customerPromotionClaims').doc(customerId)
    const productItems = new Map()
    validatedItems.forEach((item) => {
      const items = productItems.get(item.productId) || []
      items.push(item)
      productItems.set(item.productId, items)
    })
    const productRefs = [...productItems.keys()].map((productId) =>
      db.collection('products').doc(productId),
    )
    await db.runTransaction(async (transaction) => {
      const idempotencySnapshot = await transaction.get(idempotencyRef)
      if (idempotencySnapshot.exists) {
        throw new OrderError('already-exists', 'An order with this idempotency key already exists.')
      }
      const promotionClaimSnapshot = order.promotions?.welcome
        ? await transaction.get(promotionClaimRef)
        : null
      const productSnapshots = await Promise.all(
        productRefs.map((productRef) => transaction.get(productRef)),
      )
      const publicProductRefs = productRefs.map((productRef) =>
        db.collection('publicProducts').doc(productRef.id),
      )
      const publicProductSnapshots = await Promise.all(
        publicProductRefs.map((publicProductRef) => transaction.get(publicProductRef)),
      )
      if (
        promotionClaimSnapshot?.exists &&
        !isWelcomeClaimAvailable(promotionClaimSnapshot)
      ) {
        throw new OrderError(
          'failed-precondition',
          'The welcome discount was already claimed by another order. Review checkout and try again.',
        )
      }
      productSnapshots.forEach((productSnapshot, index) => {
        const items = productItems.get(productSnapshot.id) || []
        const expectedProduct = items[0]
        if (
          !productSnapshot.exists ||
          productSnapshot.data().revision !== expectedProduct?.productRevision
        ) {
          throw new OrderError(
            'aborted',
            'A product changed while checkout was being completed. Review your cart and try again.',
          )
        }
        let inventoryChanges
        try {
          inventoryChanges = reserveTrackedInventory(
            { id: productSnapshot.id, ...productSnapshot.data() },
            items,
          )
        } catch (error) {
          if (error instanceof InventoryReservationError) {
            throw new OrderError(error.code, error.message)
          }
          throw error
        }
        if (Object.keys(inventoryChanges).length > 0) {
          const nextProduct = { id: productSnapshot.id, ...productSnapshot.data(), ...inventoryChanges }
          const publicProduct = nextProduct.status === 'published'
            ? toPublicCatalogProduct(nextProduct)
            : null
          transaction.update(productRefs[index], {
            ...inventoryChanges,
            updatedAt: Timestamp.now(),
          })
          if (publicProduct) transaction.set(publicProductRefs[index], publicProduct)
          else if (publicProductSnapshots[index].exists) transaction.delete(publicProductRefs[index])
        }
      })
      transaction.create(orderRef, order)
      transaction.create(idempotencyRef, { orderId, customerId, createdAt: Timestamp.now() })
      if (order.promotions?.welcome) {
        transaction.set(
          promotionClaimRef,
          makeWelcomeClaimReservation(order, new Date()),
        )
      }
    })
  },

  async getCustomerOrderById(customerId, orderId) {
    const snapshot = await db.collection('orders').doc(orderId).get()
    if (!snapshot.exists) return null
    const data = snapshot.data()
    if (data.customerId !== customerId) return null
    return { ...data, id: snapshot.id }
  },

  async getCustomerOrders(customerId, limit, startAfter) {
    let query = db.collection('orders')
      .where('customerId', '==', customerId)
      .orderBy('createdAt', 'desc')
      .limit(limit)

    if (startAfter) {
      const startAfterDoc = await db.collection('orders').doc(startAfter).get()
      // The cursor is a client supplied document identifier. It is only used
      // when it belongs to the requesting customer: a cursor taken from
      // another customer's order carries a customerId that contradicts the
      // query filter, which Firestore rejects as an invalid cursor and which
      // would otherwise surface as an opaque internal error.
      if (startAfterDoc.exists && startAfterDoc.data().customerId === customerId) {
        query = query.startAfter(startAfterDoc)
      }
    }

    const snapshot = await query.get()
    return snapshot.docs.map((entry) => ({ ...entry.data(), id: entry.id }))
  },

}

async function requireCurrentCatalogAdmin(auth) {
  if (!auth?.uid) throw new CatalogError('unauthenticated', 'Sign in is required.')
  if (auth.token?.catalogAdmin !== true) {
    throw new CatalogError('permission-denied', 'Catalog administrator access is required.')
  }
  try {
    const user = await getAuth().getUser(auth.uid)
    if (user.customClaims?.catalogAdmin !== true) {
      throw new CatalogError('permission-denied', 'Catalog administrator access is required.')
    }
  } catch (error) {
    if (error instanceof CatalogError) throw error
    if (error?.code === 'auth/user-not-found') {
      throw new CatalogError('permission-denied', 'Catalog administrator access is required.')
    }
    throw new CatalogError('unavailable', 'Authorization could not be checked.')
  }
}

async function applyCallableProtection(uid, operation) {
  await consumeCallableRateLimit(
    repository,
    uid,
    operation,
    Timestamp.now().toDate(),
  )
}

// Every exported entry point is wrapped in the project identity check. The
// check runs first, so a refused operation never contacts the wrong
// project's Authentication service, never touches Firestore, never reads a
// secret and never issues an outbound request.
function catalogCallable(operation, operationName) {
  return onCall({
    region: 'us-central1',
    maxInstances: 5,
    enforceAppCheck: appCheckEnforcementEnabled,
  }, async (request) => {
    try {
      return await withProjectIsolation(async () => {
        const auth = request.auth && { uid: request.auth.uid, token: request.auth.token }
        await requireCurrentCatalogAdmin(auth)
        await applyCallableProtection(auth.uid, operationName)
        return await operation({
          auth,
          data: request.data,
          repository,
          now: Timestamp.now(),
        })
      })()
    } catch (error) {
      if (error instanceof ProjectIsolationError) {
        throw new HttpsError(error.code, error.message)
      }
      if (error instanceof CallableProtectionError) {
        throw new HttpsError(error.code, error.message)
      }
      if (error instanceof CatalogError) throw new HttpsError(error.code, error.message)
      if (error?.code === 6 || error?.code === 'already-exists') {
        throw new HttpsError('already-exists', 'Product identifier is already in use.')
      }
      if (error?.code === 5 || error?.code === 'not-found') {
        throw new HttpsError('not-found', 'Product was not found.')
      }
      console.error('Catalog operation failed', { code: error?.code || 'unknown' })
      throw new HttpsError('internal', 'Catalog operation failed.')
    }
  })
}

function customerCallable(operation, operationName) {
  return onCall({
    region: 'us-central1',
    maxInstances: 10,
    enforceAppCheck: appCheckEnforcementEnabled,
  }, async (request) => {
    try {
      return await withProjectIsolation(async () => {
        const auth = request.auth && { uid: request.auth.uid, token: request.auth.token }
        if (!auth?.uid) throw new OrderError('unauthenticated', 'Sign in is required.')
        await applyCallableProtection(auth.uid, operationName)
        return await operation({
          auth,
          data: request.data,
          repository,
          now: Timestamp.now().toDate(),
        })
      })()
    } catch (error) {
      if (error instanceof ProjectIsolationError) {
        throw new HttpsError(error.code, error.message)
      }
      if (error instanceof CallableProtectionError) {
        throw new HttpsError(error.code, error.message)
      }
      if (error instanceof KorapayPaymentError) {
        throw new HttpsError(error.code, error.message)
      }
      if (error instanceof OrderError) throw new HttpsError(error.code, error.message)
      if (error?.code === 6 || error?.code === 'already-exists') {
        throw new HttpsError('already-exists', 'An order with this idempotency key already exists.')
      }
      if (error?.code === 5 || error?.code === 'not-found') {
        throw new HttpsError('not-found', 'Requested resource was not found.')
      }
      console.error('Order operation failed', {
        code: error?.code || 'unknown',
        name: error?.name,
      })
      throw new HttpsError('internal', 'Order operation failed.')
    }
  })
}

function addressCallable(operation, operationName) {
  return onCall({
    region: 'us-central1',
    maxInstances: 10,
    enforceAppCheck: appCheckEnforcementEnabled,
  }, async (request) => {
    try {
      return await withProjectIsolation(async () => {
        const auth = request.auth && { uid: request.auth.uid }
        if (!auth?.uid) {
          throw new AddressError('unauthenticated', 'Sign in is required.')
        }
        await applyCallableProtection(auth.uid, operationName)
        return await operation({
          auth,
          data: request.data,
          repository,
          now: Timestamp.now(),
        })
      })()
    } catch (error) {
      if (error instanceof ProjectIsolationError) {
        throw new HttpsError(error.code, error.message)
      }
      if (error instanceof CallableProtectionError) {
        throw new HttpsError(error.code, error.message)
      }
      if (error instanceof AddressError) {
        throw new HttpsError(error.code, error.message)
      }
      console.error('Saved address operation failed', { code: error?.code || 'unknown' })
      throw new HttpsError('internal', 'Saved address operation failed.')
    }
  })
}

export const createCatalogDraftCallable = catalogCallable(createCatalogDraft, 'catalog.create')
export const updateCatalogProductCallable = catalogCallable(updateCatalogProduct, 'catalog.update')
export const publishCatalogProductCallable = catalogCallable(publishCatalogProduct, 'catalog.publish')
export const archiveCatalogProductCallable = catalogCallable(archiveCatalogProduct, 'catalog.archive')
export const listAdminCatalogRecordsCallable = catalogCallable(listAdminCatalogRecords, 'catalog.list')

async function searchSupplierProducts({ auth, data }) {
  assertAdmin(auth)
  assertPlainObject(data, 'Request')
  assertOnlyFields(data, new Set(['feedName', 'pageNo', 'pageSize']), 'Request')

  const feedName = data?.feedName
  if (typeof feedName !== 'string' || !feedName.trim()) {
    throw new CatalogError('invalid-argument', 'Feed name is required.')
  }
  const pageNo = typeof data.pageNo === 'number' ? data.pageNo : 1
  const pageSize = typeof data.pageSize === 'number' ? data.pageSize : 20

  let client
  try {
    client = createSupplierClient({
      appKey: aliexpressAppKey.value(),
      appSecret: aliexpressAppSecret.value(),
      accessToken: aliexpressAccessToken.value(),
      environment: 'sandbox',
    })
  } catch (error) {
    if (error instanceof ProjectIsolationError) throw error
    if (error instanceof CatalogError) throw error
    throw new CatalogError('failed-precondition', 'Supplier integration is not configured.')
  }

  try {
    const results = await client.searchProducts({
      feedName: feedName.trim(),
      pageNo,
      pageSize,
    })
    return { products: results }
  } catch (error) {
    if (isSupplierError(error)) {
      const code = supplierErrorCode(error)
      if (code === 'deadline-exceeded') throw new CatalogError('deadline-exceeded', 'Supplier request timed out.')
      if (code === 'unavailable') throw new CatalogError('unavailable', 'Supplier service is temporarily unavailable.')
      if (code === 'supplier-error') throw new CatalogError('failed-precondition', error.message)
      throw new CatalogError('internal', 'Supplier request failed.')
    }
    if (error instanceof CatalogError) throw error
    throw new CatalogError('internal', 'Supplier request failed.')
  }
}

async function getSupplierProductDetails({ auth, data }) {
  assertAdmin(auth)
  assertPlainObject(data, 'Request')
  assertOnlyFields(data, new Set(['supplierProductId']), 'Request')

  const supplierProductId = data?.supplierProductId
  if (typeof supplierProductId !== 'string' || !supplierProductId.trim()) {
    throw new CatalogError('invalid-argument', 'Supplier product ID is required.')
  }

  let client
  try {
    client = createSupplierClient({
      appKey: aliexpressAppKey.value(),
      appSecret: aliexpressAppSecret.value(),
      accessToken: aliexpressAccessToken.value(),
      environment: 'sandbox',
    })
  } catch (error) {
    if (error instanceof ProjectIsolationError) throw error
    if (error instanceof CatalogError) throw error
    throw new CatalogError('failed-precondition', 'Supplier integration is not configured.')
  }

  try {
    const details = await client.getProductDetails({
      supplierProductId: supplierProductId.trim(),
    })
    return { product: details }
  } catch (error) {
    if (isSupplierError(error)) {
      const code = supplierErrorCode(error)
      if (code === 'deadline-exceeded') throw new CatalogError('deadline-exceeded', 'Supplier request timed out.')
      if (code === 'unavailable') throw new CatalogError('unavailable', 'Supplier service is temporarily unavailable.')
      if (code === 'not-found') throw new CatalogError('not-found', 'Supplier product was not found.')
      if (code === 'supplier-error') throw new CatalogError('failed-precondition', error.message)
      throw new CatalogError('internal', 'Supplier request failed.')
    }
    if (error instanceof CatalogError) throw error
    throw new CatalogError('internal', 'Supplier request failed.')
  }
}

async function importSupplierProduct({ auth, data, now }) {
  assertAdmin(auth)
  assertPlainObject(data, 'Request')
  assertOnlyFields(data, new Set(['supplierProductId', 'jojoHubId', 'product']), 'Request')

  const supplierProductId = data?.supplierProductId
  const jojoHubId = data?.jojoHubId
  const productInput = data?.product

  if (typeof supplierProductId !== 'string' || !supplierProductId.trim()) {
    throw new CatalogError('invalid-argument', 'Supplier product ID is required.')
  }
  if (typeof jojoHubId !== 'string' || !ID_PATTERN.test(jojoHubId)) {
    throw new CatalogError('invalid-argument', 'JOJO HUB product identifier is invalid.')
  }
  assertPlainObject(productInput, 'Product')

  const existing = await repository.getProduct(jojoHubId)
  if (existing) throw new CatalogError('already-exists', 'Product identifier is already in use.')

  let client
  try {
    client = createSupplierClient({
      appKey: aliexpressAppKey.value(),
      appSecret: aliexpressAppSecret.value(),
      accessToken: aliexpressAccessToken.value(),
      environment: 'sandbox',
    })
  } catch (error) {
    if (error instanceof ProjectIsolationError) throw error
    if (error instanceof CatalogError) throw error
    throw new CatalogError('failed-precondition', 'Supplier integration is not configured.')
  }

  let supplierProduct
  try {
    supplierProduct = await client.getProductDetails({
      supplierProductId: supplierProductId.trim(),
    })
  } catch (error) {
    if (isSupplierError(error)) {
      const code = supplierErrorCode(error)
      if (code === 'deadline-exceeded') throw new CatalogError('deadline-exceeded', 'Supplier request timed out.')
      if (code === 'unavailable') throw new CatalogError('unavailable', 'Supplier service is temporarily unavailable.')
      if (code === 'not-found') throw new CatalogError('not-found', 'Supplier product was not found.')
      if (code === 'supplier-error') throw new CatalogError('failed-precondition', error.message)
      throw new CatalogError('internal', 'Supplier request failed.')
    }
    if (error instanceof CatalogError) throw error
    throw new CatalogError('internal', 'Supplier request failed.')
  }

  const supplierData = normalizeSupplierProductForDraft(supplierProduct)

  const product = normalizeEditable(productInput, null, auth.uid, now, { creating: true })
  product.id = jojoHubId
  product.status = 'draft'
  product.createdAt = now
  product.updatedAt = now
  product.revision = 1
  product.createdBy = auth.uid
  product.updatedBy = auth.uid

  product.supplierProductId = supplierData.supplierProductId
  product.supplierProductName = supplierData.supplierProductName
  product.supplierCurrency = supplierData.supplierCurrency
  product.supplierPrice = supplierData.supplierPrice
  product.supplierStock = supplierData.supplierStock
  product.supplierStockStatus = supplierData.supplierStockStatus
  product.supplierShippingInfo = supplierData.supplierShippingInfo
  product.supplierLastCheckedAt = supplierData.supplierLastCheckedAt
  product.supplierImages = supplierData.supplierImages
  product.supplierVariants = supplierData.supplierVariants
  product.supplierCategory = supplierData.supplierCategory
  product.supplierBrand = supplierData.supplierBrand
  product.supplierSourceUrl = supplierData.supplierSourceUrl
  product.importStatus = 'draft'
  product.importSource = 'aliexpress'

  await repository.createProduct(jojoHubId, product)
  return { id: jojoHubId, status: product.status, supplierProductId }
}

export const searchSupplierProductsCallable = catalogCallable(searchSupplierProducts, 'supplier.search')
export const getSupplierProductDetailsCallable = catalogCallable(getSupplierProductDetails, 'supplier.details')
export const importSupplierProductCallable = catalogCallable(importSupplierProduct, 'supplier.import')

export const createOrderCallable = customerCallable(
  gateOrderCreation(() => orderSubmissionEnabled.value(), createOrder),
  'order.create',
)
export const getCheckoutPromotionPreviewCallable = customerCallable(getCheckoutPromotionPreview, 'promotion.preview')
export const getCustomerOrderByIdCallable = customerCallable(getCustomerOrderById, 'order.get')
export const getCustomerOrdersCallable = customerCallable(getCustomerOrders, 'order.history')
export const cancelCustomerOrderCallable = customerCallable(cancelCustomerOrder, 'order.cancel')
export const initiateKorapayPaymentCallable = customerCallable(
  ({ auth, data, repository: orderRepository, now }) => initiateKorapayPayment({
    auth,
    data,
    repository: orderRepository,
    config: {
      environment: 'sandbox',
      publicKey: korapaySandboxPublicKey.value(),
    },
    now,
  }),
  'payment.initiate',
)
export const addSavedAddressCallable = addressCallable(addSavedAddress, 'address.add')
export const updateSavedAddressCallable = addressCallable(updateSavedAddress, 'address.update')
export const deleteSavedAddressCallable = addressCallable(deleteSavedAddress, 'address.delete')
export const setDefaultSavedAddressCallable = addressCallable(setDefaultSavedAddress, 'address.set-default')

export const expireUnpaidOrdersScheduled = onSchedule({
  schedule: 'every 5 minutes',
  region: 'us-central1',
  timeZone: 'UTC',
  timeoutSeconds: 300,
}, async () => {
  // The scheduler mutates orders, reserved stock and promotion claims, so it
  // is refused outside the allowed projects before it touches anything.
  await withProjectIsolation(async () => {
    const result = await repository.expireUnpaidOrders(new Date(), 100)
    console.info('Unpaid-order expiry run completed', result)
  })()
})

export const korapaySandboxWebhook = onRequest({
  region: 'us-central1',
  maxInstances: 10,
  timeoutSeconds: 60,
  secrets: [korapaySandboxSecretKey],
}, async (request, response) => {
  // The webhook is refused outside the allowed projects before the payment
  // secret is read and before any payment record is written.
  try {
    assertIsolatedProject()
  } catch {
    response.status(503).send('Sandbox webhook is not available in this project.')
    return
  }
  if (request.method !== 'POST') {
    response.set('Allow', 'POST').status(405).send('Method not allowed.')
    return
  }
  // Advisory only: the content-length header can be omitted by a chunked
  // request, so this is a cheap early rejection rather than a hard limit.
  const contentLength = Number(request.get('content-length') || 0)
  if (contentLength > 64 * 1024) {
    response.status(413).send('Payload too large.')
    return
  }
  let secretKey
  try {
    secretKey = korapaySandboxSecretKey.value()
  } catch {
    response.status(503).send('Sandbox webhook is not configured.')
    return
  }
  if (!secretKey?.startsWith('sk_test_')) {
    response.status(503).send('Sandbox webhook is not configured.')
    return
  }
  try {
    const result = await processKorapayWebhook({
      body: request.body,
      signature: request.get('x-korapay-signature'),
      secretKey,
      repository,
      rawBody: request.rawBody,
    })
    console.info('Kora sandbox webhook processed', { outcome: result.outcome })
    response.status(200).json({ received: true })
  } catch (error) {
    if (error instanceof KorapayPaymentError) {
      const status = error.code === 'permission-denied'
        ? 401
        : error.code === 'not-found'
          ? 404
          : error.code === 'failed-precondition'
            ? 409
            : 400
      response.status(status).send('Webhook was not accepted.')
      return
    }
    console.error('Kora sandbox webhook processing failed', { code: error?.code || 'unknown' })
    response.status(500).send('Webhook processing failed.')
  }
})
