import test from 'node:test'
import assert from 'node:assert/strict'
import { updateCatalogAdminClaim } from '../src/claimsDomain.js'

test('granting the catalog admin claim preserves unrelated claims', () => {
  assert.deepEqual(
    updateCatalogAdminClaim({ subscriber: true, supportAgent: 'level-1' }, true),
    { subscriber: true, supportAgent: 'level-1', catalogAdmin: true },
  )
})

test('revoking the catalog admin claim preserves unrelated claims', () => {
  assert.deepEqual(
    updateCatalogAdminClaim({ subscriber: true, catalogAdmin: true }, false),
    { subscriber: true },
  )
})

test('handles users without existing custom claims', () => {
  assert.deepEqual(updateCatalogAdminClaim(null, true), { catalogAdmin: true })
  assert.deepEqual(updateCatalogAdminClaim(null, false), {})
})
