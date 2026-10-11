import { useCurrency } from '../../hooks/useCurrency'

// Explains, in one place, why prices are shown in their
// original currency: a converted amount is displayed only
// when a verified exchange rate exists for the pair.
export default function CurrencyNotice({ sourceCurrency }) {
  const { currency, rateStatus, canConvert } = useCurrency()

  if (!sourceCurrency || sourceCurrency === currency) return null

  if (canConvert(sourceCurrency)) {
    if (rateStatus === 'stale') {
      return (
        <p className="currency-notice" role="status">
          Prices in {currency} use exchange rates that may be
          out of date.
        </p>
      )
    }
    return null
  }

  return (
    <p className="currency-notice" role="status">
      Prices are shown in {sourceCurrency} because verified
      exchange rates to {currency} are not yet available.
    </p>
  )
}
