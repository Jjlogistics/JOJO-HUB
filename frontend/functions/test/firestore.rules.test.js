import test, { after, before, beforeEach } from 'node:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore'

const here = dirname(fileURLToPath(import.meta.url))
const rules = await readFile(resolve(here, '../../firestore.rules'), 'utf8')
let environment
const projectId = 'demo-jojo-hub-catalog-rules'

const eligibleProduct = {
  id: 'verified-product',
  slug: 'verified-product',
  name: 'Verified product',
  description: 'Test fixture only',
  category: 'Gifts',
  images: [{ url: '/products/gift.svg', altText: 'A gift' }],
  status: 'published',
  baseCurrency: 'NGN',
  priceKobo: 125000,
  priceVerification: { status: 'verified', sourceRef: 'fixture', verificationMethod: 'admin-attestation-v1', verifiedBy: 'admin', verifiedAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')) },
  variants: [],
  inventory: { trackingMode: 'untracked', quantity: null },
  availability: { status: 'verified', sourceRef: 'fixture', verificationMethod: 'admin-attestation-v1', verifiedBy: 'admin', verifiedAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')) },
  createdAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')),
  updatedAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')),
  createdBy: 'admin',
  updatedBy: 'admin',
}

const profileB = {
  uid: 'user-b', firstName: 'User', lastName: 'B', email: 'b@example.com',
  country: 'Nigeria', countryCode: '+234', phone: '+2348000000000',
  preferredCurrency: 'NGN', createdAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')),
  updatedAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')),
}
const addressB = {
  label: 'Home', firstName: 'User', lastName: 'B', phone: '+2348000000000',
  country: 'Nigeria', countryCode: '+234', street: '1 Test Road', apartment: '',
  city: 'Lagos', stateRegion: 'Lagos', postalCode: '100001', isDefault: true,
  createdAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')),
  updatedAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')),
}

before(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { host: '127.0.0.1', port: 8080, rules },
  })
})

beforeEach(async () => {
  await environment.clearFirestore()
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    await setDoc(doc(db, 'products', 'verified-product'), eligibleProduct)
    await setDoc(doc(db, 'products', 'draft-product'), { ...eligibleProduct, id: 'draft-product', slug: 'draft-product', status: 'draft' })
    await setDoc(doc(db, 'users', 'user-b'), profileB)
    await setDoc(doc(db, 'users', 'user-b', 'addresses', 'home'), addressB)
    await setDoc(doc(db, 'orders', 'order-1'), { customerId: 'user-b' })
    await setDoc(doc(db, 'reviews', 'review-1'), { customerId: 'user-b' })
  })
})

after(async () => {
  await environment?.cleanup()
})

test('anonymous users can read eligible public products but not drafts or write products', async () => {
  const db = environment.unauthenticatedContext().firestore()
  await assertSucceeds(getDoc(doc(db, 'products', 'verified-product')))
  await assertFails(getDoc(doc(db, 'products', 'draft-product')))
  await assertFails(setDoc(doc(db, 'products', 'anonymous-product'), eligibleProduct))
})

test('customers can read only eligible catalog products and cannot create, edit, publish, archive or delete records', async () => {
  const db = environment.authenticatedContext('customer-a').firestore()
  await assertSucceeds(getDoc(doc(db, 'products', 'verified-product')))
  await assertFails(getDoc(doc(db, 'products', 'draft-product')))
  await assertFails(setDoc(doc(db, 'products', 'customer-draft'), { ...eligibleProduct, status: 'draft' }))
  await assertFails(setDoc(doc(db, 'products', 'verified-product'), { ...eligibleProduct, status: 'published', priceKobo: 1 }, { merge: true }))
  await assertFails(updateDoc(doc(db, 'products', 'verified-product'), { status: 'archived' }))
  await assertFails(deleteDoc(doc(db, 'products', 'verified-product')))
})

test('even a context with a catalog admin claim cannot use client SDK writes', async () => {
  const db = environment.authenticatedContext('claimed-admin', { catalogAdmin: true }).firestore()
  await assertFails(getDoc(doc(db, 'products', 'draft-product')))
  await assertFails(setDoc(doc(db, 'products', 'attempted-admin-write'), { ...eligibleProduct, id: 'attempted-admin-write' }))
})

test('customers cannot read or alter another user profile or saved addresses', async () => {
  const db = environment.authenticatedContext('user-a', { email: 'a@example.com' }).firestore()
  await assertFails(getDoc(doc(db, 'users', 'user-b')))
  await assertFails(updateDoc(doc(db, 'users', 'user-b'), { firstName: 'Changed' }))
  await assertFails(getDoc(doc(db, 'users', 'user-b', 'addresses', 'home')))
  await assertFails(updateDoc(doc(db, 'users', 'user-b', 'addresses', 'home'), { city: 'Changed' }))
  await assertFails(deleteDoc(doc(db, 'users', 'user-b', 'addresses', 'home')))
})

test('owners retain profile and address access while profile role injection is denied', async () => {
  const db = environment.authenticatedContext('user-b', { email: 'b@example.com' }).firestore()
  await assertSucceeds(getDoc(doc(db, 'users', 'user-b')))
  await assertSucceeds(getDoc(doc(db, 'users', 'user-b', 'addresses', 'home')))
  await assertSucceeds(updateDoc(doc(db, 'users', 'user-b'), { firstName: 'Updated', updatedAt: Timestamp.now() }))
  await assertSucceeds(updateDoc(doc(db, 'users', 'user-b', 'addresses', 'home'), { city: 'Abuja', updatedAt: Timestamp.now() }))
  await assertFails(setDoc(doc(db, 'users', 'user-c'), { ...profileB, uid: 'user-c', email: 'c@example.com', catalogAdmin: true }))
  await assertFails(updateDoc(doc(db, 'users', 'user-b'), { catalogAdmin: true }))
})

test('orders and reviews stay inaccessible to direct client SDK requests', async () => {
  const db = environment.authenticatedContext('user-b').firestore()
  await assertFails(getDoc(doc(db, 'orders', 'order-1')))
  await assertFails(setDoc(doc(db, 'orders', 'forged'), { customerId: 'user-b', total: 1, paymentStatus: 'paid' }))
  await assertFails(getDoc(doc(db, 'reviews', 'review-1')))
  await assertFails(setDoc(doc(db, 'reviews', 'forged'), { verifiedPurchase: true }))
})

test('rules reject a customer query that could include unpublished products', async () => {
  const db = environment.authenticatedContext('customer-a').firestore()
  await assertFails(getDocs(query(collection(db, 'products'), where('category', '==', 'Gifts'))))
})
