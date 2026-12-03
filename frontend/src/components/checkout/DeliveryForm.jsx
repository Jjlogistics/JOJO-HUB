import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, MapPin, ChevronDown, X } from 'lucide-react'
import CountrySelect from '../common/CountrySelect'
import AddressAutocomplete from './AddressAutocomplete'
import AddressOptionInput from './AddressOptionInput'
import {
  getDialingCode,
  toInternationalPhone,
  toNationalInput,
  validatePhoneForCountry,
} from '../../utils/phoneValidation'
import { getCountryFieldLabels } from '../../data/countries'
import {
  getCitiesForCountryAndRegion,
  getRegionsForCountry,
} from '../../data/geographic/geographicData'
import SavedAddressPicker from './SavedAddressPicker'
import { validateAddressFields } from '../../utils/addressValidation'
import { useTranslation } from 'react-i18next'

const INITIAL_VALUES = {
  country: '',
  firstName: '',
  lastName: '',
  phone: '',
  addressSearch: '',
  streetAddress: '',
  apartment: '',
  city: '',
  stateRegion: '',
  postalCode: '',
}

export default function DeliveryForm({
  initialValues = null,
  savedAddresses = [],
  addressesLoading = false,
  addressesError = null,
  addressSaveError = '',
  selectedAddressId = null,
  onSelectAddress,
  onSubmit,
}) {
  const { t } = useTranslation()
  const [values, setValues] = useState(() => ({
    ...INITIAL_VALUES,
    ...(initialValues || {}),
    phone: toNationalInput(
      (initialValues || {}).phone,
      (initialValues || {}).country,
    ),
  }))
  const [errors, setErrors] = useState({})
  const [saveToAccount, setSaveToAccount] = useState(false)
  const [isSavedAddressesOpen, setIsSavedAddressesOpen] = useState(false)
  const [regionDirectory, setRegionDirectory] = useState({
    country: '',
    options: [],
    loading: false,
    error: '',
  })
  const [cityDirectory, setCityDirectory] = useState({
    country: '',
    stateRegion: '',
    options: [],
    loading: false,
    error: '',
  })
  const fieldRefs = useRef({})
  const mapboxAddressFieldsRef = useRef(null)
  const geographicAddressFieldsRef = useRef({ stateRegion: null, city: null })
  const valuesRef = useRef(values)
  useEffect(() => {
    valuesRef.current = values
  }, [values])

  const { stateLabel, postalLabel } = getCountryFieldLabels(values.country)
  const dialingCode = getDialingCode(values.country)
  const isNewAddressMode = selectedAddressId === null

  const hasSavedAddresses = savedAddresses.length > 0
  const showAddressSection = addressesLoading || Boolean(addressesError) || hasSavedAddresses

  function updateField(field, value) {
    setValues((prev) => ({ ...prev, [field]: value }))
    setErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  async function loadRegions(countryCode) {
    if (
      !countryCode ||
      (regionDirectory.country === countryCode && !regionDirectory.error)
    ) return
    setRegionDirectory({ country: countryCode, options: [], loading: true, error: '' })
    try {
      const options = await getRegionsForCountry(countryCode)
      if (valuesRef.current.country === countryCode) {
        setRegionDirectory({ country: countryCode, options, loading: false, error: '' })
      }
    } catch (error) {
      console.error('Unable to load geographic subdivision suggestions.', error)
      if (valuesRef.current.country === countryCode) {
        setRegionDirectory({
          country: countryCode,
          options: [],
          loading: false,
          error: t('checkout.regionSuggestionsFailed'),
        })
      }
    }
  }

  async function loadCities(countryCode, stateRegion) {
    if (!countryCode || !stateRegion) return
    if (
      cityDirectory.country === countryCode &&
      cityDirectory.stateRegion === stateRegion &&
      !cityDirectory.error
    ) return
    setCityDirectory({
      country: countryCode,
      stateRegion,
      options: [],
      loading: true,
      error: '',
    })
    try {
      const options = await getCitiesForCountryAndRegion(countryCode, stateRegion)
      if (
        valuesRef.current.country === countryCode &&
        valuesRef.current.stateRegion === stateRegion
      ) {
        setCityDirectory({
          country: countryCode,
          stateRegion,
          options,
          loading: false,
          error: '',
        })
      }
    } catch (error) {
      console.error('Unable to load geographic city suggestions.', error)
      if (
        valuesRef.current.country === countryCode &&
        valuesRef.current.stateRegion === stateRegion
      ) {
        setCityDirectory({
          country: countryCode,
          stateRegion,
          options: [],
          loading: false,
          error: t('checkout.citySuggestionsFailed'),
        })
      }
    }
  }

  function handleAutocompleteSelect(addressData) {
    const addressFields = ['streetAddress', 'city', 'stateRegion', 'postalCode', 'country']
    const updates = Object.fromEntries(
      addressFields
        .filter((field) => typeof addressData[field] === 'string' && addressData[field].trim())
        .map((field) => [field, addressData[field]]),
    )

    const previousMapboxFields = mapboxAddressFieldsRef.current
    const previousGeographicFields = geographicAddressFieldsRef.current
    const countryChanged = Boolean(updates.country && updates.country !== values.country)
    const clearMapboxState = countryChanged &&
      previousMapboxFields?.country === values.country &&
      previousMapboxFields?.stateRegion === values.stateRegion
    const clearMapboxCity = countryChanged &&
      previousMapboxFields?.country === values.country &&
      previousMapboxFields?.city === values.city
    const clearGeographicState = countryChanged &&
      previousGeographicFields.stateRegion?.country === values.country &&
      previousGeographicFields.stateRegion?.stateRegion === values.stateRegion
    const clearGeographicCity = countryChanged &&
      previousGeographicFields.city?.country === values.country &&
      previousGeographicFields.city?.city === values.city

    mapboxAddressFieldsRef.current = {
      country: updates.country || values.country,
      stateRegion: updates.stateRegion
        || (!countryChanged && previousMapboxFields?.stateRegion === values.stateRegion
          ? values.stateRegion
          : null),
      city: updates.city
        || (!countryChanged && previousMapboxFields?.city === values.city
          ? values.city
          : null),
    }

    setValues((prev) => ({
      ...prev,
      ...(clearMapboxState || clearGeographicState ? { stateRegion: '' } : {}),
      ...(clearMapboxCity || clearGeographicCity ? { city: '' } : {}),
      ...updates,
    }))
    if (updates.stateRegion) {
      geographicAddressFieldsRef.current.stateRegion = null
    } else if (clearGeographicState) {
      geographicAddressFieldsRef.current.stateRegion = null
    }
    if (updates.city) {
      geographicAddressFieldsRef.current.city = null
    } else if (clearGeographicCity) {
      geographicAddressFieldsRef.current.city = null
    }
    setErrors((prev) => {
      const next = { ...prev }
      Object.keys(updates).forEach((field) => delete next[field])
      if (clearMapboxState || clearGeographicState) delete next.stateRegion
      if (clearMapboxCity || clearGeographicCity) delete next.city
      if (updates.country && updates.country !== values.country && values.phone.trim()) {
        const phoneError = validatePhoneForCountry(values.phone, updates.country)
        if (phoneError) {
          next.phone = phoneError
        } else {
          delete next.phone
        }
      }
      return next
    })
  }

  function handleStateRegionChange(stateRegion, fromDirectory = false) {
    const previousMapboxFields = mapboxAddressFieldsRef.current
    const previousGeographicFields = geographicAddressFieldsRef.current
    const stateChanged = stateRegion !== values.stateRegion
    const clearMapboxCity = stateChanged && (
      previousMapboxFields?.stateRegion === values.stateRegion &&
      previousMapboxFields?.city === values.city &&
      Boolean(previousMapboxFields?.city)
    )
    const clearGeographicCity = stateChanged &&
      previousGeographicFields.city?.country === values.country &&
      previousGeographicFields.city?.stateRegion === values.stateRegion &&
      previousGeographicFields.city?.city === values.city
    const clearCity = clearMapboxCity || clearGeographicCity

    setValues((prev) => ({
      ...prev,
      stateRegion,
      ...(clearCity ? { city: '' } : {}),
    }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next.stateRegion
      if (clearCity) delete next.city
      return next
    })

    if (previousMapboxFields) {
      mapboxAddressFieldsRef.current = {
        ...previousMapboxFields,
        stateRegion: null,
        ...(clearMapboxCity ? { city: null } : {}),
      }
    }
    geographicAddressFieldsRef.current = {
      stateRegion: fromDirectory
        ? { country: values.country, stateRegion }
        : null,
      city: clearGeographicCity
        ? null
        : previousGeographicFields.city,
    }
  }

  function handleCityChange(city, fromDirectory = false) {
    updateField('city', city)
    geographicAddressFieldsRef.current = {
      ...geographicAddressFieldsRef.current,
      city: fromDirectory
        ? { country: values.country, stateRegion: values.stateRegion, city }
        : null,
    }
    if (mapboxAddressFieldsRef.current) {
      mapboxAddressFieldsRef.current = {
        ...mapboxAddressFieldsRef.current,
        city: null,
      }
    }
  }

  function handleCountryChange(countryCode) {
    const countryChanged = countryCode !== values.country

    setValues((prev) => ({
      ...prev,
      country: countryCode,
      ...(countryChanged
        ? { stateRegion: '', city: '', postalCode: '' }
        : {}),
    }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next.country
      if (countryChanged) {
        delete next.stateRegion
        delete next.city
        delete next.postalCode
      }
      // Revalidate the number against the new country while
      // keeping the entered digits untouched.
      if (countryChanged && values.phone.trim()) {
        const phoneError = validatePhoneForCountry(values.phone, countryCode)
        if (phoneError) {
          next.phone = phoneError
        } else {
          delete next.phone
        }
      }
      return next
    })
    if (countryChanged) {
      mapboxAddressFieldsRef.current = null
      geographicAddressFieldsRef.current = {
        stateRegion: null,
        city: null,
      }
      setRegionDirectory({ country: '', options: [], loading: false, error: '' })
      setCityDirectory({
        country: '',
        stateRegion: '',
        options: [],
        loading: false,
        error: '',
      })
    }
  }

  function validate() {
    const nextErrors = validateAddressFields(values, {
      stateLabel,
      postalLabel,
    })

    return nextErrors
  }

  function getFieldError(field) {
    const message = errors[field]
    if (!message) return ''
    const translations = {
      country: 'validation.countryRequired',
      firstName: 'validation.firstNameRequired',
      lastName: 'validation.lastNameRequired',
      streetAddress: 'validation.streetRequired',
      city: 'validation.cityRequired',
    }
    if (translations[field]) return t(translations[field])
    if (field === 'stateRegion') {
      return t('validation.stateRequired', { field: t('checkout.state') })
    }
    if (field === 'postalCode' && message.endsWith(' is required.')) {
      return t('validation.postalRequired', { field: t('checkout.postalCode') })
    }
    if (field === 'phone') {
      if (message === 'Phone number is required.') return t('validation.phoneRequired')
      if (message === 'Enter a valid phone number for the selected country.') {
        return t('validation.phoneCountryInvalid')
      }
      if (message === 'Please select your country.') return t('validation.countryRequired')
    }
    return message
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

  const textFields = [
    {
      name: 'firstName',
      label: t('checkout.firstName'),
      type: 'text',
      autoComplete: 'given-name',
      required: true,
      layout: 'half',
    },
    {
      name: 'lastName',
      label: t('checkout.lastName'),
      type: 'text',
      autoComplete: 'family-name',
      required: true,
      layout: 'half',
    },
    {
      name: 'phone',
      label: t('checkout.phoneNumber'),
      type: 'tel',
      autoComplete: 'tel',
      required: true,
      layout: 'full',
      phonePrefix: dialingCode,
    },
    // Address autocomplete field - inserted between phone and street address
    {
      name: 'addressSearch',
      component: 'AddressAutocomplete',
      label: t('home.searchAddress'),
      placeholder: t('home.addressPlaceholder'),
      required: false,
      layout: 'full',
    },
    {
      name: 'streetAddress',
      label: t('home.streetAddress'),
      type: 'text',
      autoComplete: 'street-address',
      required: true,
      layout: 'full',
    },
    {
      name: 'apartment',
      label: t('checkout.apartment'),
      type: 'text',
      autoComplete: 'address-line2',
      required: false,
      layout: 'full',
      optional: true,
    },
    {
      name: 'stateRegion',
      label: stateLabel === 'State' ? t('checkout.state') : stateLabel,
      type: 'text',
      autoComplete: 'address-level1',
      required: true,
      layout: 'full',
    },
    {
      name: 'city',
      label: t('home.city'),
      type: 'text',
      autoComplete: 'address-level2',
      required: true,
      layout: 'full',
    },
    {
      name: 'postalCode',
      label: postalLabel === 'ZIP Code' ? t('checkout.zipCode') : postalLabel,
      type: 'text',
      autoComplete: 'postal-code',
      required: true,
      layout: 'full',
    },
  ]

  return (
    <section
      className="checkout-section checkout-delivery-section"
      aria-labelledby="checkout-delivery-heading"
    >
      <h2 id="checkout-delivery-heading" className="checkout-section-title">
        <MapPin size={19} aria-hidden="true" />
        {t('home.deliveryInformation')}
      </h2>

      {showAddressSection && (
        <div className="checkout-address-section">
          {addressesError && (
            <p className="checkout-address-notice" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              {t('home.savedAddressError')}
            </p>
          )}
          {addressSaveError && (
            <p className="checkout-address-notice" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              {t('checkout.addressSaveError', { error: addressSaveError })}
            </p>
          )}
          {addressesLoading && (
            <p className="checkout-address-loading" role="status">
              <span className="auth-spinner auth-spinner--small" aria-hidden="true" />
              {t('home.addressesLoading')}
            </p>
          )}
          {!addressesLoading && hasSavedAddresses && !isSavedAddressesOpen && (
            <button
              type="button"
              className="checkout-saved-addresses-toggle"
              onClick={() => setIsSavedAddressesOpen(true)}
              aria-expanded="false"
              aria-controls="saved-addresses-list"
            >
              <MapPin size={16} aria-hidden="true" />
              <span>{t('checkout.selectSaved')}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          )}
          {!addressesLoading && hasSavedAddresses && isSavedAddressesOpen && (
            <div id="saved-addresses-list" className="checkout-saved-addresses-expanded">
              <div className="checkout-saved-addresses-header">
                <span className="checkout-saved-addresses-title">{t('checkout.savedAddresses')}</span>
                <button
                  type="button"
                  className="checkout-saved-addresses-close"
                  onClick={() => setIsSavedAddressesOpen(false)}
                  aria-label={t('checkout.closeSaved')}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <SavedAddressPicker
                addresses={savedAddresses}
                selectedAddressId={selectedAddressId}
                onSelectAddress={(addressId) => {
                  onSelectAddress(addressId)
                  setIsSavedAddressesOpen(false)
                }}
              />
            </div>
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
          label={t('checkout.country')}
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
          {textFields.map((field) => {
            // Special handling for AddressAutocomplete component
            if (field.component === 'AddressAutocomplete') {
              return (
                <div
                  key={field.name}
                  className={`checkout-field checkout-field--${field.layout}`}
                >
                  <AddressAutocomplete
                    id={`checkout-${field.name}`}
                    value={values[field.name]}
                    onChange={(val) => updateField(field.name, val)}
                    onSelectAddress={handleAutocompleteSelect}
                    countryCode={values.country}
                    disabled={!isNewAddressMode}
                    label={field.label}
                    placeholder={field.placeholder}
                  />
                </div>
              )
            }

            return (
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
                    <span className="checkout-field-optional"> ({t('checkout.optional')})</span>
                  )}
                </label>
                {field.name === 'stateRegion' || field.name === 'city' ? (
                  <AddressOptionInput
                    id={`checkout-${field.name}`}
                    label={field.label}
                    value={values[field.name]}
                    options={
                      field.name === 'stateRegion'
                        ? regionDirectory.country === values.country
                          ? regionDirectory.options
                          : []
                        : cityDirectory.country === values.country &&
                            cityDirectory.stateRegion === values.stateRegion
                          ? cityDirectory.options
                          : []
                    }
                    loading={
                      field.name === 'stateRegion'
                        ? regionDirectory.country === values.country && regionDirectory.loading
                        : cityDirectory.country === values.country &&
                          cityDirectory.stateRegion === values.stateRegion &&
                          cityDirectory.loading
                    }
                    error={
                      field.name === 'stateRegion'
                        ? regionDirectory.country === values.country
                          ? regionDirectory.error
                          : ''
                        : cityDirectory.country === values.country &&
                            cityDirectory.stateRegion === values.stateRegion
                          ? cityDirectory.error
                          : ''
                    }
                    hint={
                      field.name === 'stateRegion'
                        ? t('checkout.regionSuggestionHint')
                        : t('checkout.citySuggestionHint')
                    }
                    autoComplete={field.autoComplete}
                    required={field.required}
                    invalid={Boolean(errors[field.name])}
                    describedBy={
                      errors[field.name]
                        ? `checkout-error-${field.name}`
                        : undefined
                    }
                    inputRef={(element) => {
                      fieldRefs.current[field.name] = element
                    }}
                    onChange={(value) => {
                      if (field.name === 'stateRegion') {
                        handleStateRegionChange(value)
                      } else {
                        handleCityChange(value)
                      }
                    }}
                    onFocus={() => {
                      if (field.name === 'stateRegion') {
                        loadRegions(values.country)
                      } else {
                        loadCities(values.country, values.stateRegion)
                      }
                    }}
                    onSelect={(option) => {
                      if (field.name === 'stateRegion') {
                        handleStateRegionChange(option.name, true)
                      } else {
                        handleCityChange(option.name, true)
                      }
                    }}
                  />
                ) : field.phonePrefix ? (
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
                    {getFieldError(field.name)}
                  </p>
                )}
              </div>
            )
          })}
        </div>

        <div className="checkout-form-footer">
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
                disabled={savedAddresses.length >= 15}
                onChange={(event) => setSaveToAccount(event.target.checked)}
              />
              <span>
                {savedAddresses.length >= 15
                  ? t('checkout.addressLimitReached')
                  : t('checkout.saveAddressAccount')}
              </span>
            </label>
          )}

          <button type="submit" className="btn btn-primary checkout-delivery-submit">
            {t('checkout.continueToDelivery')}
          </button>
        </div>
      </form>
    </section>
  )
}
