import { normalizeEmail } from '../utils/emailIdentity.js'

const IDENTITY_FIELDS = ['email', 'emailNormalized']

function hasOwn(document, field) {
  return Object.prototype.hasOwnProperty.call(document, field)
}

function safeId(document) {
  return document?._id == null ? 'unknown' : String(document._id)
}

function addToGroup(groups, key, document) {
  if (!groups.has(key)) groups.set(key, [])
  groups.get(key).push(safeId(document))
}

function duplicateGroups(groups) {
  return [...groups.values()]
    .filter((recordIds) => recordIds.length > 1)
    .map((recordIds) => ({
      count: recordIds.length,
      recordIds,
    }))
}

function identityKey(value) {
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : null
}

function recordIdsFromGroups(groups) {
  return [...new Set(groups.flatMap((group) => group.recordIds))]
}

export function auditUserIdentityDocuments(documents = []) {
  const emailExact = new Map()
  const emailInsensitive = new Map()
  const emailNormalized = new Map()
  const missing = Object.fromEntries(IDENTITY_FIELDS.map((field) => [field, 0]))
  const nullValues = Object.fromEntries(IDENTITY_FIELDS.map((field) => [field, 0]))
  const emptyValues = Object.fromEntries(IDENTITY_FIELDS.map((field) => [field, 0]))
  const invalidRecords = new Map()
  const mismatchRecords = new Set()

  const markInvalid = (document, field) => {
    const id = safeId(document)
    if (!invalidRecords.has(id)) invalidRecords.set(id, new Set())
    invalidRecords.get(id).add(field)
  }

  for (const document of documents) {
    for (const field of IDENTITY_FIELDS) {
      if (!hasOwn(document, field)) {
        missing[field] += 1
        continue
      }
      if (document[field] === null) {
        nullValues[field] += 1
        markInvalid(document, field)
        continue
      }
      if (typeof document[field] === 'string' && document[field].trim() === '') {
        emptyValues[field] += 1
        markInvalid(document, field)
      }
    }

    const emailResult = normalizeEmail(document.email)
    if (!emailResult.valid) {
      markInvalid(document, 'email')
    } else {
      addToGroup(emailExact, document.email, document)
      addToGroup(emailInsensitive, emailResult.emailNormalized, document)
    }

    if (document.emailNormalized !== undefined && document.emailNormalized !== null) {
      if (typeof document.emailNormalized !== 'string' || !document.emailNormalized.trim()) {
        markInvalid(document, 'emailNormalized')
      } else {
        addToGroup(emailNormalized, document.emailNormalized, document)
        if (document.emailNormalized !== emailResult.emailNormalized) {
          mismatchRecords.add(safeId(document))
          markInvalid(document, 'emailNormalized')
        }
      }
    }

  }

  const duplicates = {
    email: duplicateGroups(emailExact),
    emailCaseInsensitive: duplicateGroups(emailInsensitive),
    emailNormalized: duplicateGroups(emailNormalized),
  }
  const invalid = [...invalidRecords].map(([recordId, fields]) => ({
    recordId,
    fields: [...fields].sort(),
  }))
  const duplicateRecordIds = Object.values(duplicates).flatMap(recordIdsFromGroups)
  return {
    totalRecords: documents.length,
    missing,
    nullValues,
    emptyValues,
    duplicates,
    mismatchedEmailNormalized: {
      count: mismatchRecords.size,
      recordIds: [...mismatchRecords],
    },
    invalid,
    blockingRecordIds: [...new Set([
      ...duplicateRecordIds,
      ...invalid.map((entry) => entry.recordId),
    ])],
  }
}

export class UserIdentityPreflightError extends Error {
  constructor(report) {
    super('User identity preflight found conflicts that require manual review.')
    this.name = 'UserIdentityPreflightError'
    this.code = 'USER_IDENTITY_PREFLIGHT_FAILED'
    this.report = report
  }
}

export async function inspectUserIdentityCollection(collection) {
  if (!collection || typeof collection.find !== 'function') {
    throw new Error('A users collection is required for identity preflight.')
  }
  const documents = await collection.find({}, {
    projection: { _id: 1, email: 1, emailNormalized: 1 },
  }).toArray()
  return auditUserIdentityDocuments(documents)
}

export async function assertUserIdentityPreflight(collection) {
  const report = await inspectUserIdentityCollection(collection)
  if (report.blockingRecordIds.length > 0) throw new UserIdentityPreflightError(report)
  return report
}
