import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore'
import { db, isConfigured } from './firebase'
import { getCountryByCode } from '../data/countries'
import { toInternationalPhone } from '../utils/phoneValidation'
import { createFirestoreError } from '../utils/firestoreErrors'
import { BASE_CURRENCY, isSupportedCurrency } from '../utils/currency'

const EDITABLE_FIELDS = [
  'firstName',
  'lastName',
  'country',
  'phone',
  'preferredCurrency',
]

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

function sanitizeString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function buildProfileDocument({
  uid,
  firstName,
  lastName,
  email,
  country,
  phone,
  preferredCurrency = BASE_CURRENCY,
}) {
  const countryRecord = getCountryByCode(country)
  return {
    uid,
    firstName: sanitizeString(firstName),
    lastName: sanitizeString(lastName),
    email: sanitizeString(email),
    country: sanitizeString(country),
    countryCode: countryRecord ? countryRecord.callingCode : '',
    phone: toInternationalPhone(phone, country),
    preferredCurrency: isSupportedCurrency(preferredCurrency)
      ? preferredCurrency
      : BASE_CURRENCY,
    updatedAt: serverTimestamp(),
  }
}

export function pickEditableProfileFields(fields) {
  const result = {}
  EDITABLE_FIELDS.forEach((field) => {
    if (fields[field] !== undefined) {
      result[field] = fields[field]
    }
  })
  return result
}

export async function createProfile(uid, data) {
  assertFirestore()
  assertUid(uid)

  const documentRef = doc(db, 'users', uid)
  const profile = buildProfileDocument({ uid, ...data })

  // The document path is derived from the authenticated UID, so retries
  // reuse the same document instead of creating duplicates. If a previous
  // attempt already succeeded, merge the editable fields again safely.
  const existing = await getDoc(documentRef)
  if (existing.exists()) {
    // Merge editable fields only; never reset the original
    // creation timestamp on a retry.
    const editable = { ...profile }
    delete editable.createdAt
    await updateDoc(documentRef, editable)
    return { uid, created: false }
  }

  await setDoc(
    documentRef,
    { ...profile, createdAt: serverTimestamp() },
    { merge: true },
  )
  return { uid, created: true }
}

export async function getProfile(uid) {
  assertFirestore()
  assertUid(uid)

  const snapshot = await getDoc(doc(db, 'users', uid))
  if (!snapshot.exists()) {
    return null
  }
  return { uid: snapshot.id, ...snapshot.data() }
}

export async function updateProfile(uid, fields) {
  assertFirestore()
  assertUid(uid)

  const editable = pickEditableProfileFields(fields)
  const allowedKeys = Object.keys(editable)
  if (allowedKeys.length === 0) {
    throw createFirestoreError('firestore/validation')
  }

  const documentRef = doc(db, 'users', uid)
  const data = { ...editable, updatedAt: serverTimestamp() }

  if (editable.country !== undefined) {
    const countryRecord = getCountryByCode(editable.country)
    data.countryCode = countryRecord ? countryRecord.callingCode : ''
  }

  await updateDoc(documentRef, data)
  return { uid }
}
