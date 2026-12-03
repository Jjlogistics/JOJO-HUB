import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  MapPinned,
  Plus,
  RotateCw,
} from 'lucide-react'
import SEO from '../components/seo/SEO'
import AddressCard from '../components/account/AddressCard'
import AddressFormDialog from '../components/account/AddressFormDialog'
import DeleteAddressDialog from '../components/account/DeleteAddressDialog'
import { useSavedAddresses } from '../hooks/useSavedAddresses'
import { getApiErrorMessage } from '../utils/apiErrors'
import { getPageMetadata } from '../config/site'
import { MAX_SAVED_ADDRESSES } from '../services/addressService'
import { useTranslation } from 'react-i18next'

export default function Addresses() {
  const { t } = useTranslation()
  const {
    addresses,
    status,
    error,
    isPending,
    refresh,
    addAddress,
    updateAddress,
    removeAddress,
    setDefaultAddress,
  } = useSavedAddresses()

  const [formDialog, setFormDialog] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')

  const metadata = getPageMetadata('addresses')

  function clearFeedback() {
    setActionError('')
    setNotice('')
  }

  async function handleSaveAddress(documentValues) {
    clearFeedback()
    try {
      if (formDialog?.address) {
        await updateAddress(formDialog.address.id, documentValues)
        setNotice(
          documentValues.isDefault
            ? t('account.addressUpdatedDefault')
            : t('account.addressUpdated'),
        )
      } else {
        await addAddress(documentValues)
        setNotice(
          documentValues.isDefault
            ? t('account.addressSavedDefault')
            : t('account.addressSaved'),
        )
      }
      setFormDialog(null)
    } catch (saveError) {
      setActionError(getApiErrorMessage(saveError, t))
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return
    clearFeedback()
    try {
      await removeAddress(deleteTarget.id)
      setNotice(t('account.addressDeleted'))
      setDeleteTarget(null)
    } catch (deleteError) {
      setActionError(getApiErrorMessage(deleteError, t))
    }
  }

  async function handleSetDefault(address) {
    clearFeedback()
    try {
      await setDefaultAddress(address.id)
      setNotice(t('account.addressSetDefault', { label: address.label }))
    } catch (defaultError) {
      setActionError(getApiErrorMessage(defaultError, t))
    }
  }

  async function handleRetry() {
    clearFeedback()
    try {
      await refresh()
    } catch (loadError) {
      setActionError(getApiErrorMessage(loadError, t))
    }
  }

  return (
    <div className="account-page">
      <SEO
        title={metadata?.title || 'Saved Addresses'}
        description={metadata?.description || ''}
        canonical={metadata?.canonical || '/account/addresses'}
        robots={metadata?.robots || 'noindex,nofollow'}
      />

      <header className="account-page-header account-page-header--split">
        <div>
          <h1 className="account-page-title">{t('account.savedAddressesHeading')}</h1>
          <p className="account-page-description">
            {t('account.addressesDescription')}
          </p>
        </div>
        {status === 'ready' && addresses.length < MAX_SAVED_ADDRESSES && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              clearFeedback()
              setFormDialog({ address: null })
            }}
          >
            <Plus size={16} aria-hidden="true" />
            {t('account.addAddress')}
          </button>
        )}
        {status === 'ready' && addresses.length >= MAX_SAVED_ADDRESSES && (
          <p className="form-helper" role="status">
            {t('account.addressLimitReached', { count: MAX_SAVED_ADDRESSES })}
          </p>
        )}
      </header>

      {notice && (
        <p className="account-form-success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          {notice}
        </p>
      )}
      {actionError && (
        <p className="account-form-error" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          {actionError}
        </p>
      )}

      {status === 'loading' && (
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>{t('account.loadingAddresses')}</span>
        </div>
      )}

      {status === 'error' && (
        <section className="account-status-panel" aria-labelledby="addresses-error-heading">
          <h2 id="addresses-error-heading" className="account-status-title">
            <AlertTriangle size={18} aria-hidden="true" />
            {t('account.addressesUnavailable')}
          </h2>
          <p>{error || t('account.couldNotLoadAddresses')}</p>
          <div className="account-status-actions">
            <button type="button" className="btn btn-secondary" onClick={handleRetry}>
              <RotateCw size={15} aria-hidden="true" />
              {t('common.tryAgain')}
            </button>
          </div>
        </section>
      )}

      {status === 'ready' && addresses.length === 0 && (
        <section
          className="account-empty-panel"
          aria-labelledby="addresses-empty-heading"
        >
          <div className="account-missing-icon" aria-hidden="true">
            <MapPinned size={28} />
          </div>
          <h2 id="addresses-empty-heading" className="account-status-title">
            {t('account.noSavedAddresses')}
          </h2>
          <p className="account-status-description">
            {t('account.saveAddressFaster')}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              clearFeedback()
              setFormDialog({ address: null })
            }}
          >
            <Plus size={16} aria-hidden="true" />
            {t('account.addFirstAddress')}
          </button>
        </section>
      )}

      {status === 'ready' && addresses.length > 0 && (
        <ul className="address-list">
          {addresses.map((address) => (
            <li key={address.id}>
              <AddressCard
                address={address}
                isPending={isPending}
                onEdit={(selected) => {
                  clearFeedback()
                  setFormDialog({ address: selected })
                }}
                onDelete={(selected) => {
                  clearFeedback()
                  setDeleteTarget(selected)
                }}
                onSetDefault={handleSetDefault}
              />
            </li>
          ))}
        </ul>
      )}

      {formDialog && (
        <AddressFormDialog
          address={formDialog.address}
          addressCount={addresses.length}
          isSubmitting={isPending}
          onSubmit={handleSaveAddress}
          onClose={() => {
            if (!isPending) setFormDialog(null)
          }}
        />
      )}

      {deleteTarget && (
        <DeleteAddressDialog
          address={deleteTarget}
          isDeleting={isPending}
          onConfirm={handleDeleteConfirm}
          onClose={() => {
            if (!isPending) setDeleteTarget(null)
          }}
        />
      )}
    </div>
  )
}
