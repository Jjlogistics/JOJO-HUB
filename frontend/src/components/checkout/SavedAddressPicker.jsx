import { CheckCircle2, MapPin } from 'lucide-react'
import { getCountryByCode } from '../../data/countries'
import { useTranslation } from 'react-i18next'

export default function SavedAddressPicker({
  addresses,
  selectedAddressId,
  onSelectAddress,
}) {
  const { t } = useTranslation()
  return (
    <fieldset className="checkout-address-picker">
      <legend className="checkout-address-picker-legend">
        {t('checkout.deliveryAddress')}
      </legend>

      <div className="checkout-address-options">
        <label
          className={`checkout-address-option${
            selectedAddressId === null ? ' checkout-address-option--active' : ''
          }`}
        >
          <input
            type="radio"
            name="checkout-address-choice"
            checked={selectedAddressId === null}
            onChange={() => onSelectAddress(null)}
          />
          <span className="checkout-address-option-content">
            <span className="checkout-address-option-label">
              <MapPin size={15} aria-hidden="true" />
              {t('checkout.enterNewAddress')}
            </span>
            <span className="checkout-address-option-note">
              {t('checkout.differentDeliveryAddress')}
            </span>
          </span>
        </label>

        {addresses.map((address) => {
          const country = getCountryByCode(address.country)
          const isSelected = selectedAddressId === address.id
          const summary = [
            [address.street, address.apartment].filter(Boolean).join(', '),
            [address.city, address.stateRegion, address.postalCode]
              .filter(Boolean)
              .join(', '),
            country?.name || address.country,
          ]
            .filter(Boolean)
            .join(', ')

          return (
            <label
              key={address.id}
              className={`checkout-address-option${
                isSelected ? ' checkout-address-option--active' : ''
              }`}
            >
              <input
                type="radio"
                name="checkout-address-choice"
                checked={isSelected}
                onChange={() => onSelectAddress(address.id)}
              />
              <span className="checkout-address-option-content">
                <span className="checkout-address-option-label">
                  {address.label}
                  {address.isDefault && (
                    <span className="checkout-address-default-badge">
                      {t('checkout.defaultAddress')}
                    </span>
                  )}
                  {isSelected && (
                    <CheckCircle2
                      size={15}
                      aria-hidden="true"
                      className="checkout-address-check"
                    />
                  )}
                </span>
                <span className="checkout-address-option-note">
                  {address.firstName} {address.lastName} · {summary}
                </span>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
