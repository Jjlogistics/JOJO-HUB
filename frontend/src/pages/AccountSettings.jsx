import { Link } from 'react-router-dom'
import { ArrowRight, CircleDollarSign, Globe } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { getPageMetadata } from '../config/site'
import { useCurrency } from '../hooks/useCurrency'
import { CURRENCY_OPTION_LABELS, DISPLAY_CURRENCIES } from '../utils/currency'
import { getApiErrorMessage } from '../utils/apiErrors'
import { useContext } from 'react'
import { LanguageContext } from '../context/languageContext'
import { useTranslation } from 'react-i18next'

export default function AccountSettings() {
  const {
    currency,
    setCurrency,
    rateStatus,
    preferenceSaveStatus,
    preferenceSaveError,
  } = useCurrency()
  const { language, setLanguage } = useContext(LanguageContext)
  const { t } = useTranslation()
  const metadata = getPageMetadata('settings')
  return (
    <div className="account-page">
      <SEO title={metadata.title} description={metadata.description} canonical={metadata.canonical} robots={metadata.robots} />
      <header className="account-page-header account-page-header--split">
        <div>
          <h1 className="account-page-title">{t('account.settings')}</h1>
          <p className="account-page-description">{t('account.settingsDescription')}</p>
        </div>
      </header>
      <section className="account-profile-panel" aria-labelledby="currency-settings-title">
        <div className="account-panel-header">
          <h2 className="account-panel-title" id="currency-settings-title">
            <CircleDollarSign size={19} aria-hidden="true" /> {t('account.currencyPreference')}
          </h2>
        </div>
        <div className="field-group">
          <label className="form-label" htmlFor="account-currency">{t('account.displayCurrency')}</label>
          <select
            className="select"
            id="account-currency"
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
          >
            {DISPLAY_CURRENCIES.map((code) => (
              <option value={code} key={code}>{CURRENCY_OPTION_LABELS[code]}</option>
            ))}
          </select>
          {preferenceSaveStatus === 'saving' && (
            <p className="account-form-success" role="status">
              {t('account.currencySaving')}
            </p>
          )}
          {preferenceSaveStatus === 'saved' && (
            <p className="account-form-success" role="status">
              {preferenceSaveError
                ? t('account.currencySavedLocal')
                : t('account.currencySaved')}
            </p>
          )}
          {preferenceSaveStatus === 'error' && (
            <p className="account-form-error" role="alert">
              {t('account.currencySaveError')}{' '}
              {getApiErrorMessage(preferenceSaveError)}
            </p>
          )}
          <p className="form-helper">
            {rateStatus?.available
              ? t('account.ratesAvailable')
              : t('account.ratesUnavailable')}
          </p>
        </div>
      </section>
      <section className="account-profile-panel" aria-labelledby="language-settings-title">
        <div className="account-panel-header">
          <h2 className="account-panel-title" id="language-settings-title">
            <Globe size={19} aria-hidden="true" /> {t('language.title')}
          </h2>
        </div>
        <div className="field-group">
          <label className="form-label" htmlFor="account-language">{t('language.label')}</label>
          <select
            className="select"
            id="account-language"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            <option value="en" key="en">{t('language.english')}</option>
            <option value="fr" key="fr">{t('language.french')}</option>
          </select>
        </div>
      </section>
      <nav className="account-setting-links" aria-label={t('account.otherSettings')}>
        <Link to="/account">{t('account.profileDetails')} <ArrowRight size={16} aria-hidden="true" /></Link>
        <Link to="/account/addresses">{t('account.savedAddresses')} <ArrowRight size={16} aria-hidden="true" /></Link>
      </nav>
    </div>
  )
}