import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { initializeApp as initializeAdminApp } from 'firebase-admin/app'
import { getAuth as getAdminAuth } from 'firebase-admin/auth'
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore'
import { deleteApp, initializeApp as initializeClientApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, getIdToken, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { updateCatalogAdminClaim } from '../src/claimsDomain.js'

const projectId = 'demo-jojo-hub-catalog-rules'
const adminApp = initializeAdminApp({ projectId })
const clientApp = initializeClientApp({ projectId, apiKey: 'fake-api-key' }, `catalog-emulator-${randomUUID()}`)
const adminAuth = getAdminAuth(adminApp)
const adminDb = getAdminFirestore(adminApp)
const clientAuth = getAuth(clientApp)
const functions = getFunctions(clientApp, 'us-central1')
const suffix = randomUUID().replaceAll('-', '').slice(0, 16)
const adminUid = `catalog-admin-${suffix}`
const customerUid = `catalog-user-${suffix}`
const productId = `emulator-product-${suffix}`
let adminUser
let customerUser
const testPassword = 'emulator-only-password-83!'

function callable(name) {
  return httpsCallable(functions, name)
}

function publishablePayload() {
  return {
    id: productId,
    product: {
      slug: `emulator-product-${suffix}`,
      name: 'Emulator product',
      description: 'A local emulator fixture used only to verify callable behavior.',
      category: 'Gifts',
      images: [{ url: '/products/emulator.svg', altText: 'Emulator test product' }],
      baseCurrency: 'NGN',
      priceKobo: 125000,
      priceEvidenceRef: 'local-fixture:price',
      priceEvidenceReviewed: true,
      availabilityEvidenceRef: 'local-fixture:availability',
      availabilityEvidenceReviewed: true,
      inventory: { trackingMode: 'tracked', quantity: 3 },
      variants: [],
    },
  }
}

before(async () => {
  connectAuthEmulator(clientAuth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  adminUser = await adminAuth.createUser({ uid: adminUid, email: `${adminUid}@example.invalid`, password: testPassword })
  customerUser = await adminAuth.createUser({ uid: customerUid, email: `${customerUid}@example.invalid`, password: testPassword })
  await adminAuth.setCustomUserClaims(adminUid, { retainThisClaim: 'test' })
  await adminAuth.setCustomUserClaims(adminUid, updateCatalogAdminClaim((await adminAuth.getUser(adminUid)).customClaims, true))
})

after(async () => {
  await signOut(clientAuth).catch(() => {})
  await adminDb.collection('products').doc(productId).delete().catch(() => {})
  await adminDb.collection('productSlugs').doc(`emulator-product-${suffix}`).delete().catch(() => {})
  await Promise.all([
    adminUser && adminAuth.deleteUser(adminUid).catch(() => {}),
    customerUser && adminAuth.deleteUser(customerUid).catch(() => {}),
  ])
  await Promise.all([adminApp.delete(), deleteApp(clientApp)])
})

test('callables reject unauthenticated and non-admin catalog requests', async () => {
  await assert.rejects(callable('listAdminCatalogRecordsCallable')(), (error) => error.code === 'functions/unauthenticated')
  await signInWithEmailAndPassword(clientAuth, customerUser.email, testPassword)
  await getIdToken(clientAuth.currentUser, true)
  await assert.rejects(callable('listAdminCatalogRecordsCallable')(), (error) => error.code === 'functions/permission-denied')
  await assert.rejects(callable('createCatalogDraftCallable')({ id: productId, product: {} }), (error) => error.code === 'functions/permission-denied')
})

test('callables validate, create, publish, list and archive only authorized catalog records', async () => {
  await adminAuth.setCustomUserClaims(adminUid, updateCatalogAdminClaim((await adminAuth.getUser(adminUid)).customClaims, true))
  await signOut(clientAuth)
  await signInWithEmailAndPassword(clientAuth, adminUser.email, testPassword)
  await getIdToken(clientAuth.currentUser, true)

  await assert.rejects(callable('createCatalogDraftCallable')({
    id: productId,
    product: { ...publishablePayload().product, priceEvidenceReviewed: false },
  }), (error) => error.code === 'functions/invalid-argument')

  const created = await callable('createCatalogDraftCallable')(publishablePayload())
  assert.deepEqual(created.data, { id: productId, status: 'draft' })
  const storedDraft = (await adminDb.collection('products').doc(productId).get()).data()
  assert.equal(storedDraft.createdBy, adminUid)
  assert.equal(storedDraft.priceVerification.verificationMethod, 'admin-attestation-v1')
  assert.equal(storedDraft.status, 'draft')

  await callable('publishCatalogProductCallable')({ id: productId })
  const listed = await callable('listAdminCatalogRecordsCallable')()
  assert.equal(listed.data.find((entry) => entry.id === productId)?.status, 'published')

  await callable('archiveCatalogProductCallable')({ id: productId })
  const archived = (await adminDb.collection('products').doc(productId).get()).data()
  assert.equal(archived.status, 'archived')

  // The ID token still carries the old claim, but the callable checks the
  // current Auth record and must immediately reject after revocation.
  await adminAuth.setCustomUserClaims(adminUid, updateCatalogAdminClaim((await adminAuth.getUser(adminUid)).customClaims, false))
  await assert.rejects(callable('listAdminCatalogRecordsCallable')(), (error) => error.code === 'functions/permission-denied')
  assert.deepEqual((await adminAuth.getUser(adminUid)).customClaims, { retainThisClaim: 'test' })
})
