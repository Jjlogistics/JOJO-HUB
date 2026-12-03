import { getProductBySlug } from '../data/products'
import { getSpecialDeliveryOptionBySlug } from '../data/specialDelivery'
import { getCatalogPrice } from '../data/catalogConfig'
import { convertAmount, BASE_CURRENCY } from './currency'

export const SPECIAL_DELIVERY_FEE_KOBO = 500000

export function calculateShippingBreakdownPreview(
  cartItems,
  specialDeliveryLines,
  deliveryCountry,
  rateTable = { rates: {} },
) {
  if (typeof deliveryCountry !== 'string' || deliveryCountry.trim() === '') {
    return null
  }
  if (!cartItems || cartItems.length === 0) {
    return { originalShippingKobo: 0, freeShippingDiscountKobo: 0, shippingKobo: 0 }
  }

  const specialDeliveryMap = new Map()
  for (const line of specialDeliveryLines || []) {
    const option = line.option
    if (option?.countries) {
      if (!option.countries.includes(deliveryCountry)) {
        return null
      }
    }
    const productIdentifier = line.item?.productId || line.item?.productSlug
    if (productIdentifier) {
      specialDeliveryMap.set(productIdentifier, SPECIAL_DELIVERY_FEE_KOBO)
    }
  }

  const lineTotals = []
  const productIdentifiers = []

  for (const item of cartItems) {
    const product = getProductBySlug(item.productSlug)
    const price = getCatalogPrice(product, item.selectedVariants || {})
    if (!price || price.amount === null) {
      return null
    }
    const convertedAmount = convertAmount(price.amount, price.currency, BASE_CURRENCY, rateTable)
    if (convertedAmount === null) {
      return null
    }
    const unitPriceKobo = Math.round(convertedAmount * 100)
    const lineTotal = unitPriceKobo * item.quantity
    lineTotals.push(lineTotal)
    productIdentifiers.push(item.productId || item.productSlug)
  }

  if (lineTotals.length === 0) {
    return { originalShippingKobo: 0, freeShippingDiscountKobo: 0, shippingKobo: 0 }
  }

  let standardShippingKobo = 0
  const standardLineTotals = lineTotals
    .map((lineTotal, index) => ({ lineTotal, index }))
    .filter(({ index }) => !specialDeliveryMap.has(productIdentifiers[index]))

  if (standardLineTotals.length > 0) {
    standardShippingKobo = 500000
  }

  let specialDeliveryKobo = 0
  for (let i = 0; i < lineTotals.length; i++) {
    const productIdentifier = productIdentifiers[i]
    if (specialDeliveryMap.has(productIdentifier)) {
      specialDeliveryKobo += specialDeliveryMap.get(productIdentifier)
    }
  }

  const freeShippingDiscountKobo = 0
  return {
    originalShippingKobo: standardShippingKobo + specialDeliveryKobo,
    freeShippingDiscountKobo,
    shippingKobo: standardShippingKobo - freeShippingDiscountKobo + specialDeliveryKobo,
  }
}

export function calculateShippingKoboPreview(
  cartItems,
  specialDeliveryLines,
  deliveryCountry,
  rateTable = { rates: {} },
  freeShippingEligible = false,
) {
  const breakdown = calculateShippingBreakdownPreview(
    cartItems,
    specialDeliveryLines,
    deliveryCountry,
    rateTable,
    freeShippingEligible,
  )
  return breakdown?.shippingKobo ?? null
}

export function getSpecialDeliveryLinesFromCart(cartItems) {
  return cartItems
    .map((item) => {
      const product = getProductBySlug(item.productSlug)
      const option = product?.specialDeliveryType
        ? getSpecialDeliveryOptionBySlug(product.specialDeliveryType)
        : null
      return option ? { item, option } : null
    })
    .filter(Boolean)
}

export function formatShippingFee(kobo, currency = 'NGN') {
  if (kobo === null || kobo === undefined) return null
  const amount = kobo / 100
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}