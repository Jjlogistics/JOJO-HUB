import { CreditCard, Landmark, Coins, ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

function isNigeria(countryCodeOrName) {
  const v = typeof countryCodeOrName === 'string' ? countryCodeOrName.trim().toUpperCase() : ''
  return v === 'NG' || v === 'NGA' || v === 'NIGERIA'
}

export default function PaymentMethods({ deliveryCountry, selectedMethod, onSelect }) {
  const { t } = useTranslation()
  const nigeria = isNigeria(deliveryCountry)
  const methods = [
    { id: 'card', label: t('checkout.paymentMethodCard', 'Debit/Credit card'), icon: CreditCard, available: false, reason: t('checkout.paymentMethodNotConfigured', 'Provider not configured') },
    { id: 'usdt', label: t('checkout.paymentMethodUsdt', 'USDT'), icon: Coins, available: false, reason: t('checkout.paymentMethodNotConfigured', 'Provider not configured') },
    { id: 'btc', label: t('checkout.paymentMethodBtc', 'Bitcoin (BTC)'), icon: Coins, available: false, reason: t('checkout.paymentMethodNotConfigured', 'Provider not configured') },
    { id: 'eth', label: t('checkout.paymentMethodEth', 'Ethereum (ETH)'), icon: Coins, available: false, reason: t('checkout.paymentMethodNotConfigured', 'Provider not configured') },
    { id: 'bank_transfer_ng', label: t('checkout.paymentMethodBankTransfer', 'Bank transfer'), icon: Landmark, available: false, reason: nigeria ? t('checkout.paymentMethodNotConfigured', 'Provider not configured') : t('checkout.paymentMethodNigeriaOnly', 'Available only to Nigeria-registered customers') },
  ]

  return (
    <section className="checkout-section checkout-payment-methods" aria-labelledby="checkout-payment-methods-heading">
      <h2 id="checkout-payment-methods-heading" className="checkout-section-title">
        <CreditCard size={19} aria-hidden="true" />
        {t('checkout.paymentMethods', 'Payment methods')}
      </h2>
      <p className="checkout-section-note">{t('checkout.paymentMethodsNote', 'Only eligible, supported payment methods are shown. Eligibility and amounts are verified securely on the backend before any authorized processing.')}</p>
      <fieldset className="checkout-payment-method-list">
        <legend className="sr-only">{t('checkout.paymentMethods', 'Payment methods')}</legend>
        {methods.map((method) => {
          const Icon = method.icon
          const id = `payment-method-${method.id}`
          return (
            <label key={method.id} className={`checkout-payment-method${method.available ? '' : ' checkout-payment-method--disabled'}`} htmlFor={id}>
              <input
                id={id}
                type="radio"
                name="checkout-payment-method"
                value={method.id}
                checked={selectedMethod === method.id}
                onChange={() => method.available && onSelect?.(method.id)}
                disabled={!method.available}
              />
              <span className="checkout-payment-method-content">
                <span className="checkout-payment-method-label"><Icon size={16} aria-hidden="true" /> {method.label}</span>
                <span className="checkout-payment-method-reason">{method.available ? t('common.available', 'Available') : method.reason}</span>
              </span>
            </label>
          )
        })}
      </fieldset>
      <p className="checkout-section-note checkout-section-note--warning" role="status">
        <ShieldAlert size={14} aria-hidden="true" /> {t('checkout.submissionDisabledNote', 'Order submission and production payments remain disabled in this environment. No real order or payment will be created.')}
      </p>
      <p className="checkout-section-note">{t('checkout.paymentMethodNigeriaOnly', 'Available only to Nigeria-registered customers')}: {nigeria ? t('checkout.bankTransferEligibleIfRegistered', 'Eligible only with verified Nigeria registration (backend-enforced).') : t('checkout.paymentMethodUnavailable', 'Not available for this destination/account context.')}</p>
    </section>
  )
}
