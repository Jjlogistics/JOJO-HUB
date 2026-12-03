import { describe, expect, it } from 'vitest'
import { resolveCatalogMode, resolveCatalogModule } from './catalogMode'

describe('MongoDB catalog build selection', () => {
  it('uses the production Mongo API catalog in production builds', () => {
    expect(resolveCatalogMode('production', 'development')).toBe('production')
    expect(resolveCatalogModule('production', undefined))
      .toBe('./src/data/productionMongoCatalog.js')
  })

  it('uses the development catalog in Vite tests and the Mongo API in development', () => {
    expect(resolveCatalogModule('test', 'development', true))
      .toBe('./src/data/developmentCatalog.js')
    expect(resolveCatalogModule('development', 'development'))
      .toBe('./src/data/mongoCatalog.js')
  })

  it('preserves explicit sandbox and staging modes without selecting an external catalog provider', () => {
    expect(resolveCatalogMode('development', 'sandbox')).toBe('sandbox')
    expect(resolveCatalogModule('development', 'sandbox'))
      .toBe('./src/data/mongoCatalog.js')
    expect(resolveCatalogMode('development', 'staging')).toBe('staging')
    expect(resolveCatalogModule('development', 'staging'))
      .toBe('./src/data/mongoCatalog.js')
  })

  it('rejects the retired emulator catalog mode', () => {
    expect(() => resolveCatalogMode('development', 'emulator'))
      .toThrow(/MongoDB API/)
  })
})
