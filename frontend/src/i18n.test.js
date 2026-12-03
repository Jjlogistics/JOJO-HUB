import { describe, expect, it } from 'vitest'
import i18n from './i18n'

// Every key the English catalogue defines has to exist in every other
// locale. A missing French key silently falls back to the English string,
// which is how untranslated customer facing text reaches the storefront.
function flatten(object, prefix = '') {
  return Object.entries(object).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) return flatten(value, path)
    return [path]
  })
}

const resources = i18n.options.resources

describe('translation resources', () => {
  const locales = Object.keys(resources)

  it('ships at least English and French', () => {
    expect(locales).toEqual(expect.arrayContaining(['en', 'fr']))
  })

  it.each(locales.filter((locale) => locale !== 'en'))(
    'the %s locale defines every English key',
    (locale) => {
      const english = flatten(resources.en.translation)
      const translated = new Set(flatten(resources[locale].translation))
      const missing = english.filter((key) => !translated.has(key))

      expect(missing).toEqual([])
    },
  )

  it.each(locales)('the %s locale has no empty translation values', (locale) => {
    const empty = Object.entries(resources[locale].translation)
      .flatMap(([, values]) => Object.entries(values))
      .filter(([, value]) => typeof value === 'string' && value.trim() === '')
      .map(([key]) => key)

    expect(empty).toEqual([])
  })

  it('keeps the order confirmation states translated in every locale', () => {
    for (const locale of locales) {
      for (const key of [
        'order.paid',
        'order.refunded',
        'order.cancelled',
        'order.expired',
        'order.failed',
        'order.pending',
        'order.processing',
        'order.confirmed',
        'order.fulfillmentPending',
        'order.cancelledText',
        'order.expiredText',
        'order.paymentConfirmedText',
        'order.paymentProcessingText',
        'order.paymentFailedText',
        'order.paymentRefundedText',
        'order.paymentUnpaidText',
        'account.orderStatus',
        'account.orderNumber',
        'account.title',
        'order.orderDetails',
        'order.confirmationLoading',
        'order.noOrderFound',
        'order.signInToViewOrderConfirmation',
        'order.checking',
        'cart.priceUnavailable',
        'cart.itemTotal',
        'checkout.specialDeliveryUnavailable',
        'common.checking',
        'auth.goToHome',
      ]) {
        expect(i18n.getFixedT(locale)(key), `${locale}:${key}`).not.toBe(key)
      }
    }
  })
})
