import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Search, MapPin, Loader2, X, AlertCircle } from 'lucide-react'
import { getAccessToken as getDefaultAccessToken } from '../../config/mapbox'
import { useTranslation } from 'react-i18next'

// Mapbox Geocoding API integration
// Requires VITE_MAPBOX_ACCESS_TOKEN in environment
// When not configured, the component gracefully falls back to manual entry

const GEOCODING_BASE_URL = 'https://api.mapbox.com/geocoding/v5/mapbox.places'
const DEBOUNCE_MS = 300
const MIN_QUERY_LENGTH = 2
const MAX_SUGGESTIONS = 5

function getEffectiveAccessToken(accessTokenProp) {
  return accessTokenProp ?? getDefaultAccessToken()
}

function isEffectivelyConfigured(accessTokenProp) {
  const token = getEffectiveAccessToken(accessTokenProp)
  return typeof token === 'string' && token.length > 0
}

function buildGeocodingUrl(input, countryCode, accessTokenProp) {
  const accessToken = getEffectiveAccessToken(accessTokenProp)
  const encodedInput = encodeURIComponent(input)
  const url = `${GEOCODING_BASE_URL}/${encodedInput}.json`

  const params = new URLSearchParams({
    access_token: accessToken,
    autocomplete: 'true',
    types: 'address',
    language: 'en',
    limit: String(MAX_SUGGESTIONS),
  })

  if (countryCode) {
    params.set('country', countryCode.toLowerCase())
  }

  return `${url}?${params.toString()}`
}

function parseMapboxFeature(feature) {
  const context = Array.isArray(feature.context) ? feature.context : []
  const propertyContext = feature.properties?.context || {}
  const contextOfType = (type) =>
    context.find((item) => item.id?.startsWith(`${type}.`)) || propertyContext[type]
  const contextText = (item) => item?.text || item?.name || ''
  const addressContext = contextOfType('address')
  const streetContext = contextOfType('street')
  const cityContext =
    contextOfType('place') || contextOfType('locality') || contextOfType('district')
  const regionContext = contextOfType('region')
  const postcodeContext = contextOfType('postcode')
  const countryContext = contextOfType('country')

  const streetName = feature.text || feature.properties?.name || contextText(streetContext)
  const propertyAddress = feature.properties?.address
  const houseNumber =
    feature.address ||
    (typeof propertyAddress === 'string'
      ? propertyAddress
      : propertyAddress?.address_number || propertyAddress?.number) ||
    ''
  const contextAddress = contextText(addressContext)
  const streetAddress = contextAddress
    ? streetName
      ? streetName.toLowerCase().startsWith(`${contextAddress} `.toLowerCase())
        ? streetName
        : contextAddress.toLowerCase().includes(streetName.toLowerCase())
          ? contextAddress
          : `${contextAddress} ${streetName}`
      : contextAddress
    : houseNumber && streetName
      ? streetName.toLowerCase().startsWith(`${houseNumber} `.toLowerCase())
        ? streetName
        : `${houseNumber} ${streetName}`
      : streetName
  const countryCode = (
    countryContext?.short_code ||
    countryContext?.country_code ||
    feature.properties?.country_code ||
    ''
  ).split('-')[0].toUpperCase()

  const result = {}
  if (streetAddress) result.streetAddress = streetAddress
  if (contextText(cityContext)) result.city = contextText(cityContext)
  if (contextText(regionContext)) result.stateRegion = contextText(regionContext)
  if (contextText(postcodeContext)) result.postalCode = contextText(postcodeContext)
  if (countryCode) result.country = countryCode

  return result
}

export default function AddressAutocomplete({
  value,
  onChange,
  onSelectAddress,
  countryCode,
  disabled = false,
  error,
  label = 'Search for your address',
  placeholder = 'Start typing your street, building or address…',
  accessToken,
  debounceMs = DEBOUNCE_MS,
}) {
  const { t } = useTranslation()
  const [internalQuery, setInternalQuery] = useState(value || '')
  const [suggestions, setSuggestions] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [status, setStatus] = useState('idle')
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const containerRef = useRef(null)
  const debounceRef = useRef(null)
  const abortRef = useRef(null)
  const selectedSuggestionRef = useRef(null)
  const inputId = useId()
  const listboxId = useId()

  const query = value !== undefined ? value : internalQuery
  const configured = isEffectivelyConfigured(accessToken)

  useEffect(() => {
    if (!isOpen) return
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || !listRef.current || activeIndex < 0) return
    const active = listRef.current.querySelector('[data-active="true"]')
    if (active) active.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, isOpen])

  const fetchSuggestions = useCallback(
    async (searchQuery) => {
      if (!configured) {
        setStatus('idle')
        setSuggestions([])
        return
      }

      if (searchQuery.length < MIN_QUERY_LENGTH) {
        setSuggestions([])
        setStatus('idle')
        return
      }

      if (abortRef.current) abortRef.current.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setIsLoading(true)
      setStatus('loading')

      try {
        const url = buildGeocodingUrl(searchQuery, countryCode, accessToken)
        const response = await fetch(url, { signal: controller.signal })

        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const data = await response.json()

        if (data.features && data.features.length > 0) {
          setSuggestions(
            data.features.map((f) => ({
              placeId: f.id,
              description: f.place_name,
              mainText: f.text,
              secondaryText: f.context
                ?.filter((c) => c.id.startsWith('place.') || c.id.startsWith('region.') || c.id.startsWith('country.'))
                .map((c) => c.text)
                .join(', ') || '',
              feature: f,
            })),
          )
          setIsOpen(true)
          setStatus('idle')
        } else {
          setSuggestions([])
          setStatus('no-results')
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setStatus('error')
          setSuggestions([])
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    },
    [countryCode, configured, accessToken],
  )

  const handleInputChange = (event) => {
    const newQuery = event.target.value
    selectedSuggestionRef.current = null
    if (value === undefined) {
      setInternalQuery(newQuery)
    }
    onChange(newQuery)

    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      fetchSuggestions(newQuery)
    }, debounceMs)
  }

  const handleSelectSuggestion = (suggestion) => {
    if (!suggestion || selectedSuggestionRef.current === suggestion.placeId) return
    selectedSuggestionRef.current = suggestion.placeId
    setIsOpen(false)
    onSelectAddress?.(parseMapboxFeature(suggestion.feature), suggestion)
    setSuggestions([])
    setActiveIndex(-1)
  }

  const handleKeyDown = (event) => {
    if (!isOpen || suggestions.length === 0) {
      if (event.key === 'ArrowDown' && suggestions.length > 0) {
        event.preventDefault()
        setIsOpen(true)
        setActiveIndex(0)
      }
      return
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActiveIndex((i) => Math.max(i - 1, 0))
        break
      case 'Enter':
        event.preventDefault()
        if (activeIndex >= 0 && suggestions[activeIndex]) {
          handleSelectSuggestion(suggestions[activeIndex])
        }
        break
      case 'Escape':
        event.preventDefault()
        setIsOpen(false)
        setActiveIndex(-1)
        inputRef.current?.focus()
        break
      case 'Tab':
        setIsOpen(false)
        setActiveIndex(-1)
        break
    }
  }

  const handleFocus = () => {
    if (query.length >= MIN_QUERY_LENGTH && suggestions.length > 0) {
      setIsOpen(true)
    }
  }

  const handleBlur = () => {
    setTimeout(() => {
      setIsOpen(false)
      setActiveIndex(-1)
    }, 200)
  }

  const clearQuery = () => {
    if (value === undefined) {
      setInternalQuery('')
    }
    onChange('')
    setSuggestions([])
    setStatus('idle')
    setIsOpen(false)
  }

  return (
    <div className={`address-autocomplete ${!configured ? 'address-autocomplete--unconfigured' : ''}`} ref={containerRef}>
      <label htmlFor={inputId} className="checkout-field-label">
        {label}
        {disabled ? null : <span className="product-required" aria-hidden="true"> *</span>}
      </label>

      <div className="address-autocomplete-wrapper">
        <div className="address-autocomplete-input-wrapper">
          <Search size={18} className="address-autocomplete-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            className={`input address-autocomplete-input ${status === 'error' ? 'input-error' : ''}`}
            value={query}
            onChange={handleInputChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            autoComplete="off"
            aria-autocomplete="list"
            aria-controls={suggestions.length > 0 ? listboxId : undefined}
            aria-expanded={isOpen && suggestions.length > 0}
            aria-activedescendant={activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined}
            aria-describedby={error ? `${inputId}-error` : status === 'loading' ? `${inputId}-loading` : undefined}
          />
          {isLoading && (
            <Loader2 size={18} className="address-autocomplete-spinner" aria-hidden="true" />
          )}
          {query && !isLoading && (
            <button
              type="button"
              className="address-autocomplete-clear"
              onClick={clearQuery}
              aria-label={t('checkout.addressSearchClear')}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
          {!configured && (
            <span className="address-autocomplete-unconfigured-badge" title={t('checkout.mapboxMissing')}>
              <AlertCircle size={14} aria-hidden="true" />
            </span>
          )}
        </div>

        {error && (
          <p id={`${inputId}-error`} className="checkout-field-error" role="alert">
            {error}
          </p>
        )}

        {status === 'loading' && (
          <div id={`${inputId}-loading`} className="address-autocomplete-status" role="status" aria-live="polite">
            <Loader2 size={14} className="address-autocomplete-spinner-small" aria-hidden="true" />
            <span>{t('checkout.searchingAddresses')}</span>
          </div>
        )}

        {status === 'no-results' && (
          <div className="address-autocomplete-status address-autocomplete-status--empty" role="status">
            <MapPin size={14} aria-hidden="true" />
            <span>{t('checkout.noAddressesFound')}</span>
          </div>
        )}

        {status === 'error' && (
          <div className="address-autocomplete-status address-autocomplete-status--error" role="alert">
            <AlertCircle size={14} aria-hidden="true" />
            <span>{t('checkout.addressSearchFailed')}</span>
          </div>
        )}

        {isOpen && suggestions.length > 0 && (
          <ul
            ref={listRef}
            id={listboxId}
            className="address-autocomplete-suggestions"
            role="listbox"
            aria-label={t('checkout.addressSuggestions')}
          >
            {suggestions.map((suggestion, index) => (
              <li
                key={suggestion.placeId}
                id={`${listboxId}-option-${index}`}
                className={`address-autocomplete-suggestion ${index === activeIndex ? 'address-autocomplete-suggestion--active' : ''}`}
                role="option"
                aria-selected={index === activeIndex}
                data-active={index === activeIndex}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => handleSelectSuggestion(suggestion)}
              >
                <MapPin size={16} className="address-autocomplete-suggestion-icon" aria-hidden="true" />
                <div className="address-autocomplete-suggestion-text">
                  <span className="address-autocomplete-suggestion-main">{suggestion.mainText}</span>
                  {suggestion.secondaryText && (
                    <span className="address-autocomplete-suggestion-secondary">{suggestion.secondaryText}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}