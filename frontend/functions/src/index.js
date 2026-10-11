import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { Timestamp, getFirestore } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import {
  CatalogError,
  archiveCatalogProduct,
  createCatalogDraft,
  listAdminCatalogRecords,
  publishCatalogProduct,
  updateCatalogProduct,
} from './catalogDomain.js'

initializeApp()
const db = getFirestore()

const repository = {
  async getProduct(id) {
    const snapshot = await db.collection('products').doc(id).get()
    return snapshot.exists ? { id: snapshot.id, ...snapshot.data() } : null
  },
  async createProduct(id, product) {
    const productRef = db.collection('products').doc(id)
    const slugRef = product.slug ? db.collection('productSlugs').doc(product.slug) : null
    await db.runTransaction(async (transaction) => {
      const productSnapshot = await transaction.get(productRef)
      if (productSnapshot.exists) throw new CatalogError('already-exists', 'Product identifier is already in use.')
      if (slugRef) {
        const slugSnapshot = await transaction.get(slugRef)
        const matchingProducts = await transaction.get(db.collection('products').where('slug', '==', product.slug).limit(2))
        if (slugSnapshot.exists || !matchingProducts.empty) {
          throw new CatalogError('already-exists', 'Product slug is already in use.')
        }
      }
      transaction.create(productRef, product)
      if (slugRef) transaction.create(slugRef, { productId: id })
    })
  },
  async updateProduct(id, changes, previousSlug, expected = {}) {
    const productRef = db.collection('products').doc(id)
    const nextSlug = Object.hasOwn(changes, 'slug') ? changes.slug : (previousSlug || '')
    const addSlugRef = nextSlug ? db.collection('productSlugs').doc(nextSlug) : null
    const removeSlugRef = previousSlug && previousSlug !== nextSlug
      ? db.collection('productSlugs').doc(previousSlug)
      : null

    await db.runTransaction(async (transaction) => {
      const productSnapshot = await transaction.get(productRef)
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
      transaction.set(productRef, changes, { merge: true })
      if (oldSlugRef && oldSlugSnapshot?.exists && oldSlugSnapshot.data().productId === id) transaction.delete(oldSlugRef)
      if (shouldReserveSlug) transaction.create(addSlugRef, { productId: id })
    })
  },
  async listProducts() {
    const snapshot = await db.collection('products').get()
    return snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }))
      .sort((first, second) => String(first.name || '').localeCompare(String(second.name || '')))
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

function callable(operation) {
  return onCall({ region: 'us-central1', maxInstances: 5 }, async (request) => {
    try {
      const auth = request.auth && { uid: request.auth.uid, token: request.auth.token }
      await requireCurrentCatalogAdmin(auth)
      return await operation({
        auth,
        data: request.data,
        repository,
        now: Timestamp.now(),
      })
    } catch (error) {
      if (error instanceof CatalogError) throw new HttpsError(error.code, error.message)
      if (error?.code === 6 || error?.code === 'already-exists') {
        throw new HttpsError('already-exists', 'Product identifier is already in use.')
      }
      if (error?.code === 5 || error?.code === 'not-found') {
        throw new HttpsError('not-found', 'Product was not found.')
      }
      // Admin SDK access bypasses Firestore rules. Every request is
      // authenticated and validated above before reaching these writes.
      console.error('Catalog operation failed', { code: error?.code || 'unknown' })
      throw new HttpsError('internal', 'Catalog operation failed.')
    }
  })
}

// No callable or HTTP endpoint can mint administrator claims.
export const createCatalogDraftCallable = callable(createCatalogDraft)
export const updateCatalogProductCallable = callable(updateCatalogProduct)
export const publishCatalogProductCallable = callable(publishCatalogProduct)
export const archiveCatalogProductCallable = callable(archiveCatalogProduct)
export const listAdminCatalogRecordsCallable = callable(listAdminCatalogRecords)

