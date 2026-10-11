import {
  collection,
  doc,
  getDocs,
  query,
  orderBy,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore'
import { db, isConfigured } from './firebase'
import { getCountryByCode } from '../data/countries'
import { toInternationalPhone } from '../utils/phoneValidation'
import { createFirestoreError } from '../utils/firestoreErrors'

const ADDRESS_LABELS = ['Home', 'Work', 'Other']

function assertFirestore() {
  if (!isConfigured || !db) {
    throw createFirestoreError('firestore/not-configured')
  }
}

function assertUid(uid) {
  if (typeof uid !== 'string' || uid.length === 0) {
    throw createFirestoreError('firestore/no-user')
  }
}

function assertAddressId(addressId) {
  if (typeof addressId !== 'string' || addressId.length === 0) {
    throw createFirestoreError('firestore/no-address')
  }
}

function sanitizeString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeAddressInput(input) {
  const country = sanitizeString(input.country)
  const countryRecord = getCountryByCode(country)
  const label = sanitizeString(input.label)
  const normalized = {
    label: ADDRESS_LABELS.includes(label) ? label : 'Other',
    firstName: sanitizeString(input.firstName),
    lastName: sanitizeString(input.lastName),
    phone: toInternationalPhone(input.phone, country),
    country,
    countryCode: countryRecord ? countryRecord.callingCode : '',
    street: sanitizeString(input.street),
    apartment: sanitizeString(input.apartment),
    city: sanitizeString(input.city),
    stateRegion: sanitizeString(input.stateRegion),
    postalCode: sanitizeString(input.postalCode),
    isDefault: Boolean(input.isDefault),
  }

  const required = [
    'firstName',
    'lastName',
    'phone',
    'country',
    'street',
    'city',
    'stateRegion',
    'postalCode',
  ]
  const hasEmptyRequired = required.some((field) => !normalized[field])
  if (hasEmptyRequired) {
    throw createFirestoreError('firestore/validation')
  }

  return normalized
}

function addressesRef(uid) {
  return collection(db, 'users', uid, 'addresses')
}

export async function listAddresses(uid) {
  assertFirestore()
  assertUid(uid)

  const snapshot = await getDocs(
    query(addressesRef(uid), orderBy('createdAt', 'asc')),
  )
  return snapshot.docs.map((document) => ({
    id: document.id,
    ...document.data(),
  }))
}

async function refreshDefaultFlags(batch, uid, keepDefaultId) {
  const existing = await listAddresses(uid)
  existing.forEach((address) => {
    if (address.id === keepDefaultId) return
    batch.update(doc(addressesRef(uid), address.id), {
      isDefault: false,
      updatedAt: serverTimestamp(),
    })
  })
}

export async function addAddress(uid, input) {
  assertFirestore()
  assertUid(uid)

  const data = normalizeAddressInput(input)
  const collectionRef = addressesRef(uid)
  const newRef = doc(collectionRef)
  const batch = writeBatch(db)

  batch.set(newRef, {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  if (data.isDefault) {
    await refreshDefaultFlags(batch, uid, newRef.id)
  }

  await batch.commit()
  return { id: newRef.id }
}

export async function updateAddress(uid, addressId, input) {
  assertFirestore()
  assertUid(uid)
  assertAddressId(addressId)

  const data = normalizeAddressInput(input)
  const collectionRef = addressesRef(uid)
  const targetRef = doc(collectionRef, addressId)
  const batch = writeBatch(db)

  batch.update(targetRef, { ...data, updatedAt: serverTimestamp() })

  if (data.isDefault) {
    await refreshDefaultFlags(batch, uid, addressId)
  }

  await batch.commit()
  return { id: addressId }
}

export async function deleteAddress(uid, addressId) {
  assertFirestore()
  assertUid(uid)
  assertAddressId(addressId)

  const collectionRef = addressesRef(uid)
  const existing = await listAddresses(uid)
  const target = existing.find((address) => address.id === addressId)
  const batch = writeBatch(db)

  batch.delete(doc(collectionRef, addressId))

  // Keep at most one default: if the deleted address was the default,
  // promote the next remaining address so the customer always has one.
  if (target && target.isDefault) {
    const nextDefault = existing.find((address) => address.id !== addressId)
    if (nextDefault) {
      batch.update(doc(collectionRef, nextDefault.id), {
        isDefault: true,
        updatedAt: serverTimestamp(),
      })
    }
  }

  await batch.commit()
  return { id: addressId }
}

export async function setDefaultAddress(uid, addressId) {
  assertFirestore()
  assertUid(uid)
  assertAddressId(addressId)

  const collectionRef = addressesRef(uid)
  const existing = await listAddresses(uid)
  const target = existing.find((address) => address.id === addressId)
  if (!target) {
    throw createFirestoreError('firestore/not-found')
  }

  const batch = writeBatch(db)
  existing.forEach((address) => {
    batch.update(doc(collectionRef, address.id), {
      isDefault: address.id === addressId,
      updatedAt: serverTimestamp(),
    })
  })
  await batch.commit()
  return { id: addressId }
}
