import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

export default function AddressOptionInput({
  id,
  label,
  value,
  options,
  loading = false,
  error = '',
  hint = '',
  autoComplete,
  required = false,
  invalid = false,
  describedBy,
  inputRef,
  onChange,
  onFocus,
  onSelect,
}) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [query, setQuery] = useState(value)

  const filteredOptions = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    const matching = options.filter((option) =>
      [option.name, option.asciiName, option.code]
        .filter(Boolean)
        .some((name) => name.toLocaleLowerCase().includes(term)),
    )
    return matching.slice(0, 50)
  }, [options, query])

  function openOptions() {
    setIsOpen(true)
    setActiveIndex(-1)
    setQuery('')
    onFocus()
  }

  function selectOption(option) {
    if (!option) {
      setIsOpen(false)
      return
    }
    setQuery(option.name)
    onSelect(option)
    setIsOpen(false)
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!isOpen) {
        openOptions()
      } else if (filteredOptions.length > 0) {
        setActiveIndex((index) => Math.min(index + 1, filteredOptions.length - 1))
      }
    } else if (event.key === 'ArrowUp' && isOpen && filteredOptions.length > 0) {
      event.preventDefault()
      setActiveIndex((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter' && isOpen && activeIndex >= 0) {
      event.preventDefault()
      selectOption(filteredOptions[activeIndex])
    } else if (event.key === 'Escape') {
      setIsOpen(false)
    }
  }

  const activeOptionId = activeIndex >= 0
    ? `${id}-option-${activeIndex}`
    : undefined

  return (
    <>
      <input
        id={id}
        type="text"
        className="input"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={`${id}-options`}
        aria-activedescendant={activeOptionId}
        value={value}
        onChange={(event) => {
          setQuery(event.target.value)
          onChange(event.target.value)
          setActiveIndex(-1)
          setIsOpen(true)
        }}
        onFocus={openOptions}
        onBlur={() => setIsOpen(false)}
        onKeyDown={handleKeyDown}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={invalid ? 'true' : 'false'}
        aria-describedby={describedBy}
        ref={inputRef}
      />
      {isOpen && (
        <ul
          id={`${id}-options`}
          className="checkout-geographic-options"
          role="listbox"
          aria-label={t('checkout.addressSuggestions')}
        >
          {loading && (
            <li className="checkout-geographic-options__message" role="status">
              {t('checkout.loadingSuggestions', { label: label.toLocaleLowerCase() })}
            </li>
          )}
          {!loading && error && (
            <li className="checkout-geographic-options__message" role="alert">
              {error}
            </li>
          )}
          {!loading && !error && filteredOptions.length === 0 && (
            <li className="checkout-geographic-options__message">
              {t('checkout.noMatchingSuggestions')}
            </li>
          )}
          {!loading && filteredOptions.map((option, index) => (
            <li
              id={`${id}-option-${index}`}
              key={option.code || `${option.name}-${index}`}
              className={`checkout-geographic-options__option${
                index === activeIndex ? ' is-active' : ''
              }`}
              role="option"
              aria-selected={option.name === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectOption(option)}
            >
              {option.name}
            </li>
          ))}
        </ul>
      )}
      {hint && <p className="checkout-field-hint" role="note">{hint}</p>}
    </>
  )
}
