import { describe, expect, it } from 'vitest'
import { canWriteCatalogDrafts } from './catalogAdminService'

describe('catalog draft write environment guard', () => {
  it('allows writes only when both application settings explicitly select sandbox', () => {
    expect(canWriteCatalogDrafts({ mode: 'sandbox', environment: 'sandbox' })).toBe(true)
  })

  it.each([
    { mode: 'production', environment: 'production' },
    { mode: 'development', environment: 'sandbox' },
    { mode: 'sandbox', environment: 'production' },
    { mode: 'emulator', environment: 'emulator' },
  ])('refuses any non-approved target %#', (target) => {
    expect(canWriteCatalogDrafts(target)).toBe(false)
  })
})
