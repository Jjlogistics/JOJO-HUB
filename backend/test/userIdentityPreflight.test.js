import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  auditUserIdentityDocuments,
  assertUserIdentityPreflight,
  UserIdentityPreflightError,
} from '../src/repositories/userIdentityPreflight.js'

test('legacy users missing optional identity fields pass preflight', () => {
  const report = auditUserIdentityDocuments([
    { _id: 'legacy-1', email: 'legacy@example.com' },
    { _id: 'legacy-2', email: 'second@example.com' },
  ])

  assert.equal(report.totalRecords, 2)
  assert.equal(report.missing.emailNormalized, 2)
  assert.deepEqual(report.blockingRecordIds, [])
})

test('preflight detects duplicate and case-insensitive email collisions', () => {
  const report = auditUserIdentityDocuments([
    { _id: 'one', email: 'User@example.com' },
    { _id: 'two', email: 'user@example.com' },
  ])

  assert.equal(report.duplicates.email.length, 0)
  assert.equal(report.duplicates.emailCaseInsensitive.length, 1)
  assert.deepEqual(report.duplicates.emailCaseInsensitive[0].recordIds.sort(), ['one', 'two'])
  assert.deepEqual(report.blockingRecordIds.sort(), ['one', 'two'])
})

test('preflight detects duplicate normalized emails', () => {
  const report = auditUserIdentityDocuments([
    { _id: 'one', email: 'one@example.com', emailNormalized: 'shared@example.com' },
    { _id: 'two', email: 'two@example.com', emailNormalized: 'shared@example.com' },
  ])

  assert.equal(report.duplicates.emailNormalized.length, 1)
  assert.equal(report.mismatchedEmailNormalized.count, 2)
  assert.equal(report.invalid.length, 2)
})

test('preflight detects null, empty and invalid identity values', () => {
  const report = auditUserIdentityDocuments([
    { _id: 'null-email', email: null },
    { _id: 'empty-normalized', email: 'valid@example.com', emailNormalized: '' },
    { _id: 'empty-normalized-2', email: 'other@example.com', emailNormalized: ' ' },
  ])

  assert.equal(report.nullValues.email, 1)
  assert.equal(report.emptyValues.emailNormalized, 2)
  assert.equal(report.invalid.length, 3)
  assert.deepEqual(report.blockingRecordIds.sort(), ['empty-normalized', 'empty-normalized-2', 'null-email'])
})

test('collection preflight stops initialization callers on conflicts', async () => {
  const collection = {
    find() {
      return {
        async toArray() {
          return [{ _id: 'conflict', email: 'bad', emailNormalized: 'bad' }]
        },
      }
    },
  }
  await assert.rejects(
    () => assertUserIdentityPreflight(collection),
    (error) => error instanceof UserIdentityPreflightError &&
      error.code === 'USER_IDENTITY_PREFLIGHT_FAILED' &&
      error.report.blockingRecordIds.includes('conflict'),
  )
})
