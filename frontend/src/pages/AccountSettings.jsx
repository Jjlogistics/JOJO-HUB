import { Link } from 'react-router-dom'
import { ArrowRight, CircleDollarSign } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { getPageMetadata } from '../config/site'
import { useCurrency } from '../hooks/useCurrency'
import { CURRENCY_OPTION_LABELS, DISPLAY_CURRENCIES } from '../utils/currency'

export default function AccountSettings() {
  const { currency, setCurrency, rateStatus } = useCurrency()
  const metadata = getPageMetadata('settings')
  return <div className="account-page">
    <SEO title={metadata.title} description={metadata.description} canonical={metadata.canonical} robots={metadata.robots} />
    <header className="account-page-header"><h1 className="account-page-title">Settings</h1><p className="account-page-description">Manage your display preferences.</p></header>
    <section className="account-profile-panel" aria-labelledby="currency-settings-title">
      <div className="account-panel-header"><h2 className="account-panel-title" id="currency-settings-title"><CircleDollarSign size={19} aria-hidden="true" /> Currency preference</h2></div>
      <div className="field-group account-setting-field"><label className="form-label" htmlFor="account-currency">Display currency</label><select className="select" id="account-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>{DISPLAY_CURRENCIES.map((code) => <option value={code} key={code}>{CURRENCY_OPTION_LABELS[code]}</option>)}</select><p className="form-helper" role="status">{rateStatus.available ? 'A configured exchange-rate table is available. Product prices still depend on verified catalog data.' : 'No verified exchange rates are configured. Currency selection is saved as a preference; prices are shown only when available in their source currency.'}</p></div>
    </section>
    <nav className="account-setting-links" aria-label="Other account settings"><Link to="/account">Profile details <ArrowRight size={16} aria-hidden="true" /></Link><Link to="/account/addresses">Saved addresses <ArrowRight size={16} aria-hidden="true" /></Link></nav>
  </div>
}
