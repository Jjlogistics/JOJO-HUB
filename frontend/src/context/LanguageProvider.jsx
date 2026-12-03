import { useCallback, useEffect, useMemo, useState } from 'react'
import { LanguageContext } from './languageContext'
import i18n from '../i18n'

const LANGUAGE_STORAGE_KEY = 'jojohub.language'
const SUPPORTED_LANGUAGES = new Set(['en', 'fr'])

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      const savedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
      return SUPPORTED_LANGUAGES.has(savedLanguage) ? savedLanguage : 'en'
    } catch {
      return 'en'
    }
  })

  useEffect(() => {
    i18n.changeLanguage(language)
    document.documentElement.lang = language
  }, [language])

  const setLanguage = useCallback((lng) => {
    if (!SUPPORTED_LANGUAGES.has(lng)) return false
    i18n.changeLanguage(lng)
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lng)
    } catch {
      // Preference remains active in memory when storage is unavailable.
    }
    setLanguageState(lng)
    document.documentElement.lang = lng
    return true
  }, [])

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage])

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  )
}