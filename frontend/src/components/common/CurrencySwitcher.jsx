import { useContext } from 'react'
import { CurrencyContext } from '../../context/currencyContext'
import { DISPLAY_CURRENCIES, CURRENCY_OPTION_LABELS } from '../../utils/currency'
import { useTranslation } from 'react-i18next'

export default function CurrencySwitcher({ className = '' }) {
  const { currency, setCurrency } = useContext(CurrencyContext)
  const { t } = useTranslation()

  return (
    <label className={`currency-switcher ${className}`.trim()}>
      <span className="sr-only">{t('currency.choose')}</span>
      <select
        className="select currency-switcher-select"
        aria-label={t('currency.choose')}
        value={currency}
        onChange={(event) => setCurrency(event.target.value)}
      >
        {DISPLAY_CURRENCIES.map((code) => (
          <option key={code} value={code}>
            {CURRENCY_OPTION_LABELS[code]}
          </option>
        ))}
      </select>
    </label>
  )
}
