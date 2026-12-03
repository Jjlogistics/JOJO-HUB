import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import CountrySelect from '../common/CountrySelect'
import { useCurrency } from '../../hooks/useCurrency'
import {
  BASE_CURRENCY,
  CURRENCY_OPTION_LABELS,
  DISPLAY_CURRENCIES,
  isSupportedCurrency,
} from '../../utils/currency'
import {
  getDialingCode,
  toInternationalPhone,
  toNationalInput,
  validatePhoneForCountry,
} from '../../utils/phoneValidation'

const INITIAL_VALUES = {
  firstName: '',
  lastName: '',
  country: '',
  phone: '',
  preferredCurrency: BASE_CURRENCY,
}

export default function ProfileForm({
  initialValues = INITIAL_VALUES,
  isSaving = false,
  onSubmit,
  onCancel,
}) {
  const { t } = useTranslation()
  const [values, setValues] = useState(() => ({
    ...INITIAL_VALUES,
    ...initialValues,
    // Show stored international numbers as national digits so
    // the read-only dialing prefix is not displayed twice.
    phone: toNationalInput(initialValues.phone, initialValues.country),
  }))
  const [errors, setErrors] = useState({})
  const fieldRefs = useRef({})
  const { rateStatus } = useCurrency()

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
        const phoneError = validatePhoneForCountry(values.phone, countryCode, t)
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
    const nextErrors = {}

    if (!values.country) {
      nextErrors.country = t('validation.countryRequired')
    }
    if (!isSupportedCurrency(values.preferredCurrency)) {
      nextErrors.preferredCurrency = t('validation.preferredCurrencyInvalid')
    }

    const phoneError = validatePhoneForCountry(values.phone, values.country, t)
    if (phoneError) {
      nextErrors.phone = phoneError
    }

    return nextErrors
  }

  function handleSubmit(event) {
    event.preventDefault()

    const validationErrors = validate()
    setErrors(validationErrors)

    if (Object.keys(validationErrors).length > 0) {
      const firstErrorField = Object.keys(validationErrors)[0]
      const field = fieldRefs.current[firstErrorField]
      if (field) field.focus()
      return
    }

    const editableValues = { ...values }
    delete editableValues.firstName
    delete editableValues.lastName
    onSubmit({
      ...editableValues,
      // Store the number in international (E.164) format.
      phone: toInternationalPhone(values.phone, values.country),
    })
  }

  const currencyHint =
    rateStatus === 'unavailable'
      ? t('account.currencyHintUnavailable')
      : rateStatus === 'stale'
        ? t('account.currencyHintStale')
        : t('account.currencyHintActive')

  return (
    <form className="profile-form" onSubmit={handleSubmit} noValidate>
      <div className="profile-form-grid">
        <div className="field-group profile-field profile-field--full">
          <span className="form-label" id="profile-customer-name-label">
            {t('account.customerName')}
          </span>
          <output
            className="input profile-read-only-value"
            aria-labelledby="profile-customer-name-label"
            data-testid="profile-customer-name"
          >
            {[values.firstName, values.lastName].filter(Boolean).join(' ') || t('common.notProvided')}
          </output>
          <p className="form-helper">
            {t('account.customerNameHelper')}
          </p>
        </div>

        <div className="profile-field profile-field--half">
          <CountrySelect
            id="profile-country"
            label={t('auth.country')}
            value={values.country}
            onChange={handleCountryChange}
            error={errors.country}
            fieldRef={(element) => {
              fieldRefs.current.country = element
            }}
          />
        </div>

        <div className="field-group profile-field profile-field--half">
          <label htmlFor="profile-phone" className="form-label">
            {t('auth.phoneNumber')}
            <span className="product-required" aria-hidden="true"> *</span>
          </label>
          <span className="phone-input-wrapper">
            {values.country && (
              <span className="phone-input-prefix" aria-hidden="true">
                {getDialingCode(values.country)}
              </span>
            )}
            <input
              id="profile-phone"
              type="tel"
              className="input"
              value={values.phone}
              onChange={(event) => updateField('phone', event.target.value)}
              autoComplete="tel"
              inputMode="tel"
              aria-invalid={errors.phone ? 'true' : 'false'}
              aria-describedby={errors.phone ? 'profile-error-phone' : undefined}
              ref={(element) => {
                fieldRefs.current.phone = element
              }}
            />
          </span>
          {errors.phone && (
            <p className="form-error" id="profile-error-phone" role="alert">
              {errors.phone}
            </p>
          )}
        </div>

        <div className="field-group profile-field profile-field--half">
          <label htmlFor="profile-currency" className="form-label">
            {t('account.displayCurrency')}
          </label>
          <select
            id="profile-currency"
            className="select"
            value={values.preferredCurrency}
            onChange={(event) =>
              updateField('preferredCurrency', event.target.value)
            }
            aria-invalid={errors.preferredCurrency ? 'true' : 'false'}
            aria-describedby={
              errors.preferredCurrency
                ? 'profile-error-preferredCurrency'
                : 'profile-currency-hint'
            }
            ref={(element) => {
              fieldRefs.current.preferredCurrency = element
            }}
          >
            {DISPLAY_CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {CURRENCY_OPTION_LABELS[currency]}
              </option>
            ))}
          </select>
          {errors.preferredCurrency ? (
            <p
              className="form-error"
              id="profile-error-preferredCurrency"
              role="alert"
            >
              {errors.preferredCurrency}
            </p>
          ) : (
            <p className="form-helper" id="profile-currency-hint">
              {currencyHint}
            </p>
          )}
        </div>
      </div>

      <div className="profile-form-actions">
        <button
          type="submit"
          className={`btn btn-primary${isSaving ? ' btn-loading' : ''}`}
          disabled={isSaving}
        >
          {isSaving ? t('account.saving') : t('account.saveChanges')}
        </button>
        {onCancel && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCancel}
            disabled={isSaving}
          >
            {t('common.cancel')}
          </button>
        )}
      </div>
    </form>
  )
}
