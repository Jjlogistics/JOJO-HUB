import { describe, expect, it } from 'vitest'
import {
  getStandardDeliveryEstimate,
  getStandardDeliveryEstimateKey,
  STANDARD_DELIVERY_ESTIMATES,
} from './deliveryEstimate'

describe('deliveryEstimate', () => {
  it('returns USA standard ETA for US destinations (7–10 business days)', () => {
    expect(getStandardDeliveryEstimate('US')).toBe(STANDARD_DELIVERY_ESTIMATES.USA)
    expect(getStandardDeliveryEstimate('USA')).toBe('7–10 business days')
    expect(getStandardDeliveryEstimate('United States')).toBe('7–10 business days')
    expect(getStandardDeliveryEstimateKey('US')).toBe('usa')
  })

  it('returns outside-USA standard ETA for non-US destinations (10–15 business days)', () => {
    expect(getStandardDeliveryEstimate('CA')).toBe(STANDARD_DELIVERY_ESTIMATES.OUTSIDE_USA)
    expect(getStandardDeliveryEstimate('Canada')).toBe('10–15 business days')
    expect(getStandardDeliveryEstimate('NG')).toBe('10–15 business days')
    expect(getStandardDeliveryEstimateKey('Nigeria')).toBe('outsideUsa')
  })
})
