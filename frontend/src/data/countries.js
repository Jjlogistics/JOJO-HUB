import { getCountries, getCountryCallingCode } from 'libphonenumber-js'

const configuredCountries = [
  { code: 'US', name: 'United States', callingCode: '+1', commonNames: ['USA', 'United States of America'] },
  { code: 'CA', name: 'Canada', callingCode: '+1', commonNames: [] },
  { code: 'GB', name: 'United Kingdom', callingCode: '+44', commonNames: ['UK', 'Great Britain'] },
  { code: 'IE', name: 'Ireland', callingCode: '+353', commonNames: [] },
  { code: 'NG', name: 'Nigeria', callingCode: '+234', commonNames: [] },
  { code: 'GH', name: 'Ghana', callingCode: '+233', commonNames: [] },
  { code: 'KE', name: 'Kenya', callingCode: '+254', commonNames: [] },
  { code: 'ZA', name: 'South Africa', callingCode: '+27', commonNames: [] },
  { code: 'EG', name: 'Egypt', callingCode: '+20', commonNames: [] },
  { code: 'MA', name: 'Morocco', callingCode: '+212', commonNames: [] },
  { code: 'DZ', name: 'Algeria', callingCode: '+213', commonNames: [] },
  { code: 'TN', name: 'Tunisia', callingCode: '+216', commonNames: [] },
  { code: 'LY', name: 'Libya', callingCode: '+218', commonNames: [] },
  { code: 'SD', name: 'Sudan', callingCode: '+249', commonNames: [] },
  { code: 'ET', name: 'Ethiopia', callingCode: '+251', commonNames: [] },
  { code: 'UG', name: 'Uganda', callingCode: '+256', commonNames: [] },
  { code: 'TZ', name: 'Tanzania', callingCode: '+255', commonNames: [] },
  { code: 'RW', name: 'Rwanda', callingCode: '+250', commonNames: [] },
  { code: 'CI', name: 'Côte d\'Ivoire', callingCode: '+225', commonNames: ['Ivory Coast'] },
  { code: 'SN', name: 'Senegal', callingCode: '+221', commonNames: [] },
  { code: 'CM', name: 'Cameroon', callingCode: '+237', commonNames: [] },
  { code: 'ZM', name: 'Zambia', callingCode: '+264', commonNames: [] },
  { code: 'ZW', name: 'Zimbabwe', callingCode: '+263', commonNames: [] },
  { code: 'BW', name: 'Botswana', callingCode: '+267', commonNames: [] },
  { code: 'NA', name: 'Namibia', callingCode: '+264', commonNames: [] },
  { code: 'MZ', name: 'Mozambique', callingCode: '+258', commonNames: [] },
  { code: 'AO', name: 'Angola', callingCode: '+244', commonNames: [] },
  { code: 'CD', name: 'DR Congo', callingCode: '+243', commonNames: ['Democratic Republic of the Congo'] },
  { code: 'MU', name: 'Mauritius', callingCode: '+230', commonNames: [] },
  { code: 'DE', name: 'Germany', callingCode: '+49', commonNames: [] },
  { code: 'FR', name: 'France', callingCode: '+33', commonNames: [] },
  { code: 'IT', name: 'Italy', callingCode: '+39', commonNames: [] },
  { code: 'ES', name: 'Spain', callingCode: '+34', commonNames: [] },
  { code: 'PT', name: 'Portugal', callingCode: '+351', commonNames: [] },
  { code: 'NL', name: 'Netherlands', callingCode: '+31', commonNames: [] },
  { code: 'BE', name: 'Belgium', callingCode: '+32', commonNames: [] },
  { code: 'CH', name: 'Switzerland', callingCode: '+41', commonNames: [] },
  { code: 'AT', name: 'Austria', callingCode: '+43', commonNames: [] },
  { code: 'SE', name: 'Sweden', callingCode: '+46', commonNames: [] },
  { code: 'NO', name: 'Norway', callingCode: '+47', commonNames: [] },
  { code: 'DK', name: 'Denmark', callingCode: '+45', commonNames: [] },
  { code: 'FI', name: 'Finland', callingCode: '+358', commonNames: [] },
  { code: 'PL', name: 'Poland', callingCode: '+48', commonNames: [] },
  { code: 'CZ', name: 'Czechia', callingCode: '+420', commonNames: ['Czech Republic'] },
  { code: 'GR', name: 'Greece', callingCode: '+30', commonNames: [] },
  { code: 'HU', name: 'Hungary', callingCode: '+36', commonNames: [] },
  { code: 'RO', name: 'Romania', callingCode: '+40', commonNames: [] },
  { code: 'BG', name: 'Bulgaria', callingCode: '+359', commonNames: [] },
  { code: 'HR', name: 'Croatia', callingCode: '+385', commonNames: [] },
  { code: 'SK', name: 'Slovakia', callingCode: '+421', commonNames: [] },
  { code: 'SI', name: 'Slovenia', callingCode: '+386', commonNames: [] },
  { code: 'EE', name: 'Estonia', callingCode: '+372', commonNames: [] },
  { code: 'LV', name: 'Latvia', callingCode: '+371', commonNames: [] },
  { code: 'LT', name: 'Lithuania', callingCode: '+370', commonNames: [] },
  { code: 'LU', name: 'Luxembourg', callingCode: '+352', commonNames: [] },
  { code: 'MT', name: 'Malta', callingCode: '+356', commonNames: [] },
  { code: 'CY', name: 'Cyprus', callingCode: '+357', commonNames: [] },
  { code: 'IS', name: 'Iceland', callingCode: '+354', commonNames: [] },
  { code: 'UA', name: 'Ukraine', callingCode: '+380', commonNames: [] },
  { code: 'BY', name: 'Belarus', callingCode: '+375', commonNames: [] },
  { code: 'MD', name: 'Moldova', callingCode: '+373', commonNames: [] },
  { code: 'AL', name: 'Albania', callingCode: '+355', commonNames: [] },
  { code: 'BA', name: 'Bosnia and Herzegovina', callingCode: '+387', commonNames: [] },
  { code: 'ME', name: 'Montenegro', callingCode: '+382', commonNames: [] },
  { code: 'MK', name: 'North Macedonia', callingCode: '+389', commonNames: ['Macedonia'] },
  { code: 'RS', name: 'Serbia', callingCode: '+381', commonNames: [] },
  { code: 'XK', name: 'Kosovo', callingCode: '+383', commonNames: [] },
  { code: 'GE', name: 'Georgia', callingCode: '+995', commonNames: [] },
  { code: 'AM', name: 'Armenia', callingCode: '+375', commonNames: [] },
  { code: 'AZ', name: 'Azerbaijan', callingCode: '+994', commonNames: [] },
  { code: 'TR', name: 'Turkey', callingCode: '+90', commonNames: ['Türkiye'] },
  { code: 'RU', name: 'Russia', callingCode: '+7', commonNames: [] },
  { code: 'KZ', name: 'Kazakhstan', callingCode: '+7', commonNames: [] },
  { code: 'UZ', name: 'Uzbekistan', callingCode: '+998', commonNames: [] },
  { code: 'IL', name: 'Israel', callingCode: '+971', commonNames: [] },
  { code: 'AE', name: 'United Arab Emirates', callingCode: '+971', commonNames: ['UAE'] },
  { code: 'SA', name: 'Saudi Arabia', callingCode: '+966', commonNames: [] },
  { code: 'QA', name: 'Qatar', callingCode: '+974', commonNames: [] },
  { code: 'KW', name: 'Kuwait', callingCode: '+965', commonNames: [] },
  { code: 'BH', name: 'Bahrain', callingCode: '+973', commonNames: [] },
  { code: 'OM', name: 'Oman', callingCode: '+968', commonNames: [] },
  { code: 'JO', name: 'Jordan', callingCode: '+962', commonNames: [] },
  { code: 'LB', name: 'Lebanon', callingCode: '+961', commonNames: [] },
  { code: 'IQ', name: 'Iraq', callingCode: '+964', commonNames: [] },
  { code: 'IR', name: 'Iran', callingCode: '+98', commonNames: [] },
  { code: 'IN', name: 'India', callingCode: '+91', commonNames: [] },
  { code: 'PK', name: 'Pakistan', callingCode: '+92', commonNames: [] },
  { code: 'BD', name: 'Bangladesh', callingCode: '+880', commonNames: [] },
  { code: 'LK', name: 'Sri Lanka', callingCode: '+94', commonNames: [] },
  { code: 'NP', name: 'Nepal', callingCode: '+977', commonNames: [] },
  { code: 'BT', name: 'Bhutan', callingCode: '+975', commonNames: [] },
  { code: 'MV', name: 'Maldives', callingCode: '+960', commonNames: [] },
  { code: 'CN', name: 'China', callingCode: '+86', commonNames: [] },
  { code: 'JP', name: 'Japan', callingCode: '+81', commonNames: [] },
  { code: 'KR', name: 'South Korea', callingCode: '+82', commonNames: ['Korea, Republic of'] },
  { code: 'KP', name: 'North Korea', callingCode: '+850', commonNames: [] },
  { code: 'TW', name: 'Taiwan', callingCode: '+886', commonNames: [] },
  { code: 'HK', name: 'Hong Kong', callingCode: '+852', commonNames: [] },
  { code: 'MO', name: 'Macau', callingCode: '+853', commonNames: [] },
  { code: 'MN', name: 'Mongolia', callingCode: '+976', commonNames: [] },
  { code: 'SG', name: 'Singapore', callingCode: '+65', commonNames: [] },
  { code: 'MY', name: 'Malaysia', callingCode: '+60', commonNames: [] },
  { code: 'ID', name: 'Indonesia', callingCode: '+62', commonNames: [] },
  { code: 'TH', name: 'Thailand', callingCode: '+66', commonNames: [] },
  { code: 'VN', name: 'Vietnam', callingCode: '+84', commonNames: [] },
  { code: 'PH', name: 'Philippines', callingCode: '+63', commonNames: [] },
  { code: 'MM', name: 'Myanmar', callingCode: '+95', commonNames: ['Burma'] },
  { code: 'LA', name: 'Laos', callingCode: '+856', commonNames: [] },
  { code: 'KH', name: 'Cambodia', callingCode: '+855', commonNames: [] },
  { code: 'BN', name: 'Brunei', callingCode: '+673', commonNames: [] },
  { code: 'TL', name: 'Timor-Leste', callingCode: '+670', commonNames: ['East Timor'] },
  { code: 'AU', name: 'Australia', callingCode: '+61', commonNames: [] },
  { code: 'NZ', name: 'New Zealand', callingCode: '+64', commonNames: [] },
  { code: 'FJ', name: 'Fiji', callingCode: '+679', commonNames: [] },
  { code: 'PG', name: 'Papua New Guinea', callingCode: '+675', commonNames: [] },
  { code: 'SB', name: 'Solomon Islands', callingCode: '+677', commonNames: [] },
  { code: 'VU', name: 'Vanuatu', callingCode: '+678', commonNames: [] },
  { code: 'WS', name: 'Samoa', callingCode: '+685', commonNames: [] },
  { code: 'TO', name: 'Tonga', callingCode: '+676', commonNames: [] },
  { code: 'KI', name: 'Kiribati', callingCode: '+686', commonNames: [] },
  { code: 'MX', name: 'Mexico', callingCode: '+52', commonNames: [] },
  { code: 'GT', name: 'Guatemala', callingCode: '+502', commonNames: [] },
  { code: 'BZ', name: 'Belize', callingCode: '+501', commonNames: [] },
  { code: 'SV', name: 'El Salvador', callingCode: '+503', commonNames: [] },
  { code: 'HN', name: 'Honduras', callingCode: '+504', commonNames: [] },
  { code: 'NI', name: 'Nicaragua', callingCode: '+505', commonNames: [] },
  { code: 'CR', name: 'Costa Rica', callingCode: '+506', commonNames: [] },
  { code: 'PA', name: 'Panama', callingCode: '+507', commonNames: [] },
  { code: 'CU', name: 'Cuba', callingCode: '+53', commonNames: [] },
  { code: 'JM', name: 'Jamaica', callingCode: '+1', commonNames: [] },
  { code: 'HT', name: 'Haiti', callingCode: '+509', commonNames: [] },
  { code: 'DO', name: 'Dominican Republic', callingCode: '+1', commonNames: [] },
  { code: 'BS', name: 'Bahamas', callingCode: '+1', commonNames: [] },
  { code: 'BB', name: 'Barbados', callingCode: '+1', commonNames: [] },
  { code: 'TT', name: 'Trinidad and Tobago', callingCode: '+1', commonNames: [] },
  { code: 'AG', name: 'Antigua and Barbuda', callingCode: '+1', commonNames: [] },
  { code: 'DM', name: 'Dominica', callingCode: '+1', commonNames: [] },
  { code: 'GD', name: 'Grenada', callingCode: '+1', commonNames: [] },
  { code: 'KN', name: 'Saint Kitts and Nevis', callingCode: '+1', commonNames: [] },
  { code: 'LC', name: 'Saint Lucia', callingCode: '+1', commonNames: [] },
  { code: 'VC', name: 'Saint Vincent and the Grenadines', callingCode: '+1', commonNames: [] },
  { code: 'PR', name: 'Puerto Rico', callingCode: '+1', commonNames: [] },
  { code: 'KY', name: 'Cayman Islands', callingCode: '+1', commonNames: [] },
  { code: 'BM', name: 'Bermuda', callingCode: '+1', commonNames: [] },
  { code: 'AW', name: 'Aruba', callingCode: '+297', commonNames: [] },
  { code: 'CW', name: 'Curaçao', callingCode: '+599', commonNames: [] },
  { code: 'SR', name: 'Suriname', callingCode: '+597', commonNames: [] },
  { code: 'GY', name: 'Guyana', callingCode: '+592', commonNames: [] },
  { code: 'BR', name: 'Brazil', callingCode: '+55', commonNames: [] },
  { code: 'AR', name: 'Argentina', callingCode: '+54', commonNames: [] },
  { code: 'CL', name: 'Chile', callingCode: '+56', commonNames: [] },
  { code: 'PE', name: 'Peru', callingCode: '+51', commonNames: [] },
  { code: 'BO', name: 'Bolivia', callingCode: '+591', commonNames: [] },
  { code: 'PY', name: 'Paraguay', callingCode: '+595', commonNames: [] },
  { code: 'UY', name: 'Uruguay', callingCode: '+598', commonNames: [] },
  { code: 'EC', name: 'Ecuador', callingCode: '+593', commonNames: [] },
  { code: 'CO', name: 'Colombia', callingCode: '+57', commonNames: [] },
  { code: 'VE', name: 'Venezuela', callingCode: '+58', commonNames: [] },
  { code: 'FK', name: 'Falkland Islands', callingCode: '+500', commonNames: [] },
  { code: 'GF', name: 'French Guiana', callingCode: '+594', commonNames: [] },
  { code: 'AD', name: 'Andorra', callingCode: '+376', commonNames: [] },
  { code: 'MC', name: 'Monaco', callingCode: '+377', commonNames: [] },
  { code: 'SM', name: 'San Marino', callingCode: '+378', commonNames: [] },
  { code: 'VA', name: 'Vatican City', callingCode: '+379', commonNames: [] },
  { code: 'LI', name: 'Liechtenstein', callingCode: '+423', commonNames: [] },
]

const countriesByCode = new Map(configuredCountries.map((country) => [country.code, country]))
const englishCountryNames = new Intl.DisplayNames(['en'], { type: 'region' })

getCountries().forEach((code) => {
  if (countriesByCode.has(code)) return

  countriesByCode.set(code, {
    code,
    name: englishCountryNames.of(code) || code,
    callingCode: `+${getCountryCallingCode(code)}`,
    commonNames: [],
  })
})

export const countries = [...countriesByCode.values()]

export function getCountryByCode(code) {
  return countries.find((country) => country.code === code) || null
}

export function getCountryFieldLabels(countryCode) {
  if (countryCode === 'US') {
    return { stateLabel: 'State', postalLabel: 'ZIP Code' }
  }
  if (countryCode === 'CA') {
    return { stateLabel: 'Province', postalLabel: 'Postal Code' }
  }
  if (countryCode === 'GB') {
    return { stateLabel: 'Region / County', postalLabel: 'Postcode' }
  }
  if (countryCode === 'IE') {
    return { stateLabel: 'County', postalLabel: 'Eircode' }
  }
  return { stateLabel: 'State / Region / Province', postalLabel: 'Postal / ZIP Code' }
}

export function isDestinationInList(country, destinations) {
  if (!country) return false
  return destinations.some(
    (destination) =>
      destination === country.name ||
      destination === country.code ||
      (country.commonNames && country.commonNames.includes(destination)),
  )
}