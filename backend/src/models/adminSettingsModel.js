// Structured Business Settings model for JOJO HUB.
//
// The settings document is a single configuration record (`adminSettings/global`)
// organised into six categories plus a set of immutable development safeguards.
// This module owns:
//   - the canonical safe defaults,
//   - category/field metadata used by the admin dashboard,
//   - validation of incoming changes (every change is validated before it can
//     become active),
//   - redaction of sensitive values for audit history,
//   - the immutable development safety restrictions that administrators can
//     never override through the settings dashboard.
//
// Design rules:
//   - No automatic currency conversion is introduced here. Exchange rates are
//     owned by the currency/exchange-rate services and are never invented.
//   - Historical order/transaction amounts are never rewritten by settings.
//   - Existing business rules (shipping, delivery estimates, special delivery,
//     bank-transfer country restriction) are preserved as validated defaults.

export const SETTINGS_COLLECTION = 'adminSettings'
export const SETTINGS_DOC_ID = 'global'
export const HISTORY_COLLECTION = 'adminSettingsHistory'

// Supported currencies. USD remains the default display currency and NGN is
// the authoritative base currency for stored amounts.
export const SUPPORTED_CURRENCIES = Object.freeze(['USD', 'EUR', 'NGN'])
export const DEFAULT_CURRENCY = 'USD'
export const BASE_CURRENCY = 'NGN'

// Supported payment methods (availability configuration only — this never
// activates live payment processing).
export const PAYMENT_METHODS = Object.freeze([
  'card',
  'usdt',
  'btc',
  'eth',
  'bank_transfer',
])

// Categories drive both the API shape and the admin dashboard sections.
export const SETTINGS_CATEGORIES = Object.freeze([
  'general',
  'currency',
  'shipping',
  'payments',
  'policies',
  'platform',
])

// Immutable development safety restrictions.
//
// These are NOT administrator-editable. They remain independent of business
// settings and cannot be overridden through the dashboard. They are asserted
// on every read and write so a tampered document can never activate them.
export const IMMUTABLE_SAFEGUARDS = Object.freeze({
  livePaymentProcessing: false,
  moneyMovement: false,
  realSupplierPurchasing: false,
  automaticSupplierOrdering: false,
  realShipmentBookings: false,
  uploadsEnabled: false,
  orderSubmissionEnabled: false,
})

// Fields whose values must be redacted in audit history.
const SENSITIVE_FIELDS = new Set([
  'livePaymentProcessing',
  'moneyMovement',
  'realSupplierPurchasing',
  'automaticSupplierOrdering',
  'realShipmentBookings',
  'uploadsEnabled',
])

// The canonical safe defaults. Every value here matches an existing business
// rule so enabling the structured settings never silently changes behaviour.
export function defaultSettings() {
  return {
    general: {
      siteName: 'JOJO HUB',
      lowStockThreshold: 10,
      emailNotificationsEnabled: true,
      maintenanceMode: false,
    },
    currency: {
      baseCurrency: BASE_CURRENCY,
      displayCurrency: DEFAULT_CURRENCY,
      enabledCurrencies: [...SUPPORTED_CURRENCIES],
    },
    shipping: {
      standardShippingCharge: 5000,
      internationalShippingAdjustment: 0,
      supportedDeliveryCountries: ['USA', 'Canada', 'Nigeria'],
      standardDeliveryEstimateUsa: '7-10 business days',
      standardDeliveryEstimateInternational: '10-15 business days',
      specialDeliveryEnabled: true,
      specialDeliveryCharge: 5000,
      // Flowers, pizza/drink and dinner boxes: USA and Canada only.
      // Cakes: USA and Canada only, 2-4 days.
      specialDeliveryCountries: ['USA', 'Canada'],
      categoryDeliveryRestrictions: {
        flowers: ['USA', 'Canada'],
        'pizza-drink': ['USA', 'Canada'],
        'dinner-box': ['USA', 'Canada'],
        cake: ['USA', 'Canada'],
      },
      cakeDeliveryEstimate: '2-4 days',
    },
    payments: {
      // Availability only. Does not activate processing.
      enabledMethods: [...PAYMENT_METHODS],
      // Bank transfer is available only to Nigeria-registered customers.
      bankTransferNigeriaOnly: true,
    },
    policies: {
      unpaidOrderExpiryHours: 48,
      cancellationAllowed: true,
      refundEligible: true,
      deliveryPolicy: 'Delivery timeframes are estimates, not guarantees.',
      customerReviewEligible: true,
      reviewEditingAllowed: false,
    },
    platform: {
      storefrontEnabled: true,
      // orderSubmissionEnabled is an immutable development safeguard and is
      // always forced to false; it is never accepted from admin input.
      orderSubmissionEnabled: false,
    },
    // Immutable development safeguards (never editable).
    safeguards: { ...IMMUTABLE_SAFEGUARDS },
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isNonNegativeNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isNonNegativeInteger(value) {
  return Number.isInteger(value) && value >= 0
}

function isBoolean(value) {
  return typeof value === 'boolean'
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

// Validates a single category patch. Returns { value, errors }.
function validateGeneral(patch, base) {
  const errors = []
  const value = { ...base }
  if (patch.siteName !== undefined) {
    if (!isNonEmptyString(patch.siteName) || patch.siteName.length > 120) {
      errors.push('general.siteName must be a non-empty string of at most 120 characters')
    } else value.siteName = patch.siteName.trim()
  }
  if (patch.lowStockThreshold !== undefined) {
    if (!isNonNegativeInteger(patch.lowStockThreshold)) {
      errors.push('general.lowStockThreshold must be a non-negative integer')
    } else value.lowStockThreshold = patch.lowStockThreshold
  }
  if (patch.emailNotificationsEnabled !== undefined) {
    if (!isBoolean(patch.emailNotificationsEnabled)) {
      errors.push('general.emailNotificationsEnabled must be a boolean')
    } else value.emailNotificationsEnabled = patch.emailNotificationsEnabled
  }
  if (patch.maintenanceMode !== undefined) {
    if (!isBoolean(patch.maintenanceMode)) {
      errors.push('general.maintenanceMode must be a boolean')
    } else value.maintenanceMode = patch.maintenanceMode
  }
  return { value, errors }
}

function validateCurrency(patch, base) {
  const errors = []
  const value = { ...base, enabledCurrencies: [...base.enabledCurrencies] }

  if (patch.displayCurrency !== undefined) {
    if (!SUPPORTED_CURRENCIES.includes(patch.displayCurrency)) {
      errors.push(`currency.displayCurrency must be one of ${SUPPORTED_CURRENCIES.join(', ')}`)
    } else value.displayCurrency = patch.displayCurrency
  }

  if (patch.enabledCurrencies !== undefined) {
    if (!Array.isArray(patch.enabledCurrencies) || patch.enabledCurrencies.length === 0) {
      errors.push('currency.enabledCurrencies must be a non-empty array')
    } else {
      const invalid = patch.enabledCurrencies.filter((c) => !SUPPORTED_CURRENCIES.includes(c))
      if (invalid.length) {
        errors.push(`currency.enabledCurrencies contains unsupported codes: ${invalid.join(', ')}`)
      }
      if (new Set(patch.enabledCurrencies).size !== patch.enabledCurrencies.length) {
        errors.push('currency.enabledCurrencies must not contain duplicates')
      }
      // USD must remain available so the default currency is always safe.
      if (!patch.enabledCurrencies.includes('USD')) {
        errors.push('currency.enabledCurrencies must always include USD')
      }
      value.enabledCurrencies = [...patch.enabledCurrencies]
    }
  }

  // The display currency must be one of the enabled currencies.
  if (!value.enabledCurrencies.includes(value.displayCurrency)) {
    errors.push('currency.displayCurrency must be one of the enabled currencies')
  }

  // baseCurrency is authoritative and must remain NGN.
  if (patch.baseCurrency !== undefined && patch.baseCurrency !== BASE_CURRENCY) {
    errors.push(`currency.baseCurrency must remain ${BASE_CURRENCY}`)
  }
  value.baseCurrency = BASE_CURRENCY

  return { value, errors }
}

function validateCountryList(field, list, errors) {
  if (!Array.isArray(list) || list.length === 0) {
    errors.push(`${field} must be a non-empty array of country codes`)
    return false
  }
  if (list.some((c) => typeof c !== 'string' || c.trim() === '')) {
    errors.push(`${field} must contain only non-empty country code strings`)
    return false
  }
  return true
}

function validateShipping(patch, base) {
  const errors = []
  const value = {
    ...base,
    supportedDeliveryCountries: [...base.supportedDeliveryCountries],
    specialDeliveryCountries: [...base.specialDeliveryCountries],
    categoryDeliveryRestrictions: { ...base.categoryDeliveryRestrictions },
  }

  if (patch.standardShippingCharge !== undefined) {
    if (!isNonNegativeNumber(patch.standardShippingCharge)) {
      errors.push('shipping.standardShippingCharge must be a non-negative number')
    } else value.standardShippingCharge = patch.standardShippingCharge
  }
  if (patch.internationalShippingAdjustment !== undefined) {
    if (!isNonNegativeNumber(patch.internationalShippingAdjustment)) {
      errors.push('shipping.internationalShippingAdjustment must be a non-negative number')
    } else value.internationalShippingAdjustment = patch.internationalShippingAdjustment
  }
  if (patch.supportedDeliveryCountries !== undefined) {
    if (validateCountryList('shipping.supportedDeliveryCountries', patch.supportedDeliveryCountries, errors)) {
      value.supportedDeliveryCountries = [...patch.supportedDeliveryCountries]
    }
  }
  if (patch.standardDeliveryEstimateUsa !== undefined) {
    if (!isNonEmptyString(patch.standardDeliveryEstimateUsa) || patch.standardDeliveryEstimateUsa.length > 120) {
      errors.push('shipping.standardDeliveryEstimateUsa must be a non-empty string of at most 120 characters')
    } else value.standardDeliveryEstimateUsa = patch.standardDeliveryEstimateUsa.trim()
  }
  if (patch.standardDeliveryEstimateInternational !== undefined) {
    if (!isNonEmptyString(patch.standardDeliveryEstimateInternational) || patch.standardDeliveryEstimateInternational.length > 120) {
      errors.push('shipping.standardDeliveryEstimateInternational must be a non-empty string of at most 120 characters')
    } else value.standardDeliveryEstimateInternational = patch.standardDeliveryEstimateInternational.trim()
  }
  if (patch.specialDeliveryEnabled !== undefined) {
    if (!isBoolean(patch.specialDeliveryEnabled)) {
      errors.push('shipping.specialDeliveryEnabled must be a boolean')
    } else value.specialDeliveryEnabled = patch.specialDeliveryEnabled
  }
  if (patch.specialDeliveryCharge !== undefined) {
    if (!isNonNegativeNumber(patch.specialDeliveryCharge)) {
      errors.push('shipping.specialDeliveryCharge must be a non-negative number')
    } else value.specialDeliveryCharge = patch.specialDeliveryCharge
  }
  if (patch.specialDeliveryCountries !== undefined) {
    if (validateCountryList('shipping.specialDeliveryCountries', patch.specialDeliveryCountries, errors)) {
      value.specialDeliveryCountries = [...patch.specialDeliveryCountries]
    }
  }
  if (patch.cakeDeliveryEstimate !== undefined) {
    if (!isNonEmptyString(patch.cakeDeliveryEstimate) || patch.cakeDeliveryEstimate.length > 120) {
      errors.push('shipping.cakeDeliveryEstimate must be a non-empty string of at most 120 characters')
    } else value.cakeDeliveryEstimate = patch.cakeDeliveryEstimate.trim()
  }
  if (patch.categoryDeliveryRestrictions !== undefined) {
    if (!isPlainObject(patch.categoryDeliveryRestrictions)) {
      errors.push('shipping.categoryDeliveryRestrictions must be an object')
    } else {
      const restrictions = { ...base.categoryDeliveryRestrictions }
      for (const [category, countries] of Object.entries(patch.categoryDeliveryRestrictions)) {
        if (!validateCountryList(`shipping.categoryDeliveryRestrictions.${category}`, countries, errors)) continue
        restrictions[category] = [...countries]
      }
      value.categoryDeliveryRestrictions = restrictions
    }
  }

  return { value, errors }
}

function validatePayments(patch, base) {
  const errors = []
  const value = { ...base, enabledMethods: [...base.enabledMethods] }

  if (patch.enabledMethods !== undefined) {
    if (!Array.isArray(patch.enabledMethods) || patch.enabledMethods.length === 0) {
      errors.push('payments.enabledMethods must be a non-empty array')
    } else {
      const invalid = patch.enabledMethods.filter((m) => !PAYMENT_METHODS.includes(m))
      if (invalid.length) {
        errors.push(`payments.enabledMethods contains unsupported methods: ${invalid.join(', ')}`)
      }
      if (new Set(patch.enabledMethods).size !== patch.enabledMethods.length) {
        errors.push('payments.enabledMethods must not contain duplicates')
      }
      value.enabledMethods = [...patch.enabledMethods]
    }
  }
  if (patch.bankTransferNigeriaOnly !== undefined) {
    if (!isBoolean(patch.bankTransferNigeriaOnly)) {
      errors.push('payments.bankTransferNigeriaOnly must be a boolean')
    } else value.bankTransferNigeriaOnly = patch.bankTransferNigeriaOnly
  }

  return { value, errors }
}

function validatePolicies(patch, base) {
  const errors = []
  const value = { ...base }

  if (patch.unpaidOrderExpiryHours !== undefined) {
    if (!isNonNegativeNumber(patch.unpaidOrderExpiryHours) || patch.unpaidOrderExpiryHours <= 0 || patch.unpaidOrderExpiryHours > 720) {
      errors.push('policies.unpaidOrderExpiryHours must be a number greater than 0 and at most 720')
    } else value.unpaidOrderExpiryHours = patch.unpaidOrderExpiryHours
  }
  if (patch.cancellationAllowed !== undefined) {
    if (!isBoolean(patch.cancellationAllowed)) {
      errors.push('policies.cancellationAllowed must be a boolean')
    } else value.cancellationAllowed = patch.cancellationAllowed
  }
  if (patch.refundEligible !== undefined) {
    if (!isBoolean(patch.refundEligible)) {
      errors.push('policies.refundEligible must be a boolean')
    } else value.refundEligible = patch.refundEligible
  }
  if (patch.deliveryPolicy !== undefined) {
    if (!isNonEmptyString(patch.deliveryPolicy) || patch.deliveryPolicy.length > 500) {
      errors.push('policies.deliveryPolicy must be a non-empty string of at most 500 characters')
    } else value.deliveryPolicy = patch.deliveryPolicy.trim()
  }
  if (patch.customerReviewEligible !== undefined) {
    if (!isBoolean(patch.customerReviewEligible)) {
      errors.push('policies.customerReviewEligible must be a boolean')
    } else value.customerReviewEligible = patch.customerReviewEligible
  }
  if (patch.reviewEditingAllowed !== undefined) {
    if (!isBoolean(patch.reviewEditingAllowed)) {
      errors.push('policies.reviewEditingAllowed must be a boolean')
    } else value.reviewEditingAllowed = patch.reviewEditingAllowed
  }

  return { value, errors }
}

function validatePlatform(patch, base) {
  const errors = []
  const value = { ...base }

  if (patch.storefrontEnabled !== undefined) {
    if (!isBoolean(patch.storefrontEnabled)) {
      errors.push('platform.storefrontEnabled must be a boolean')
    } else value.storefrontEnabled = patch.storefrontEnabled
  }
  // orderSubmissionEnabled is an immutable safeguard and is never accepted
  // from platform input. It is always forced to false below.
  if (patch.maintenanceMode !== undefined) {
    errors.push('platform.maintenanceMode is managed under general settings')
  }

  return { value, errors }
}

const CATEGORY_VALIDATORS = {
  general: validateGeneral,
  currency: validateCurrency,
  shipping: validateShipping,
  payments: validatePayments,
  policies: validatePolicies,
  platform: validatePlatform,
}

// Validate a partial settings update against the current settings.
//
// Returns { valid, value, errors, changes } where `value` is the full merged
// settings document and `changes` is a flat list of { category, field,
// previousValue, newValue } entries for audit history.
export function validateSettingsUpdate(current, patch) {
  const base = current || defaultSettings()
  const errors = []
  const value = structuredCloneSafe(base)
  const changes = []

  if (!isPlainObject(patch)) {
    return { valid: false, errors: ['settings update must be an object'], value: base, changes }
  }

  // Reject attempts to set immutable safeguards directly.
  if (patch.safeguards !== undefined) {
    errors.push('safeguards are immutable and cannot be modified through settings')
  }

  for (const category of SETTINGS_CATEGORIES) {
    const categoryPatch = patch[category]
    if (categoryPatch === undefined) continue
    if (!isPlainObject(categoryPatch)) {
      errors.push(`${category} must be an object`)
      continue
    }
    const result = CATEGORY_VALIDATORS[category](categoryPatch, base[category])
    if (result.errors.length) errors.push(...result.errors)
    // Record per-field changes against the base values.
    for (const field of Object.keys(categoryPatch)) {
      if (field === 'baseCurrency') continue
      const previousValue = base[category]?.[field]
      const newValue = result.value[field]
      if (JSON.stringify(previousValue) !== JSON.stringify(newValue)) {
        changes.push({ category, field, previousValue, newValue })
      }
    }
    value[category] = result.value
  }

  // Immutable safeguards are always re-asserted regardless of input.
  value.safeguards = { ...IMMUTABLE_SAFEGUARDS }
  // orderSubmissionEnabled can never be enabled.
  value.platform.orderSubmissionEnabled = false

  if (errors.length) return { valid: false, errors, value: base, changes }
  return { valid: true, value, errors: [], changes }
}

// Redacts sensitive values for audit storage. Returns a deep-cloned,
// redacted copy suitable for append-only history.
export function redactSettingsValue(value) {
  const clone = structuredCloneSafe(value)
  redactInPlace(clone)
  return clone
}

function redactInPlace(node) {
  if (!isPlainObject(node)) return
  for (const key of Object.keys(node)) {
    if (SENSITIVE_FIELDS.has(key)) {
      node[key] = '[REDACTED]'
    } else if (isPlainObject(node[key])) {
      redactInPlace(node[key])
    }
  }
}

// Public projection returned by the API. The immutable safeguards are always
// forced to their safe values so a tampered document cannot leak/activate them.
export function toPublicSettings(settings) {
  const base = defaultSettings()
  const merged = mergeSettings(base, settings)
  merged.safeguards = { ...IMMUTABLE_SAFEGUARDS }
  merged.platform.orderSubmissionEnabled = false
  return merged
}

// Merges a (possibly partial/legacy) stored document onto the safe defaults so
// older documents without the new categories still resolve to safe values.
export function mergeSettings(base, stored) {
  const result = structuredCloneSafe(base)
  if (!isPlainObject(stored)) return result
  for (const category of SETTINGS_CATEGORIES) {
    if (isPlainObject(stored[category])) {
      result[category] = { ...result[category], ...stored[category] }
    }
  }
  // Preserve legacy top-level fields by mapping them into categories.
  if (stored.siteName !== undefined && result.general.siteName === base.general.siteName) {
    result.general.siteName = stored.siteName
  }
  if (stored.lowStockThreshold !== undefined) result.general.lowStockThreshold = stored.lowStockThreshold
  if (stored.emailNotificationsEnabled !== undefined) {
    result.general.emailNotificationsEnabled = stored.emailNotificationsEnabled
  }
  if (stored.maintenanceMode !== undefined) {
    result.general.maintenanceMode = stored.maintenanceMode
  }
  if (stored.baseCurrency !== undefined) result.currency.baseCurrency = BASE_CURRENCY
  if (stored.displayCurrency !== undefined && SUPPORTED_CURRENCIES.includes(stored.displayCurrency)) {
    result.currency.displayCurrency = stored.displayCurrency
  }
  return result
}

function structuredCloneSafe(value) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value)
    } catch {
      // Fall through to JSON clone.
    }
  }
  return JSON.parse(JSON.stringify(value))
}

// Metadata describing each editable field for the admin dashboard. The
// frontend renders controls from this description to stay in sync with the
// validated model.
export const FIELD_METADATA = Object.freeze({
  general: [
    { field: 'siteName', label: 'Site Name', type: 'text' },
    { field: 'lowStockThreshold', label: 'Low Stock Threshold', type: 'number' },
    { field: 'emailNotificationsEnabled', label: 'Email Notifications', type: 'boolean' },
    { field: 'maintenanceMode', label: 'Maintenance Mode', type: 'boolean', sensitive: true },
  ],
  currency: [
    { field: 'displayCurrency', label: 'Default Display Currency', type: 'select', options: SUPPORTED_CURRENCIES },
    { field: 'enabledCurrencies', label: 'Enabled Currencies', type: 'multiselect', options: SUPPORTED_CURRENCIES },
  ],
  shipping: [
    { field: 'standardShippingCharge', label: 'Standard Shipping Charge (NGN)', type: 'number' },
    { field: 'internationalShippingAdjustment', label: 'International Shipping Adjustment (NGN)', type: 'number' },
    { field: 'supportedDeliveryCountries', label: 'Supported Delivery Countries', type: 'country-list' },
    { field: 'standardDeliveryEstimateUsa', label: 'USA Standard Delivery Estimate', type: 'text' },
    { field: 'standardDeliveryEstimateInternational', label: 'International Standard Delivery Estimate', type: 'text' },
    { field: 'specialDeliveryEnabled', label: 'Special Delivery Enabled', type: 'boolean' },
    { field: 'specialDeliveryCharge', label: 'Special Delivery Charge (NGN per line)', type: 'number' },
    { field: 'specialDeliveryCountries', label: 'Special Delivery Countries', type: 'country-list' },
    { field: 'cakeDeliveryEstimate', label: 'Cake Delivery Estimate', type: 'text' },
  ],
  payments: [
    { field: 'enabledMethods', label: 'Enabled Payment Methods', type: 'multiselect', options: PAYMENT_METHODS },
    { field: 'bankTransferNigeriaOnly', label: 'Bank Transfer Nigeria-Only', type: 'boolean' },
  ],
  policies: [
    { field: 'unpaidOrderExpiryHours', label: 'Unpaid Order Expiry (hours)', type: 'number' },
    { field: 'cancellationAllowed', label: 'Cancellation Allowed', type: 'boolean' },
    { field: 'refundEligible', label: 'Refunds Eligible', type: 'boolean' },
    { field: 'deliveryPolicy', label: 'Delivery Policy', type: 'textarea' },
    { field: 'customerReviewEligible', label: 'Customer Reviews Eligible', type: 'boolean' },
    { field: 'reviewEditingAllowed', label: 'Review Editing Allowed', type: 'boolean' },
  ],
  platform: [
    { field: 'storefrontEnabled', label: 'Storefront Enabled', type: 'boolean', sensitive: true },
  ],
})