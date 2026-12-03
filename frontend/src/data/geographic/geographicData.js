let regionsPromise
const cityLoaders = import.meta.glob('./cities/*.json', { import: 'default' })
const cityPromises = new Map()

function normalize(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase()
}

async function loadRegionsData() {
  regionsPromise ||= import('./regions.json')
  return regionsPromise
}

function loadCitiesData(countryCode) {
  const prefix = countryCode[0].toUpperCase()
  const loader = cityLoaders[`./cities/${prefix}.json`]
  if (!loader) return Promise.resolve([])
  if (!cityPromises.has(prefix)) cityPromises.set(prefix, loader())
  return cityPromises.get(prefix)
}

export async function getRegionsForCountry(countryCode) {
  if (!countryCode) return []
  const { default: records } = await loadRegionsData()
  const country = countryCode.toUpperCase()
  const seen = new Set()

  return records
    .filter(([recordCountry]) => recordCountry === country)
    .map(([, code, name, asciiName]) => ({ code, name, asciiName }))
    .filter((region) => {
      if (seen.has(region.code)) return false
      seen.add(region.code)
      return true
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

export async function getCitiesForCountryAndRegion(countryCode, stateRegion) {
  if (!countryCode || !stateRegion) return []

  const [regionOptions, cityRecords] = await Promise.all([
    getRegionsForCountry(countryCode),
    loadCitiesData(countryCode),
  ])
  const selectedRegion = normalize(stateRegion)
  const matchingRegions = regionOptions.filter((region) =>
    [region.name, region.asciiName, region.code]
      .some((name) => normalize(name) === selectedRegion),
  )

  if (matchingRegions.length === 0) return []

  const regionCodes = new Set(matchingRegions.map((region) => region.code))
  const seenCities = new Set()

  return cityRecords
    .filter(([recordCountry, admin1Code]) =>
      recordCountry === countryCode.toUpperCase() && regionCodes.has(admin1Code),
    )
    .map(([, , name, asciiName]) => ({ name, asciiName }))
    .filter((city) => {
      const key = normalize(city.name)
      if (!key || seenCities.has(key)) return false
      seenCities.add(key)
      return true
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}
