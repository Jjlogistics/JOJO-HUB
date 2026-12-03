import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import {
  getSettings as apiGetSettings,
  updateSettings as apiUpdateSettings,
  getSettingsHistory as apiGetSettingsHistory,
} from '../../services/adminService'
import { RefreshCw } from 'lucide-react'
import SEO from '../../components/seo/SEO'

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'NGN']
const PAYMENT_METHODS = ['card', 'usdt', 'btc', 'eth', 'bank_transfer']

const DEFAULT_FORM = {
  general: {
    siteName: '',
    lowStockThreshold: 10,
    emailNotificationsEnabled: true,
    maintenanceMode: false,
  },
  currency: {
    displayCurrency: 'USD',
    enabledCurrencies: [...SUPPORTED_CURRENCIES],
  },
  shipping: {
    standardShippingCharge: 5000,
    internationalShippingAdjustment: 0,
    supportedDeliveryCountries: [],
    standardDeliveryEstimateUsa: '7-10 business days',
    standardDeliveryEstimateInternational: '10-15 business days',
    specialDeliveryEnabled: true,
    specialDeliveryCharge: 5000,
    specialDeliveryCountries: [],
    cakeDeliveryEstimate: '2-4 days',
  },
  payments: {
    enabledMethods: [...PAYMENT_METHODS],
    bankTransferNigeriaOnly: true,
  },
  policies: {
    unpaidOrderExpiryHours: 48,
    cancellationAllowed: true,
    refundEligible: true,
    deliveryPolicy: '',
    customerReviewEligible: true,
    reviewEditingAllowed: false,
  },
  platform: {
    storefrontEnabled: true,
  },
}

function toForm(settings) {
  const base = DEFAULT_FORM
  if (!settings) return base
  return {
    general: { ...base.general, ...(settings.general || {}) },
    currency: { ...base.currency, ...(settings.currency || {}) },
    shipping: { ...base.shipping, ...(settings.shipping || {}) },
    payments: { ...base.payments, ...(settings.payments || {}) },
    policies: { ...base.policies, ...(settings.policies || {}) },
    platform: { ...base.platform, ...(settings.platform || {}) },
  }
}

function Field({ label, hint, children, disabled }) {
  return (
    <div className="admin-form-field">
      <label>{label}</label>
      {children}
      {hint && <p className="admin-form-hint">{hint}</p>}
      {disabled && <span className="admin-form-hint">Requires elevated permissions.</span>}
    </div>
  )
}

function Toggle({ label, checked, onChange, disabled }) {
  return (
    <label className="admin-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
      <span>{label}</span>
    </label>
  )
}

export default function AdminSettings() {
  const { isSuperAdmin: isSuperAdminCb, hasAdminPermission } = useAuth()
  const [settings, setSettings] = useState(null)
  const [form, setForm] = useState(DEFAULT_FORM)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)

  const [history, setHistory] = useState([])
  const [historyFilter, setHistoryFilter] = useState('')
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const canReadSettings = hasAdminPermission('settings:read')
  const canWriteSettings = hasAdminPermission('settings:write')
  const isSuperAdmin = isSuperAdminCb()

  useEffect(() => {
    if (!canReadSettings) return undefined
    let active = true
    ;(async () => {
      setSaving(true)
      setError('')
      try {
        const response = await apiGetSettings()
        if (!active) return
        const data = response?.data
        if (data) {
          setSettings(data)
          setForm(toForm(data))
        }
      } catch (cause) {
        if (!active) return
        setError(cause.message || 'Settings could not be loaded.')
      } finally {
        if (active) setSaving(false)
      }
    })()
    return () => { active = false }
  }, [canReadSettings, reloadToken])

  useEffect(() => {
    if (!canReadSettings) return undefined
    let active = true
    ;(async () => {
      setHistoryLoading(true)
      setHistoryError('')
      try {
        const response = await apiGetSettingsHistory({ category: historyFilter || undefined })
        if (!active) return
        setHistory(response?.data || [])
      } catch (cause) {
        if (!active) return
        setHistoryError(cause.message || 'History could not be loaded.')
      } finally {
        if (active) setHistoryLoading(false)
      }
    })()
    return () => { active = false }
  }, [canReadSettings, historyFilter, reloadToken])

  function updateSection(section, patch) {
    setForm((current) => ({ ...current, [section]: { ...current[section], ...patch } }))
  }

  function confirmSensitive(section) {
    // Platform availability changes require explicit confirmation.
    if (section === 'platform') {
      return window.confirm('This changes storefront availability. Continue?')
    }
    return true
  }

  async function saveSection(section) {
    if (!canWriteSettings) return
    if (section === 'platform' && !isSuperAdmin) return
    if (!confirmSensitive(section)) return
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await apiUpdateSettings({ [section]: form[section] })
      setSettings(response?.data || settings)
      setMessage('Settings saved successfully.')
      setReloadToken((token) => token + 1)
    } catch (cause) {
      setError(cause.message || 'Settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  if (!canReadSettings) {
    return (
      <div className="admin-page">
        <SEO title="Settings | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Settings</h1></div>
        <p>You do not have permission to view settings.</p>
      </div>
    )
  }

  const generalLocked = !canWriteSettings
  const platformLocked = !canWriteSettings || !isSuperAdmin
  const countryText = (list) => (Array.isArray(list) ? list.join(', ') : '')

  return (
    <div className="admin-page">
      <SEO title="Business Settings | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <h1>Business Settings</h1>
        <p>Configure general, currency, shipping, payment, policy and platform settings.</p>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}
      {message && <div className="admin-success-alert" role="status">{message}</div>}

      <div className="admin-info-card">
        <p><strong>Development safeguard:</strong> Live payment processing, money movement, real supplier
        purchasing, automatic supplier ordering, real shipment bookings, uploads and order submission are
        controlled by immutable server-side safeguards and cannot be changed from this page.</p>
      </div>

      {/* 1. General */}
      <div className="admin-card">
        <h2>General</h2>
        <div className="admin-form">
          <div className="admin-form-grid">
            <Field label="Site Name">
              <input
                className="admin-form-input"
                type="text"
                aria-label="Site Name"
                value={form.general.siteName}
                onChange={(e) => updateSection('general', { siteName: e.target.value })}
                disabled={generalLocked}
              />
            </Field>
            <Field label="Low Stock Threshold">
              <input
                className="admin-form-input"
                type="number"
                aria-label="Low Stock Threshold"
                value={form.general.lowStockThreshold}
                onChange={(e) => updateSection('general', { lowStockThreshold: e.target.value })}
                disabled={generalLocked}
              />
            </Field>
          </div>
          <div className="admin-toggle-group">
            <Toggle
              label="Email notifications"
              checked={form.general.emailNotificationsEnabled}
              onChange={(v) => updateSection('general', { emailNotificationsEnabled: v })}
              disabled={generalLocked}
            />
            <Toggle
              label="Maintenance mode"
              checked={form.general.maintenanceMode}
              onChange={(v) => updateSection('general', { maintenanceMode: v })}
              disabled={generalLocked || !isSuperAdmin}
            />
          </div>
          <button className="btn btn-primary" type="button" disabled={saving || generalLocked} onClick={() => saveSection('general')}>
            {saving ? 'Saving…' : 'Save General'}
          </button>
        </div>
      </div>

      {/* 2. Currency */}
      <div className="admin-card">
        <h2>Currency</h2>
        <p className="admin-form-hint">NGN is the authoritative base currency. USD is the default. No automatic conversion is performed without a verified exchange-rate source.</p>
        <div className="admin-form">
          <div className="admin-form-grid">
            <Field label="Default Display Currency">
              <select
                className="admin-form-input"
                aria-label="Default Display Currency"
                value={form.currency.displayCurrency}
                onChange={(e) => updateSection('currency', { displayCurrency: e.target.value })}
                disabled={generalLocked}
              >
                {SUPPORTED_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
          </div>
          <div className="admin-toggle-group">
            <label className="admin-form-label">Enabled Currencies</label>
            {SUPPORTED_CURRENCIES.map((c) => (
              <Toggle
                key={c}
                label={c}
                checked={form.currency.enabledCurrencies.includes(c)}
                onChange={(checked) => {
                  const next = checked
                    ? [...form.currency.enabledCurrencies, c]
                    : form.currency.enabledCurrencies.filter((x) => x !== c)
                  updateSection('currency', { enabledCurrencies: SUPPORTED_CURRENCIES.filter((x) => next.includes(x)) })
                }}
                disabled={generalLocked}
              />
            ))}
          </div>
          <button className="btn btn-primary" type="button" disabled={saving || generalLocked} onClick={() => saveSection('currency')}>
            {saving ? 'Saving…' : 'Save Currency'}
          </button>
        </div>
      </div>

      {/* 3. Shipping & Delivery */}
      <div className="admin-card">
        <h2>Shipping &amp; Delivery</h2>
        <div className="admin-form">
          <div className="admin-form-grid">
            <Field label="Standard Shipping Charge (NGN)">
              <input className="admin-form-input" type="number" aria-label="Standard Shipping Charge (NGN)" value={form.shipping.standardShippingCharge} onChange={(e) => updateSection('shipping', { standardShippingCharge: e.target.value })} disabled={generalLocked} />
            </Field>
            <Field label="International Shipping Adjustment (NGN)">
              <input className="admin-form-input" type="number" aria-label="International Shipping Adjustment (NGN)" value={form.shipping.internationalShippingAdjustment} onChange={(e) => updateSection('shipping', { internationalShippingAdjustment: e.target.value })} disabled={generalLocked} />
            </Field>
            <Field label="USA Standard Delivery Estimate">
              <input className="admin-form-input" type="text" aria-label="USA Standard Delivery Estimate" value={form.shipping.standardDeliveryEstimateUsa} onChange={(e) => updateSection('shipping', { standardDeliveryEstimateUsa: e.target.value })} disabled={generalLocked} />
            </Field>
            <Field label="International Standard Delivery Estimate">
              <input className="admin-form-input" type="text" aria-label="International Standard Delivery Estimate" value={form.shipping.standardDeliveryEstimateInternational} onChange={(e) => updateSection('shipping', { standardDeliveryEstimateInternational: e.target.value })} disabled={generalLocked} />
            </Field>
            <Field label="Supported Delivery Countries" hint="Comma-separated country codes.">
              <input className="admin-form-input" type="text" aria-label="Supported Delivery Countries" value={countryText(form.shipping.supportedDeliveryCountries)} onChange={(e) => updateSection('shipping', { supportedDeliveryCountries: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} disabled={generalLocked} />
            </Field>
          </div>
          <div className="admin-toggle-group">
            <Toggle label="Special Delivery Enabled" checked={form.shipping.specialDeliveryEnabled} onChange={(v) => updateSection('shipping', { specialDeliveryEnabled: v })} disabled={generalLocked} />
          </div>
          <div className="admin-form-grid">
            <Field label="Special Delivery Charge (NGN per line)" hint="Applied per qualifying cart line, regardless of quantity.">
              <input className="admin-form-input" type="number" aria-label="Special Delivery Charge (NGN per line)" value={form.shipping.specialDeliveryCharge} onChange={(e) => updateSection('shipping', { specialDeliveryCharge: e.target.value })} disabled={generalLocked} />
            </Field>
            <Field label="Special Delivery Countries">
              <input className="admin-form-input" type="text" aria-label="Special Delivery Countries" value={countryText(form.shipping.specialDeliveryCountries)} onChange={(e) => updateSection('shipping', { specialDeliveryCountries: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} disabled={generalLocked} />
            </Field>
            <Field label="Cake Delivery Estimate">
              <input className="admin-form-input" type="text" aria-label="Cake Delivery Estimate" value={form.shipping.cakeDeliveryEstimate} onChange={(e) => updateSection('shipping', { cakeDeliveryEstimate: e.target.value })} disabled={generalLocked} />
            </Field>
          </div>
          <button className="btn btn-primary" type="button" disabled={saving || generalLocked} onClick={() => saveSection('shipping')}>
            {saving ? 'Saving…' : 'Save Shipping'}
          </button>
        </div>
      </div>

      {/* 4. Payment Methods */}
      <div className="admin-card">
        <h2>Payment Methods</h2>
        <div className="admin-info-card">
          <p>Availability settings do not activate live payment processing. Development safeguards remain in force.</p>
        </div>
        <div className="admin-form">
          <div className="admin-toggle-group">
            <label className="admin-form-label">Enabled Payment Methods</label>
            {PAYMENT_METHODS.map((m) => (
              <Toggle
                key={m}
                label={m}
                checked={form.payments.enabledMethods.includes(m)}
                onChange={(checked) => {
                  const next = checked
                    ? [...form.payments.enabledMethods, m]
                    : form.payments.enabledMethods.filter((x) => x !== m)
                  updateSection('payments', { enabledMethods: PAYMENT_METHODS.filter((x) => next.includes(x)) })
                }}
                disabled={generalLocked}
              />
            ))}
          </div>
          <div className="admin-toggle-group">
            <Toggle label="Bank transfer Nigeria-only" checked={form.payments.bankTransferNigeriaOnly} onChange={(v) => updateSection('payments', { bankTransferNigeriaOnly: v })} disabled={generalLocked} />
          </div>
          <button className="btn btn-primary" type="button" disabled={saving || generalLocked} onClick={() => saveSection('payments')}>
            {saving ? 'Saving…' : 'Save Payment Methods'}
          </button>
        </div>
      </div>

      {/* 5. Business Policies */}
      <div className="admin-card">
        <h2>Business Policies</h2>
        <div className="admin-form">
          <div className="admin-form-grid">
            <Field label="Unpaid Order Expiry (hours)">
              <input className="admin-form-input" type="number" aria-label="Unpaid Order Expiry (hours)" value={form.policies.unpaidOrderExpiryHours} onChange={(e) => updateSection('policies', { unpaidOrderExpiryHours: e.target.value })} disabled={generalLocked} />
            </Field>
          </div>
          <div className="admin-toggle-group">
            <Toggle label="Cancellation Allowed" checked={form.policies.cancellationAllowed} onChange={(v) => updateSection('policies', { cancellationAllowed: v })} disabled={generalLocked} />
            <Toggle label="Refunds Eligible" checked={form.policies.refundEligible} onChange={(v) => updateSection('policies', { refundEligible: v })} disabled={generalLocked} />
            <Toggle label="Customer Reviews Eligible" checked={form.policies.customerReviewEligible} onChange={(v) => updateSection('policies', { customerReviewEligible: v })} disabled={generalLocked} />
            <Toggle label="Review Editing Allowed" checked={form.policies.reviewEditingAllowed} onChange={(v) => updateSection('policies', { reviewEditingAllowed: v })} disabled={generalLocked} />
          </div>
          <Field label="Delivery Policy">
            <textarea className="admin-form-input" aria-label="Delivery Policy" rows={2} value={form.policies.deliveryPolicy} onChange={(e) => updateSection('policies', { deliveryPolicy: e.target.value })} disabled={generalLocked} />
          </Field>
          <button className="btn btn-primary" type="button" disabled={saving || generalLocked} onClick={() => saveSection('policies')}>
            {saving ? 'Saving…' : 'Save Policies'}
          </button>
        </div>
      </div>

      {/* 6. Platform Availability */}
      <div className="admin-card">
        <h2>Platform Availability</h2>
        <div className="admin-info-card">
          <p>Order submission is controlled by an immutable server-side feature flag and cannot be enabled here.</p>
        </div>
        <div className="admin-form">
          <div className="admin-toggle-group">
            <Toggle label="Storefront Enabled" checked={form.platform.storefrontEnabled} onChange={(v) => updateSection('platform', { storefrontEnabled: v })} disabled={platformLocked} />
          </div>
          <button className="btn btn-primary" type="button" disabled={saving || platformLocked} onClick={() => saveSection('platform')}>
            {saving ? 'Saving…' : 'Save Platform'}
          </button>
        </div>
      </div>

      {/* 7. Settings History */}
      <div className="admin-card">
        <h2>Settings History</h2>
        <div className="admin-form">
          <Field label="Filter by category">
            <select className="admin-form-input" aria-label="Filter by category" value={historyFilter} onChange={(e) => setHistoryFilter(e.target.value)}>
              <option value="">All categories</option>
              <option value="general">General</option>
              <option value="currency">Currency</option>
              <option value="shipping">Shipping</option>
              <option value="payments">Payments</option>
              <option value="policies">Policies</option>
              <option value="platform">Platform</option>
            </select>
          </Field>
          {historyError && <div className="admin-error-alert" role="alert">{historyError}</div>}
          {historyLoading ? (
            <p>Loading history…</p>
          ) : history.length === 0 ? (
            <p className="admin-form-hint">No settings changes recorded yet.</p>
          ) : (
            <div className="admin-detail-list">
              {history.map((entry) => (
                <div key={entry.id} className="admin-detail-row">
                  <span className="admin-detail-label">{entry.category}.{entry.settingName}</span>
                  <span className="admin-detail-value">
                    {JSON.stringify(entry.previousValue)} → {JSON.stringify(entry.newValue)}
                    <span className="admin-form-hint"> — {entry.adminEmail || entry.adminId} · {new Date(entry.createdAt).toLocaleString()}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <button className="btn btn-outline" type="button" onClick={() => setReloadToken((token) => token + 1)}>
        <RefreshCw size={16} aria-hidden="true" /> Refresh
      </button>
    </div>
  )
}