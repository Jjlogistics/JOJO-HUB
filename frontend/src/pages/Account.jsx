import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Mail,
  MailWarning,
  MapPin,
  Pencil,
  Phone,
  Save,
  User,
} from 'lucide-react'
import SEO from '../components/seo/SEO'
import ProfileForm from '../components/account/ProfileForm'
import { useAuth } from '../hooks/useAuth'
import { getCountryByCode } from '../data/countries'
import {
  createProfile,
  getProfile,
  updateProfile,
} from '../services/profileService'
import { getFirestoreErrorMessage } from '../utils/firestoreErrors'
import {
  BASE_CURRENCY,
  isSupportedCurrency,
} from '../utils/currency'
import { getPageMetadata } from '../config/site'

export default function Account() {
  const { user } = useAuth()
  const uid = user?.uid

  const [profile, setProfile] = useState(null)
  const [status, setStatus] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')

  // Reset load state when the signed-in user changes. Adjusting
  // state during render keeps the fetch effect free of cascading
  // synchronous updates.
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
        setLoadError(getFirestoreErrorMessage(error))
        setStatus('error')
      })

    return () => {
      cancelled = true
    }
  }, [uid])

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
      setFormSuccess('Your profile was saved.')
    } catch (error) {
      setFormError(getFirestoreErrorMessage(error))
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

  const profileFields = [
    { icon: User, label: 'Name', value: profile ? `${profile.firstName} ${profile.lastName}`.trim() : '' },
    { icon: Mail, label: 'Email', value: user?.email || '' },
    { icon: MapPin, label: 'Country', value: countryName },
    { icon: Phone, label: 'Phone', value: profile?.phone || '' },
    { icon: Globe, label: 'Preferred currency', value: profile?.preferredCurrency || '' },
  ]

  return (
    <div className="account-page">
      <SEO
        title={metadata?.title || 'My Account'}
        description={metadata?.description || ''}
        canonical={metadata?.canonical || '/account'}
        robots={metadata?.robots || 'noindex,nofollow'}
      />

      <header className="account-page-header">
        <h1 className="account-page-title">Profile</h1>
        <p className="account-page-description">
          Manage the details attached to your JOJO HUB account.
        </p>
      </header>

      {user && !user.emailVerified && (
        <section
          className="account-verification-notice"
          aria-labelledby="account-verification-heading"
        >
          <div>
            <h2 id="account-verification-heading" className="account-verification-title">
              <MailWarning size={16} aria-hidden="true" />
              Verify your email address
            </h2>
            <p className="account-verification-text">
              Your email <strong>{user.email}</strong> is not
              verified yet. Some account features require a
              verified email address.
            </p>
          </div>
          <Link
            to="/verify-email"
            className="btn btn-secondary account-verification-link"
          >
            Verify Email
          </Link>
        </section>
      )}

      {status === 'loading' && (
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>Loading profile…</span>
        </div>
      )}

      {status === 'error' && (
        <section className="account-status-panel" aria-labelledby="profile-error-heading">
          <h2 id="profile-error-heading" className="account-status-title">
            <AlertTriangle size={18} aria-hidden="true" />
            Profile unavailable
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
                    setLoadError(getFirestoreErrorMessage(error))
                    setStatus('error')
                  })
              }}
            >
              Try Again
            </button>
          </div>
        </section>
      )}

      {status === 'missing' && !isEditing && (
        <section
          className="account-missing-panel"
          aria-labelledby="profile-missing-heading"
        >
          <div className="account-missing-icon" aria-hidden="true">
            <User size={28} />
          </div>
          <h2 id="profile-missing-heading" className="account-status-title">
            Set up your profile
          </h2>
          <p className="account-status-description">
            Save your name, country, and phone number so checkout is faster
            and deliveries can reach you.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIsEditing(true)}
          >
            <Save size={16} aria-hidden="true" />
            Add My Details
          </button>
        </section>
      )}

      {status === 'ready' && !isEditing && (
        <section
          className="account-profile-panel"
          aria-labelledby="profile-details-heading"
        >
          <div className="account-panel-header">
            <h2 id="profile-details-heading" className="account-panel-title">
              Account Details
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
              Edit Profile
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
                  {field.value || <span className="account-profile-empty">Not provided</span>}
                </dd>
              </div>
            ))}
          </dl>

          <p className="account-profile-note">
            Your email address is managed through sign-in and cannot be changed
            here.
          </p>
        </section>
      )}

      {isEditing && (
        <section
          className="account-profile-panel"
          aria-labelledby="profile-edit-heading"
        >
          <div className="account-panel-header">
            <h2 id="profile-edit-heading" className="account-panel-title">
              {profile ? 'Edit Profile' : 'Add Profile Details'}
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
