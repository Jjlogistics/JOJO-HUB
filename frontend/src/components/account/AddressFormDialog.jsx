import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import CountrySelect from '../common/CountrySelect'
import {
  getDialingCode,
  toInternationalPhone,
  toNationalInput,
  validatePhoneForCountry,
} from '../../utils/phoneValidation'
import {
  getCountryFieldLabels,
} from '../../data/countries'
import {
  EMPTY_ADDRESS_VALUES,
  validateAddressFields,
} from '../../utils/addressValidation'

export default function AddressFormDialog({
  address = null,
  addressCount = 0,
  isSubmitting = false,
  onSubmit,
  onClose,
}) {
  const { t } = useTranslation()
  const isEdit = Boolean(address)
  const [values, setValues] = useState(() => ({
    ...EMPTY_ADDRESS_VALUES,
    ...(address
      ? {
          label: address.label || t('account.addressLabelOther'),
          firstName: address.firstName || '',
          lastName: address.lastName || '',
          phone: toNationalInput(address.phone, address.country),
          country: address.country || '',
          streetAddress: address.street || '',
          apartment: address.apartment || '',
          city: address.city || '',
          stateRegion: address.stateRegion || '',
          postalCode: address.postalCode || '',
        }
      : {}),
  }))
  const [isDefault, setIsDefault] = useState(
    () => (address ? Boolean(address.isDefault) : addressCount === 0),
  )
  const [errors, setErrors] = useState({})
  const dialogRef = useRef(null)
  const fieldRefs = useRef({})

  const { stateLabel, postalLabel } = getCountryFieldLabels(values.country)
  const dialingCode = getDialingCode(values.country)

  useEffect(() => {
    const firstField = fieldRefs.current.label || fieldRefs.current.firstName
    if (firstField) firstField.focus()

    document.body.style.overflow = 'hidden'

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        return
      }

      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = dialogRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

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

  function handleSubmit(event) {
    event.preventDefault()

    const validationErrors = validateAddressFields(values, {
      stateLabel,
      postalLabel,
      t,
    })
    setErrors(validationErrors)

    if (Object.keys(validationErrors).length > 0) {
      const firstErrorField = Object.keys(validationErrors)[0]
      const field = fieldRefs.current[firstErrorField]
      if (field) field.focus()
      return
    }

    onSubmit({
      label: values.label,
      firstName: values.firstName,
      lastName: values.lastName,
      phone: toInternationalPhone(values.phone, values.country),
      country: values.country,
      street: values.streetAddress,
      apartment: values.apartment,
      city: values.city,
      stateRegion: values.stateRegion,
      postalCode: values.postalCode,
      isDefault,
    })
  }

  function handleOverlayClick(event) {
    if (event.target === event.currentTarget && !isSubmitting) {
      onClose()
    }
  }

  const textFields = [
    { name: 'firstName', label: t('auth.firstName'), autoComplete: 'given-name', layout: 'half' },
    { name: 'lastName', label: t('auth.lastName'), autoComplete: 'family-name', layout: 'half' },
    { name: 'streetAddress', label: t('home.streetAddress'), autoComplete: 'street-address', layout: 'full' },
    { name: 'apartment', label: t('home.apartment'), autoComplete: 'address-line2', layout: 'full', optional: true },
    { name: 'city', label: t('home.city'), autoComplete: 'address-level2', layout: 'half' },
    { name: 'stateRegion', label: stateLabel, autoComplete: 'address-level1', layout: 'half' },
    { name: 'postalCode', label: postalLabel, autoComplete: 'postal-code', layout: 'half' },
  ]

  return (
    <div
      className="dialog-overlay"
      onMouseDown={handleOverlayClick}
      onClick={handleOverlayClick}
    >
      <div
        className="dialog-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="address-form-title"
        ref={dialogRef}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            if (!isSubmitting) onClose()
          }
        }}
      >
        <header className="dialog-header">
          <h2 id="address-form-title" className="dialog-title">
            {isEdit ? t('account.editAddress') : t('account.addAddress')}
          </h2>
          <button
            type="button"
            className="dialog-close"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label={t('common.close')}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <form className="address-form" onSubmit={handleSubmit} noValidate>
          <div className="field-group">
            <label htmlFor="address-label" className="form-label">
              {t('account.addressLabel')}
              <span className="product-required" aria-hidden="true"> *</span>
            </label>
            <select
              id="address-label"
              className="select"
              value={values.label}
              onChange={(event) => updateField('label', event.target.value)}
              ref={(element) => {
                fieldRefs.current.label = element
              }}
            >
              <option value="Home">{t('account.addressLabelHome')}</option>
              <option value="Work">{t('account.addressLabelWork')}</option>
              <option value="Other">{t('account.addressLabelOther')}</option>
            </select>
          </div>

          <div className="address-form-grid">
            <div className="field-group address-form-field address-form-field--half">
              <label htmlFor="address-firstName" className="form-label">
                {t('auth.firstName')}
                <span className="product-required" aria-hidden="true"> *</span>
              </label>
              <input
                id="address-firstName"
                type="text"
                className="input"
                value={values.firstName}
                onChange={(event) => updateField('firstName', event.target.value)}
                autoComplete="given-name"
                aria-invalid={errors.firstName ? 'true' : 'false'}
                aria-describedby={errors.firstName ? 'address-error-firstName' : undefined}
                ref={(element) => {
                  fieldRefs.current.firstName = element
                }}
              />
              {errors.firstName && (
                <p className="form-error" id="address-error-firstName" role="alert">
                  {errors.firstName}
                </p>
              )}
            </div>

            <div className="field-group address-form-field address-form-field--half">
              <label htmlFor="address-lastName" className="form-label">
                {t('auth.lastName')}
                <span className="product-required" aria-hidden="true"> *</span>
              </label>
              <input
                id="address-lastName"
                type="text"
                className="input"
                value={values.lastName}
                onChange={(event) => updateField('lastName', event.target.value)}
                autoComplete="family-name"
                aria-invalid={errors.lastName ? 'true' : 'false'}
                aria-describedby={errors.lastName ? 'address-error-lastName' : undefined}
                ref={(element) => {
                  fieldRefs.current.lastName = element
                }}
              />
              {errors.lastName && (
                <p className="form-error" id="address-error-lastName" role="alert">
                  {errors.lastName}
                </p>
              )}
            </div>

            <div className="field-group address-form-field address-form-field--full">
              <CountrySelect
                id="address-country"
                label="Country"
                value={values.country}
                onChange={handleCountryChange}
                error={errors.country}
                fieldRef={(element) => {
                  fieldRefs.current.country = element
                }}
              />
            </div>

            <div className="field-group address-form-field address-form-field--half">
          <label htmlFor="address-phone" className="form-label">
            {t('auth.phoneNumber')}
                <span className="product-required" aria-hidden="true"> *</span>
              </label>
              <span className="phone-input-wrapper">
                {dialingCode && (
                  <span className="phone-input-prefix" aria-hidden="true">
                    {dialingCode}
                  </span>
                )}
                <input
                  id="address-phone"
                  type="tel"
                  className="input"
                  value={values.phone}
                  onChange={(event) => updateField('phone', event.target.value)}
                  autoComplete="tel"
                  aria-invalid={errors.phone ? 'true' : 'false'}
                  aria-describedby={errors.phone ? 'address-error-phone' : undefined}
                  ref={(element) => {
                    fieldRefs.current.phone = element
                  }}
                />
              </span>
              {errors.phone && (
                <p className="form-error" id="address-error-phone" role="alert">
                  {errors.phone}
                </p>
              )}
            </div>

            {textFields.slice(2).map((field) => (
              <div
                key={field.name}
                className={`field-group address-form-field address-form-field--${field.layout}`}
              >
                <label htmlFor={`address-${field.name}`} className="form-label">
                  {field.label}
                  {field.optional ? (
                    <span className="form-optional"> {t('common.optional')}</span>
                  ) : (
                    <span className="product-required" aria-hidden="true"> *</span>
                  )}
                </label>
                <input
                  id={`address-${field.name}`}
                  type="text"
                  className="input"
                  value={values[field.name]}
                  onChange={(event) => updateField(field.name, event.target.value)}
                  autoComplete={field.autoComplete}
                  aria-invalid={errors[field.name] ? 'true' : 'false'}
                  aria-describedby={
                    errors[field.name] ? `address-error-${field.name}` : undefined
                  }
                  ref={(element) => {
                    fieldRefs.current[field.name] = element
                  }}
                />
                {errors[field.name] && (
                  <p
                    className="form-error"
                    id={`address-error-${field.name}`}
                    role="alert"
                  >
                    {errors[field.name]}
                  </p>
                )}
              </div>
            ))}
          </div>

          <label className="checkbox-item address-form-default">
            <input
              type="checkbox"
              className="checkbox"
              checked={isDefault}
              onChange={(event) => setIsDefault(event.target.checked)}
            />
            <span>{t('account.setDefaultAddressLabel')}</span>
          </label>

          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-ghost"
            onClick={onClose}
            disabled={isSubmitting}
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className={`btn btn-primary${isSubmitting ? ' btn-loading' : ''}`}
            disabled={isSubmitting}
          >
            {isSubmitting
              ? t('account.saving')
              : isEdit
                ? t('account.saveChanges')
                : t('account.saveAddress')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
