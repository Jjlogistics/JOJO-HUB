import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { countries } from '../../data/countries'

const sortedCountries = [...new Map(countries.map((country) => [country.code, country])).values()]
  .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))

function flagClass(countryCode) {
  return `fi fi-${String(countryCode).toLowerCase()}`
}

export default function CountrySelect({
  id,
  label,
  value,
  onChange,
  error,
  required = true,
  labelClassName = 'form-label',
  fieldRef,
}) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const selectionId = useId()
  const listboxId = useId()
  const labelId = useId()
  const errorId = `${id}-error`
  const containerRef = useRef(null)
  const searchRef = useRef(null)
  const listRef = useRef(null)
  const buttonRef = useRef(null)

  const selected = sortedCountries.find((country) => country.code === value) || null

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return sortedCountries
    return sortedCountries.filter(
      (country) =>
        country.name.toLowerCase().includes(term) ||
        country.code.toLowerCase().includes(term) ||
        country.callingCode.replace('+', '').includes(term) ||
        (country.commonNames || []).some((name) =>
          name.toLowerCase().includes(term),
        ),
    )
  }, [query])

  useEffect(() => {
    if (!isOpen) return undefined
    function handleDocumentMouseDown(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }
    function handleDocumentKeyDown(event) {
      if (event.key === 'Escape') {
        // Capture phase + stopPropagation: Escape closes
        // the listbox first. Enclosing components (for
        // example the address dialog) only see Escape
        // once the listbox is closed.
        event.stopPropagation()
        setIsOpen(false)
        setQuery('')
        if (buttonRef.current) buttonRef.current.focus()
      }
    }
    document.addEventListener('mousedown', handleDocumentMouseDown)
    document.addEventListener('keydown', handleDocumentKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', handleDocumentMouseDown)
      document.removeEventListener('keydown', handleDocumentKeyDown, true)
    }
  }, [isOpen])

  useEffect(() => {
    if (isOpen && searchRef.current) {
      searchRef.current.focus()
      searchRef.current.select()
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || !listRef.current) return
    const active = listRef.current.querySelector('[data-active="true"]')
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest' })
    }
  }, [activeIndex, isOpen])

  function openListbox() {
    setIsOpen(true)
    setQuery('')
    setActiveIndex(0)
  }

  function closeListbox() {
    setIsOpen(false)
    setQuery('')
    if (buttonRef.current) buttonRef.current.focus()
  }

  function selectCountry(country) {
    onChange(country.code)
    setIsOpen(false)
    setQuery('')
    if (buttonRef.current) buttonRef.current.focus()
  }

  function handleSearchChange(event) {
    setQuery(event.target.value)
    setActiveIndex(0)
  }

  function handleSearchKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => Math.min(index + 1, filtered.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActiveIndex(filtered.length - 1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const option = filtered[activeIndex]
      if (option) selectCountry(option)
    }
  }

  function handleButtonKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openListbox()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setIsOpen(false)
    }
  }

  const activeOptionId =
    filtered.length > 0 ? `country-option-${filtered[activeIndex].code}` : undefined

  const describedBy = [error ? errorId : null].filter(Boolean).join(' ')

  return (
    <div className="country-select" ref={containerRef}>
      <label htmlFor={id} id={labelId} className={labelClassName}>
        {label}
        {required && (
          <span className="product-required" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>

      <button
        id={id}
        type="button"
        className="country-select-trigger"
        ref={(element) => {
          buttonRef.current = element
          if (typeof fieldRef === 'function') fieldRef(element)
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-labelledby={`${labelId} ${selectionId}`}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? 'true' : 'false'}
        onClick={() => (isOpen ? closeListbox() : openListbox())}
        onKeyDown={handleButtonKeyDown}
      >
        {selected ? (
          <>
            <span
              className={`country-select-flag ${flagClass(selected.code)}`}
              aria-hidden="true"
            />
            <span id={selectionId} className="country-select-selection">
              <span className="country-select-name">{selected.name}</span>
              <span className="country-select-code">{selected.callingCode}</span>
            </span>
          </>
        ) : (
          <span id={selectionId} className="country-select-placeholder">
            {t('common.selectCountry')}
          </span>
        )}
        <ChevronDown size={16} aria-hidden="true" className="country-select-chevron" />
      </button>

      {isOpen && (
        <div className="country-select-panel">
          <span className="country-select-search">
            <Search size={15} aria-hidden="true" />
            <input
              ref={searchRef}
              type="text"
              className="country-select-search-input"
              value={query}
              onChange={handleSearchChange}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('common.searchCountryPlaceholder')}
              role="combobox"
              aria-expanded={isOpen}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={activeOptionId}
              aria-label={t('common.searchCountries')}
            />
          </span>
          {filtered.length === 0 ? (
            <p className="country-select-empty" role="status">
              {t('common.noCountriesMatch', { query })}
            </p>
          ) : (
            <ul
              id={listboxId}
              className="country-select-list"
              role="listbox"
              aria-labelledby={labelId}
              ref={listRef}
            >
              {filtered.map((country, index) => (
                <li
                  key={country.code}
                  id={`country-option-${country.code}`}
                  className="country-select-option"
                  role="option"
                  aria-selected={country.code === value}
                  data-active={index === activeIndex}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectCountry(country)}
                >
                  <span
                    className={`country-select-flag ${flagClass(country.code)}`}
                    aria-hidden="true"
                  />
                  <span className="country-select-option-name">{country.name}</span>
                  <span className="country-select-option-code">
                    {country.callingCode}
                  </span>
                  {country.code === value && (
                    <Check
                      size={15}
                      aria-hidden="true"
                      className="country-select-check"
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && (
        <p id={errorId} className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
