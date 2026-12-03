import { describe, expect, it } from 'vitest'
import {
  getCitiesForCountryAndRegion,
  getRegionsForCountry,
} from './geographicData'

describe('GeoNames address suggestions', () => {
  it('returns subdivisions for the selected country only', async () => {
    const regions = await getRegionsForCountry('US')
    expect(regions).toContainEqual({
      code: 'TX',
      name: 'Texas',
      asciiName: 'Texas',
    })
    expect(regions).not.toContainEqual(expect.objectContaining({ name: 'Ontario' }))
  })

  it('returns city suggestions matching both country and subdivision', async () => {
    const texasCities = await getCitiesForCountryAndRegion('US', 'Texas')
    const canadianCities = await getCitiesForCountryAndRegion('CA', 'Texas')

    expect(texasCities).toContainEqual({ name: 'Houston', asciiName: 'Houston' })
    expect(texasCities).not.toContainEqual(expect.objectContaining({ name: 'Toronto' }))
    expect(canadianCities).toEqual([])
    expect(await getRegionsForCountry('AQ')).toEqual([])
  })
})
