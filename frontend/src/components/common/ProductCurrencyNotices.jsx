import CurrencyNotice from './CurrencyNotice'
import { getCatalogPrice } from '../../data/catalogConfig'

// Renders one currency notice per distinct source
// currency used by the listed products, so a listing
// always explains the currency its prices are shown in.
export default function ProductCurrencyNotices({ products }) {
  const currencies = [
    ...new Set(
      (products || [])
        .map((product) => getCatalogPrice(product)?.currency)
        .filter(Boolean),
    ),
  ]

  return (
    <>
      {currencies.map((currency) => (
        <CurrencyNotice key={currency} sourceCurrency={currency} />
      ))}
    </>
  )
}
