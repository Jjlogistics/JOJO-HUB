const POSTAL_CODE_PATTERNS = {
  US: /^\d{5}(-\d{4})?$/,
  CA: /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/,
  GB: /^[A-Za-z]{1,2}\d[A-Za-z\d]?\s*\d[A-Za-z]{2}$/i,
  IE: /^[A-Za-z][A-Za-z0-9]{2} [A-Za-z0-9]{4}$/i,
  DE: /^\d{5}$/,
  FR: /^\d{5}$/,
  IT: /^\d{5}$/,
  ES: /^\d{5}$/,
  NL: /^\d{4}\s?[A-Za-z]{2}$/i,
  BE: /^\d{4}$/,
  CH: /^\d{4}$/,
  AT: /^\d{4}$/,
  PL: /^\d{2}-\d{3}$/,
  CZ: /^\d{3}\s?\d{2}$/,
  SK: /^\d{3}\s?\d{2}$/,
  SE: /^\d{3}\s?\d{2}$/,
  NO: /^\d{4}$/,
  DK: /^\d{4}$/,
  FI: /^\d{5}$/,
  AU: /^\d{4}$/,
  NZ: /^\d{4}$/,
  SG: /^\d{6}$/,
  JP: /^\d{3}-\d{4}$/,
  CN: /^\d{6}$/,
  IN: /^\d{6}$/,
  BR: /^\d{5}-\d{3}$/,
  MX: /^\d{5}$/,
  AR: /^[A-Za-z]?\d{4}[A-Za-z]{3}?$/,
  ZA: /^\d{4}$/,
  NG: /^\d{6}$/,
  GH: /^[A-Za-z]{2}-\d{3}-\d{2}$/,
  KE: /^\d{5}$/,
}

const COUNTRIES_WITHOUT_POSTAL_CODE = new Set([
  'AO', 'AG', 'AW', 'BS', 'BZ', 'BJ', 'BW', 'BF', 'BI', 'KH', 'CM', 'CF', 'TD', 'KM', 'CG', 'CD', 'CI', 'DJ', 'DM', 'GQ', 'ER', 'FJ', 'GF', 'GM', 'GN', 'GW', 'HT', 'IE', 'JM', 'KI', 'LA', 'LS', 'LR', 'LY', 'MG', 'MW', 'MV', 'ML', 'MR', 'MU', 'NR', 'NU', 'PF', 'QA', 'RW', 'KN', 'LC', 'VC', 'ST', 'SC', 'SL', 'SB', 'SO', 'SR', 'SS', 'TL', 'TG', 'TK', 'TO', 'TV', 'UG', 'VU', 'YE',
])

export function getPostalCodePattern(countryCode) {
  return POSTAL_CODE_PATTERNS[countryCode] || null
}

export function isPostalCodeRequired(countryCode) {
  return !COUNTRIES_WITHOUT_POSTAL_CODE.has(countryCode)
}

export function validatePostalCode(postalCode, countryCode) {
  const pattern = getPostalCodePattern(countryCode)
  if (!pattern) {
    return null
  }

  const normalized = String(postalCode).trim().toUpperCase()
  if (!normalized) {
    return null
  }

  if (!pattern.test(normalized)) {
    return `Enter a valid ${getPostalCodeLabel(countryCode)}.`
  }

  return null
}

function getPostalCodeLabel(countryCode) {
  const labels = {
    US: 'ZIP Code',
    CA: 'Postal Code',
    GB: 'Postcode',
    IE: 'Eircode',
    DE: 'Postal Code',
    FR: 'Postal Code',
    IT: 'Postal Code',
    ES: 'Postal Code',
    NL: 'Postal Code',
    BE: 'Postal Code',
    CH: 'Postal Code',
    AT: 'Postal Code',
    PL: 'Postal Code',
    CZ: 'Postal Code',
    SK: 'Postal Code',
    SE: 'Postal Code',
    NO: 'Postal Code',
    DK: 'Postal Code',
    FI: 'Postal Code',
    AU: 'Postal Code',
    NZ: 'Postal Code',
    SG: 'Postal Code',
    JP: 'Postal Code',
    CN: 'Postal Code',
    IN: 'PIN Code',
    BR: 'CEP',
    MX: 'Postal Code',
    AR: 'Postal Code',
    ZA: 'Postal Code',
    NG: 'Postal Code',
    GH: 'Postal Code',
    KE: 'Postal Code',
  }
  return labels[countryCode] || 'Postal Code'
}