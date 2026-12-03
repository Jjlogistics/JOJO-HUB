export class LandedCostProviderError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'LandedCostProviderError'
    this.code = code
  }
}

export function isLandedCostSupported(destinationCountryCode) {
  if (typeof destinationCountryCode !== 'string') return false
  const code = destinationCountryCode.trim().toUpperCase()
  return code.length >= 2
}

export async function getLandedCostQuotation() {
  throw new LandedCostProviderError(
    'not-available',
    'No verified landed-cost provider is configured for this environment.',
  )
}
