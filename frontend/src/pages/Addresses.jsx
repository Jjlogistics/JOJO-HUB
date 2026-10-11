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
import { getFirestoreErrorMessage } from '../utils/firestoreErrors'
import { getPageMetadata } from '../config/site'

export default function Addresses() {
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
            ? 'Address updated and set as your default.'
            : 'Address updated.',
        )
      } else {
        await addAddress(documentValues)
        setNotice(
          documentValues.isDefault
            ? 'Address saved and set as your default.'
            : 'Address saved to your account.',
        )
      }
      setFormDialog(null)
    } catch (saveError) {
      setActionError(getFirestoreErrorMessage(saveError))
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return
    clearFeedback()
    try {
      await removeAddress(deleteTarget.id)
      setNotice('Address deleted.')
      setDeleteTarget(null)
    } catch (deleteError) {
      setActionError(getFirestoreErrorMessage(deleteError))
    }
  }

  async function handleSetDefault(address) {
    clearFeedback()
    try {
      await setDefaultAddress(address.id)
      setNotice(`"${address.label}" is now your default address.`)
    } catch (defaultError) {
      setActionError(getFirestoreErrorMessage(defaultError))
    }
  }

  async function handleRetry() {
    clearFeedback()
    try {
      await refresh()
    } catch (loadError) {
      setActionError(getFirestoreErrorMessage(loadError))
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
          <h1 className="account-page-title">Saved Addresses</h1>
          <p className="account-page-description">
            Delivery addresses saved to your JOJO HUB account.
          </p>
        </div>
        {status === 'ready' && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              clearFeedback()
              setFormDialog({ address: null })
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Add Address
          </button>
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
          <span>Loading saved addresses…</span>
        </div>
      )}

      {status === 'error' && (
        <section className="account-status-panel" aria-labelledby="addresses-error-heading">
          <h2 id="addresses-error-heading" className="account-status-title">
            <AlertTriangle size={18} aria-hidden="true" />
            Addresses unavailable
          </h2>
          <p>{error || 'We could not load your saved addresses.'}</p>
          <div className="account-status-actions">
            <button type="button" className="btn btn-secondary" onClick={handleRetry}>
              <RotateCw size={15} aria-hidden="true" />
              Try Again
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
            No saved addresses yet
          </h2>
          <p className="account-status-description">
            Save a delivery address to check out faster next time.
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
            Add Your First Address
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
