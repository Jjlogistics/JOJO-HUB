import { Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useState, useRef, useEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'

export default function SearchBar({ className = '' }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [isFocused, setIsFocused] = useState(false)
  const navigate = useNavigate()
  const formRef = useRef(null)
  const inputRef = useRef(null)
  const searchInputId = useId()

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isFocused) {
        inputRef.current?.blur()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isFocused])

  function handleSubmit(e) {
    e.preventDefault()
    const trimmed = query.trim()
    if (trimmed) {
      navigate(`/shop?search=${encodeURIComponent(trimmed)}`)
    }
  }

  function handleChange(e) {
    setQuery(e.target.value)
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className={`search-bar ${className}`} role="search" aria-label={t('header.siteSearch')}>
      <label htmlFor={searchInputId} className="sr-only">
        {t('header.searchProductsGiftsMore')}
      </label>
      <div className="search-input-wrapper" data-focused={isFocused}>
        <Search size={18} className="search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          id={searchInputId}
          type="search"
          value={query}
          onChange={handleChange}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder={t('header.searchProductsGiftsMore')}
          className="search-input"
          autoComplete="off"
          spellCheck={false}
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            onClick={() => {
              setQuery('')
              inputRef.current?.focus()
            }}
            aria-label={t('header.clearSearch')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>
      <button type="submit" className="search-submit" aria-label={t('header.siteSearch')}>
        <Search size={18} aria-hidden="true" />
      </button>
    </form>
  )
}