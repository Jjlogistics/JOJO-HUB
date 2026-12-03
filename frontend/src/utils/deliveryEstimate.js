export const STANDARD_DELIVERY_ESTIMATES = Object.freeze({
  USA: '7–10 business days',
  OUTSIDE_USA: '10–15 business days',
})

export function getStandardDeliveryEstimate(countryNameOrCode) {
  const value = typeof countryNameOrCode === 'string' ? countryNameOrCode.trim().toUpperCase() : ''
  const isUSA = value === 'US' || value === 'USA' || value === 'UNITED STATES' || value === 'UNITED STATES OF AMERICA'
  return isUSA ? STANDARD_DELIVERY_ESTIMATES.USA : STANDARD_DELIVERY_ESTIMATES.OUTSIDE_USA
}

export function getStandardDeliveryEstimateKey(countryNameOrCode) {
  const value = typeof countryNameOrCode === 'string' ? countryNameOrCode.trim().toUpperCase() : ''
  const isUSA = value === 'US' || value === 'USA' || value === 'UNITED STATES' || value === 'UNITED STATES OF AMERICA'
  return isUSA ? 'usa' : 'outsideUsa'
}
