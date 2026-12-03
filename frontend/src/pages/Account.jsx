import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  Globe,
  Heart,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  RefreshCw,
  Save,
  ShoppingBag,
  User,
  UserRound,
} from 'lucide-react'
import SEO from '../components/seo/SEO'
import ProfileForm from '../components/account/ProfileForm'
import { useAuth } from '../hooks/useAuth'
import { useSavedAddresses } from '../hooks/useSavedAddresses'
import { useWishlist } from '../hooks/useAppState'
import { getCountryByCode } from '../data/countries'
import {
  createProfile,
  getProfile,
  updateProfile,
} from '../services/profileService'
import { getAllCustomerOrders } from '../services/orderService'
import { getApiErrorMessage } from '../utils/apiErrors'
import {
  BASE_CURRENCY,
  isSupportedCurrency,
} from '../utils/currency'
import { formatPrice } from '../utils/formatters'
import {
  formatOrderDate,
  getOrderDateTime,
  getOrderStatusClass,
  getOrderStatusLabel,
  getPaymentStatusClass,
  getPaymentStatusLabel,
} from '../utils/orderDisplay'
import { getPageMetadata } from '../config/site'
import { useTranslation } from 'react-i18next'

const RECENT_ORDER_COUNT = 5

function getMetricValue(t, status, value) {
  if (status === 'loading' || status === 'idle') return t('common.loading')
  if (status !== 'ready') return t('common.unavailable')
  return value
}

export default function Account() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { addresses, status: addressStatus } = useSavedAddresses()
  const { wishlistIds } = useWishlist()
  const uid = user?.uid

  const [profile, setProfile] = useState(null)
  const [status, setStatus] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')
  const [ordersState, setOrdersState] = useState({
    uid,
    status: uid ? 'loading' : 'idle',
    orders: [],
    error: '',
  })
  const [ordersReload, setOrdersReload] = useState(0)

  const [lastUid, setLastUid] = useState(uid)
  if (uid !== lastUid) {
    setLastUid(uid)
    setProfile(null)
    setStatus(uid ? 'loading' : 'idle')
    setLoadError('')
  }

  useEffect(() => {
    if (!uid) return undefined

    let cancelled = false

    getProfile(uid)
      .then((result) => {
        if (cancelled) return
        setProfile(result)
        setStatus(result ? 'ready' : 'missing')
      })
      .catch((error) => {
        if (cancelled) return
        setLoadError(getApiErrorMessage(error))
        setStatus('error')
      })

    return () => {
      cancelled = true
    }
  }, [uid])

   useEffect(() => {
     if (!uid) {
       // Setting orders state to idle when user logs out (uid null) is safe because it doesn't affect effect dependencies
       // eslint-disable-next-line react-hooks/set-state-in-effect
       setOrdersState({ uid, status: 'idle', orders: [], error: '' })
       return undefined
     }

    let cancelled = false
    setOrdersState({ uid, status: 'loading', orders: [], error: '' })

    getAllCustomerOrders()
      .then((orders) => {
        if (cancelled) return
        setOrdersState({ uid, status: 'ready', orders, error: '' })
      })
      .catch((error) => {
        if (cancelled) return
        setOrdersState({
          uid,
          status: 'error',
          orders: [],
          error: getApiErrorMessage(error),
        })
      })

    return () => {
      cancelled = true
    }
  }, [uid, ordersReload])

  async function handleSave(values) {
    if (!uid) return

    setIsSaving(true)
    setFormError('')
    setFormSuccess('')

    try {
      if (profile) {
        await updateProfile(uid, values)
      } else {
        await createProfile(uid, { ...values, email: user?.email || '' })
      }

      const updated = await getProfile(uid)
      setProfile(updated)
      setStatus(updated ? 'ready' : 'missing')
      setIsEditing(false)
      setFormSuccess(t('account.profileSaved'))
    } catch (error) {
      setFormError(getApiErrorMessage(error, t))
    } finally {
      setIsSaving(false)
    }
  }

  const metadata = getPageMetadata('account')
  const countryName = profile?.country
    ? getCountryByCode(profile.country)?.name || profile.country
    : ''

  const displayNameParts = (user?.displayName || '')
    .split(' ')
    .filter(Boolean)
  const profileName = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ')
  const customerName = profileName || user?.displayName?.trim() || user?.email || ''
  const firstName = profile?.firstName || displayNameParts[0]
  const avatarInitials = displayNameParts.length > 1
    ? `${displayNameParts[0][0]}${displayNameParts.at(-1)[0]}`.toUpperCase()
    : (customerName[0] || '').toUpperCase()

  const profileFields = [
    { icon: User, label: 'Name', value: profile ? `${profile.firstName} ${profile.lastName}`.trim() : '' },
    { icon: Mail, label: 'Email', value: user?.email || '' },
    { icon: MapPin, label: 'Country', value: countryName },
    { icon: Phone, label: 'Phone', value: profile?.phone || '' },
    { icon: Globe, label: 'Preferred currency', value: profile?.preferredCurrency || '' },
  ]

  const hasProfile = status === 'ready' && profile
  const orders = ordersState.uid === uid ? ordersState : {
    uid,
    status: uid ? 'loading' : 'idle',
    orders: [],
    error: '',
  }
  const recentOrders = orders.orders.slice(0, RECENT_ORDER_COUNT)
  const pendingOrders = orders.orders.filter((order) => (
    order.status === 'pending_payment' || order.status === 'created'
  )).length

  return (
    <div className="account-page account-dashboard">
      <SEO
        title={metadata?.title || t('account.title')}
        description={metadata?.description || ''}
        canonical={metadata?.canonical || '/account'}
        robots={metadata?.robots || 'noindex,nofollow'}
      />

      <header className="account-dashboard-heading">
        <div>
          <p className="account-section-eyebrow">{t('account.yourAccount')}</p>
          <h1 className="account-page-title">{t('account.dashboard')}</h1>
          <p className="account-page-description">
            {t('account.dashboardDescription')}
          </p>
        </div>
      </header>

      <section className="account-welcome-card" aria-labelledby="account-welcome-title">
        <div className="account-avatar" aria-hidden="true">
          {user?.photoURL ? (
            <img src={user.photoURL} alt="" />
          ) : avatarInitials ? (
            <span>{avatarInitials}</span>
          ) : (
            <UserRound size={25} />
          )}
        </div>
        <div className="account-welcome-copy">
          <p className="account-welcome-eyebrow">JOJO HUB</p>
            <h2 id="account-welcome-title">
              {firstName ? t('account.welcomeBackName', { name: firstName }) : t('account.welcomeBack')}
            </h2>
          <p className="account-welcome-name">
            {customerName && customerName !== firstName ? customerName : t('account.welcomeDescription')}
          </p>
        </div>
      </section>

      <nav className="account-quick-links" aria-label="Quick actions">
        <Link className="account-quick-link" to="/shop">
          <span className="account-quick-icon"><ShoppingBag size={18} aria-hidden="true" /></span>
          <span><strong>{t('account.browseProducts')}</strong><small>{t('account.exploreCatalog')}</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link className="account-quick-link" to="/account/orders">
          <span className="account-quick-icon"><ClipboardList size={18} aria-hidden="true" /></span>
          <span><strong>{t('account.viewOrders')}</strong><small>{t('account.viewOrdersDescription')}</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link className="account-quick-link" to="/account/addresses">
          <span className="account-quick-icon"><MapPin size={18} aria-hidden="true" /></span>
          <span><strong>{t('account.manageAddresses')}</strong><small>{t('account.updateDelivery')}</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link className="account-quick-link" to="/account#profile-details">
          <span className="account-quick-icon"><User size={18} aria-hidden="true" /></span>
          <span><strong>{t('account.editProfile')}</strong><small>{t('account.editProfileDescription')}</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link className="account-quick-link" to="/wishlist">
          <span className="account-quick-icon"><Heart size={18} aria-hidden="true" /></span>
          <span><strong>{t('account.openWishlist')}</strong><small>{t('account.wishlistHint')}</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </nav>

      <section className="account-metrics" aria-labelledby="account-metrics-heading">
        <div className="account-section-heading">
          <div>
            <p className="account-section-eyebrow">{t('account.atGlance')}</p>
            <h2 id="account-metrics-heading">{t('account.yourActivity')}</h2>
          </div>
        </div>
        <div className="account-metric-grid">
          <article className="account-metric-card">
            <span className="account-metric-icon"><ShoppingBag size={19} aria-hidden="true" /></span>
            <span className="account-metric-label">{t('account.totalOrders')}</span>
            <strong className="account-metric-value">
              {getMetricValue(t, orders.status, orders.orders.length)}
            </strong>
            {orders.status === 'error' && <span className="account-metric-note">{t('account.ordersUnavailable')}</span>}
          </article>
          <article className="account-metric-card">
            <span className="account-metric-icon"><Clock3 size={19} aria-hidden="true" /></span>
            <span className="account-metric-label">{t('account.pendingOrders')}</span>
            <strong className="account-metric-value">
              {getMetricValue(t, orders.status, pendingOrders)}
            </strong>
            {orders.status === 'error' && <span className="account-metric-note">{t('account.ordersUnavailable')}</span>}
          </article>
          <article className="account-metric-card">
            <span className="account-metric-icon"><MapPin size={19} aria-hidden="true" /></span>
            <span className="account-metric-label">{t('account.savedAddresses')}</span>
            <strong className="account-metric-value">
              {getMetricValue(t, addressStatus, addresses.length)}
            </strong>
          </article>
          <article className="account-metric-card">
            <span className="account-metric-icon"><Heart size={19} aria-hidden="true" /></span>
            <span className="account-metric-label">{t('account.wishlistItems')}</span>
            <strong className="account-metric-value">{wishlistIds.length}</strong>
          </article>
        </div>
      </section>

      <section className="account-recent-orders" aria-labelledby="account-recent-orders-heading">
        <div className="account-section-heading account-section-heading--split">
          <div>
            <p className="account-section-eyebrow">{t('account.shoppingActivity')}</p>
            <h2 id="account-recent-orders-heading">{t('account.recentOrders')}</h2>
          </div>
          <Link to="/account/orders" className="account-section-link">
            {t('account.viewAllOrders')} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        {orders.status === 'loading' && (
          <div className="account-status-panel" role="status">
            <span className="auth-spinner" aria-hidden="true" />
            <span>{t('account.loadingRecentOrders')}</span>
          </div>
        )}
        {orders.status === 'error' && (
          <section className="account-status-panel" aria-labelledby="dashboard-orders-error">
            <h3 id="dashboard-orders-error" className="account-status-title">
              <AlertTriangle size={18} aria-hidden="true" />
              {t('account.ordersUnavailable')}
            </h3>
            <p>{orders.error}</p>
            <div className="account-status-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setOrdersReload((count) => count + 1)}
              >
                <RefreshCw size={15} aria-hidden="true" />
                {t('common.tryAgain')}
              </button>
            </div>
          </section>
        )}
        {orders.status === 'ready' && recentOrders.length === 0 && (
          <section className="account-empty-panel account-recent-empty">
            <span className="account-missing-icon" aria-hidden="true"><Package size={26} /></span>
            <h3 className="account-status-title">{t('account.noOrdersTitle')}</h3>
            <p className="account-status-description">
              {t('account.noOrdersDescription')}
            </p>
            <Link to="/shop" className="btn btn-primary">{t('account.browseProducts')}</Link>
          </section>
        )}
        {orders.status === 'ready' && recentOrders.length > 0 && (
          <ul className="account-recent-order-list" aria-label="Recent orders">
            {recentOrders.map((order) => (
              <li key={order.id}>
                <article className="account-recent-order">
                  <div className="account-recent-order-main">
                    <div className="account-recent-order-heading">
                      <div>
                        <span className="order-card-label">Order</span>
                        <h3>{order.orderNumber}</h3>
                      </div>
                      <time dateTime={getOrderDateTime(order.createdAt)}>
                        <CalendarDays size={14} aria-hidden="true" />
                        {formatOrderDate(order.createdAt)}
                      </time>
                    </div>
                    <p className="account-recent-order-items">
                      {order.items?.slice(0, 2).map((item) => `${item.name} × ${item.quantity}`).join(', ') || t('account.itemSummaryUnavailable')}
                      {order.items?.length > 2 && `, +${order.items.length - 2} more`}
                    </p>
                    <div className="order-card-status-group">
                      <span className={`order-status-badge ${getOrderStatusClass(order.status)}`}>
                        {getOrderStatusLabel(order.status)}
                      </span>
                      <span className={`order-payment-badge ${getPaymentStatusClass(order.paymentStatus)}`}>
                        {getPaymentStatusLabel(order.paymentStatus)}
                      </span>
                    </div>
                  </div>
                  <div className="account-recent-order-aside">
                    <span className="account-recent-order-total">
                      {Number.isFinite(order.totalKobo)
                        ? formatPrice(order.totalKobo / 100, order.currency).text
                        : t('account.totalUnavailable')}
                    </span>
                    <Link
                      to={`/account/orders/${order.id}`}
                      className="account-section-link account-order-details-link"
                    >
                      {t('account.viewDetails')} <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </section>

      {status === 'loading' && (
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>{t('account.loadingProfile')}</span>
        </div>
      )}

      {status === 'error' && (
        <section className="account-status-panel" aria-labelledby="profile-error-heading">
          <h2 id="profile-error-heading" className="account-status-title">
            <AlertTriangle size={18} aria-hidden="true" />
            {t('account.profileUnavailable')}
          </h2>
          <p>{loadError}</p>
          <div className="account-status-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setStatus('loading')
                setLoadError('')
                getProfile(uid)
                  .then((result) => {
                    setProfile(result)
                    setStatus(result ? 'ready' : 'missing')
                  })
                  .catch((error) => {
                    setLoadError(getApiErrorMessage(error, t))
                    setStatus('error')
                  })
              }}
            >
              {t('common.tryAgain')}
            </button>
          </div>
        </section>
      )}

      {status === 'missing' && !isEditing && (
        <section
          id="profile-details"
          className="account-missing-panel"
          aria-labelledby="profile-missing-heading"
        >
          <div className="account-missing-icon" aria-hidden="true">
            <User size={28} />
          </div>
          <h2 id="profile-missing-heading" className="account-status-title">
            {t('account.setUpProfile')}
          </h2>
          <p className="account-status-description">
            {t('account.setUpProfileDescription')}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIsEditing(true)}
          >
            <Save size={16} aria-hidden="true" />
            {t('account.addMyDetails')}
          </button>
        </section>
      )}

      {hasProfile && !isEditing && (
        <section
          id="profile-details"
          className="account-profile-panel"
          aria-labelledby="profile-details-heading"
        >
          <div className="account-panel-header">
            <h2 id="profile-details-heading" className="account-panel-title">
              {t('account.accountDetails')}
            </h2>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setFormError('')
                setFormSuccess('')
                setIsEditing(true)
              }}
            >
              <Pencil size={15} aria-hidden="true" />
              {t('account.editProfile')}
            </button>
          </div>

          <dl className="account-profile-list">
            {profileFields.map((field) => (
              <div key={field.label} className="account-profile-item">
                <dt className="account-profile-label">
                  <field.icon size={16} aria-hidden="true" />
                  <span>{field.label}</span>
                </dt>
                <dd className="account-profile-value">
                  {field.value || <span className="account-profile-empty">{t('common.notProvided')}</span>}
                </dd>
              </div>
            ))}
          </dl>

          <p className="account-profile-note">
            {t('account.emailManagedNote')}
          </p>
        </section>
      )}

      {isEditing && (
        <section
          id="profile-details"
          className="account-profile-panel"
          aria-labelledby="profile-edit-heading"
        >
          <div className="account-panel-header">
            <h2 id="profile-edit-heading" className="account-panel-title">
              {t(profile ? 'account.editProfile' : 'account.addProfileDetails')}
            </h2>
          </div>

          {formSuccess && (
            <p className="account-form-success" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />
              {formSuccess}
            </p>
          )}
          {formError && (
            <p className="account-form-error" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              {formError}
            </p>
          )}

          <ProfileForm
            initialValues={{
              firstName: profile?.firstName || displayNameParts[0] || '',
              lastName:
                profile?.lastName || displayNameParts.slice(1).join(' ') || '',
              country: profile?.country || '',
              phone: profile?.phone || '',
              preferredCurrency: isSupportedCurrency(
                profile?.preferredCurrency,
              )
                ? profile.preferredCurrency
                : BASE_CURRENCY,
            }}
            isSaving={isSaving}
            onSubmit={handleSave}
            onCancel={() => {
              setIsEditing(false)
              setFormError('')
              setFormSuccess('')
            }}
          />
        </section>
      )}
    </div>
  )
}