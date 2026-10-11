import { useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, MapPin } from 'lucide-react'
import CountrySelect from '../common/CountrySelect'
import {
  getDialingCode,
  toInternationalPhone,
  toNationalInput,
  validatePhoneForCountry,
} from '../../utils/phoneValidation'
import { getCountryFieldLabels } from '../../data/countries'
import SavedAddressPicker from './SavedAddressPicker'
import { validateAddressFields } from '../../utils/addressValidation'

const INITIAL_VALUES = {
  country: '',
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  streetAddress: '',
  apartment: '',
  city: '',
  stateRegion: '',
  postalCode: '',
}

export default function DeliveryForm({
  initialEmail = '',
  initialValues = null,
  savedAddresses = [],
  addressesLoading = false,
  addressesError = null,
  addressSaveError = '',
  selectedAddressId = null,
  onSelectAddress,
  onSubmit,
  submitted,
}) {
  const [values, setValues] = useState(() => ({
    ...INITIAL_VALUES,
    ...(initialValues || {}),
    email: initialEmail,
    phone: toNationalInput(
      (initialValues || {}).phone,
      (initialValues || {}).country,
    ),
  }))
  const [errors, setErrors] = useState({})
  const [saveToAccount, setSaveToAccount] = useState(false)
  const fieldRefs = useRef({})

  const { stateLabel, postalLabel } = getCountryFieldLabels(values.country)
  const dialingCode = getDialingCode(values.country)
  const isNewAddressMode = selectedAddressId === null

  function updateField(field, value) {
    setValues((prev) => ({ ...prev, [field]: value }))
    setErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  function handleCountryChange(countryCode) {
    setValues((prev) => ({ ...prev, country: countryCode }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next.country
      // Revalidate the number against the new country while
      // keeping the entered digits untouched.
      if (values.phone.trim()) {
        const phoneError = validatePhoneForCountry(values.phone, countryCode)
        if (phoneError) {
          next.phone = phoneError
        } else {
          delete next.phone
        }
      }
      return next
    })
  }

  function validate() {
    const nextErrors = validateAddressFields(values, {
      stateLabel,
      postalLabel,
    })

    const email = values.email.trim()
    if (!email) {
      nextErrors.email = 'Email address is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      nextErrors.email = 'Enter a valid email address.'
    }

    return nextErrors
  }

  function handleSubmit(event) {
    event.preventDefault()

    const validationErrors = validate()
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      const firstErrorField = Object.keys(validationErrors)[0]
      const field = fieldRefs.current[firstErrorField]
      if (field) {
        field.focus()
      }
      return
    }

    onSubmit({
      ...values,
      phone: toInternationalPhone(values.phone, values.country),
    }, {
      saveToAccount: isNewAddressMode && saveToAccount,
    })
  }

  const showAddressPicker =
    addressesLoading || Boolean(addressesError) || savedAddresses.length > 0

  const textFields = [
    {
      name: 'firstName',
      label: 'First Name',
      type: 'text',
      autoComplete: 'given-name',
      required: true,
      layout: 'half',
    },
    {
      name: 'lastName',
      label: 'Last Name',
      type: 'text',
      autoComplete: 'family-name',
      required: true,
      layout: 'half',
    },
    {
      name: 'email',
      label: 'Email Address',
      type: 'email',
      autoComplete: 'email',
      required: true,
      layout: 'half',
    },
    {
      name: 'phone',
      label: 'Phone Number',
      type: 'tel',
      autoComplete: 'tel',
      required: true,
      layout: 'half',
      phonePrefix: dialingCode,
    },
    {
      name: 'streetAddress',
      label: 'Street Address',
      type: 'text',
      autoComplete: 'street-address',
      required: true,
      layout: 'full',
    },
    {
      name: 'apartment',
      label: 'Apartment / Unit / Suite',
      type: 'text',
      autoComplete: 'address-line2',
      required: false,
      layout: 'full',
      optional: true,
    },
    {
      name: 'city',
      label: 'City',
      type: 'text',
      autoComplete: 'address-level2',
      required: true,
      layout: 'third',
    },
    {
      name: 'stateRegion',
      label: stateLabel,
      type: 'text',
      autoComplete: 'address-level1',
      required: true,
      layout: 'third',
    },
    {
      name: 'postalCode',
      label: postalLabel,
      type: 'text',
      autoComplete: 'postal-code',
      required: true,
      layout: 'third',
    },
  ]

  return (
    <section
      className="checkout-section checkout-delivery-section"
      aria-labelledby="checkout-delivery-heading"
    >
      <h2 id="checkout-delivery-heading" className="checkout-section-title">
        <MapPin size={19} aria-hidden="true" />
        Delivery Information
      </h2>

      {submitted && (
        <p className="checkout-form-status" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          Delivery information saved. Shipping costs and payment will be
          confirmed in the next steps.
        </p>
      )}

      {showAddressPicker && (
        <div className="checkout-address-section">
          {addressesError && (
            <p className="checkout-address-notice" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              Saved addresses could not be loaded. You can still enter a
              new delivery address below.
            </p>
          )}
          {addressSaveError && (
            <p className="checkout-address-notice" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              Your delivery details were accepted, but the address was
              not saved to your account: {addressSaveError}
            </p>
          )}
          {addressesLoading && (
            <p className="checkout-address-loading" role="status">
              <span className="auth-spinner auth-spinner--small" aria-hidden="true" />
              Loading your saved addresses…
            </p>
          )}
          {!addressesLoading && savedAddresses.length > 0 && (
            <SavedAddressPicker
              addresses={savedAddresses}
              selectedAddressId={selectedAddressId}
              onSelectAddress={onSelectAddress}
            />
          )}
        </div>
      )}

      <form
        className="checkout-delivery-form"
        onSubmit={handleSubmit}
        noValidate
      >
      <div className="checkout-field checkout-field--full">
        <CountrySelect
          id="checkout-country"
          label="Country"
          value={values.country}
          onChange={handleCountryChange}
          error={errors.country}
          labelClassName="checkout-field-label"
          fieldRef={(element) => {
            fieldRefs.current.country = element
          }}
        />
      </div>

        <div className="checkout-fields-grid">
          {textFields.map((field) => (
            <div
              key={field.name}
              className={`checkout-field checkout-field--${field.layout}`}
            >
              <label
                htmlFor={`checkout-${field.name}`}
                className="checkout-field-label"
              >
                {field.label}
                {field.required && (
                  <span className="product-required" aria-hidden="true"> *</span>
                )}
                {field.optional && (
                  <span className="checkout-field-optional"> (optional)</span>
                )}
              </label>
              {field.phonePrefix ? (
                <span className="checkout-phone-wrapper">
                  <span className="checkout-phone-prefix" aria-hidden="true">
                    {field.phonePrefix}
                  </span>
                  <input
                    id={`checkout-${field.name}`}
                    type={field.type}
                    className="input"
                    value={values[field.name]}
                    onChange={(event) => updateField(field.name, event.target.value)}
                    autoComplete={field.autoComplete}
                    required={field.required}
                    aria-invalid={errors[field.name] ? 'true' : 'false'}
                    aria-describedby={
                      errors[field.name]
                        ? `checkout-error-${field.name}`
                        : undefined
                    }
                    ref={(element) => {
                      fieldRefs.current[field.name] = element
                    }}
                  />
                </span>
              ) : (
                <input
                  id={`checkout-${field.name}`}
                  type={field.type}
                  className="input"
                  value={values[field.name]}
                  onChange={(event) => updateField(field.name, event.target.value)}
                  autoComplete={field.autoComplete}
                  required={field.required}
                  aria-invalid={errors[field.name] ? 'true' : 'false'}
                  aria-describedby={
                    errors[field.name]
                      ? `checkout-error-${field.name}`
                      : undefined
                  }
                  ref={(element) => {
                    fieldRefs.current[field.name] = element
                  }}
                />
              )}
              {errors[field.name] && (
                <p
                  className="checkout-field-error"
                  id={`checkout-error-${field.name}`}
                  role="alert"
                >
                  {errors[field.name]}
                </p>
              )}
            </div>
          ))}
        </div>

        {isNewAddressMode && (
          <label
            className="checkout-save-address"
            htmlFor="checkout-save-address"
          >
            <input
              id="checkout-save-address"
              type="checkbox"
              className="checkbox"
              checked={saveToAccount}
              onChange={(event) => setSaveToAccount(event.target.checked)}
            />
            <span>Save this address to my account</span>
          </label>
        )}

        <button type="submit" className="btn btn-primary checkout-delivery-submit">
          Continue to Delivery
        </button>
      </form>
    </section>
  )
}
