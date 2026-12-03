import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { LanguageContext } from '../../context/languageContext'

export default function LanguageSwitcher({ className = '' }) {
  const { language, setLanguage } = useContext(LanguageContext)
  const { t } = useTranslation()

  return (
    <label className={`language-switcher ${className}`.trim()}>
      <span className="sr-only">{t('language.choose')}</span>
      <select
        className="select language-switcher-select"
        aria-label={t('language.choose')}
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
      >
        <option value="en">{t('language.english')}</option>
        <option value="fr">{t('language.french')}</option>
      </select>
    </label>
  )
}
