import { describe, expect, it } from 'vitest'
import { mergeCatalogs } from './useCatalog'

const seedA = { id: 'a', slug: 'a', name: 'Seed A', source: 'static' }
const seedB = { id: 'b', slug: 'b', name: 'Seed B', source: 'static' }
const backendB = { id: 'b', slug: 'b', name: 'Backend B', source: 'backend' }
const backendC = { id: 'c', slug: 'c', name: 'Backend C', source: 'backend' }

describe('mergeCatalogs', () => {
  it('preserves static products and appends backend-only products', () => {
    const merged = mergeCatalogs([seedA, seedB], [backendC])
    expect(merged.map((p) => p.slug)).toEqual(['a', 'b', 'c'])
    expect(merged.find((p) => p.slug === 'b').source).toBe('static')
  })

  it('lets a backend product override a static product with the same slug without duplicating', () => {
    const merged = mergeCatalogs([seedA, seedB], [backendB])
    expect(merged.map((p) => p.slug)).toEqual(['a', 'b'])
    expect(merged.find((p) => p.slug === 'b').source).toBe('backend')
  })

  it('returns only static products when the backend list is empty', () => {
    const merged = mergeCatalogs([seedA, seedB], [])
    expect(merged).toEqual([seedA, seedB])
  })
})